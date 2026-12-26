import { Room } from "@colyseus/sdk";
import { useEffect, useState } from "react";
import type { ISession } from "../interfaces/ISession";
import useClient from "./useClient";
import { LobbyMessage } from "../enums/LobbyMessage";

export default function useSessions() {
    const [isLoading, setIsLoading] = useState(false);
    const [sessions, setSessions] = useState<ISession[]>([]);

    const client = useClient();

    useEffect(() => {
        let cancelled = false;
        let lobby: Room<ISession> | null = null;

        const readSessions = async () => {
            try {
                setIsLoading(true);
                const joinedLobby = await client.joinOrCreate<ISession>("lobby");
                if (cancelled) {
                    joinedLobby.leave().catch(() => {});
                    return;
                }
                lobby = joinedLobby;

                lobby.onMessage(LobbyMessage.GET_SESSIONS, (sessionList: ISession[]) => {
                    if (!cancelled) setSessions(sessionList);
                });

                lobby.onMessage(LobbyMessage.ADDICTIONAL_SESSION, ([roomId, room]: [string, ISession]) => {
                    if (cancelled) return;
                    setSessions((prev) => {
                        const index = prev.findIndex((session) => session.roomId === roomId);
                        if (index !== -1) {
                            const updatedSessions = [...prev];
                            updatedSessions[index] = { ...room, roomId };
                            return updatedSessions;
                        }
                        return [...prev, { ...room, roomId }];
                    });
                });

                lobby.onMessage(LobbyMessage.DISPOSED_SESSION, (roomId: string) => {
                    if (!cancelled) {
                        setSessions((prev) => prev.filter((session) => session.roomId !== roomId));
                    }
                });
            } catch (error) {
                console.error(`Failed to join lobby: ${error}`);
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };

        readSessions();

        return () => {
            cancelled = true;
            lobby?.leave().catch(() => {});
        };
    }, [client]);

    return { sessions, isLoading };
}
