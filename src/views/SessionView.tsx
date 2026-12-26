import { Alert, Badge, Box, IconButton, Portal, Snackbar, Stack, Tooltip } from "@mui/material";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import useClient from "../hooks/useClient";
import { SessionContext } from "../contexts/SessionContext";
import { SNACKBAR_COMMON_PROPS } from "../constants/props";
import { MenuContext } from "../contexts/MenuContext";
import { SessionViewport } from "../enums/SessionViewport";
import SessionControlPanel from "../components/session_view/SessionControlPanel";
import { MenuAction } from "../enums/MenuAction";
import SpectatorControlPanel from "../components/session_view/SpectatorControlPanel";
import { SessionMessage } from "../enums/SessionMessage";
import type { IErrorMessage } from "../interfaces/IErrorMessage";
import type { IGameState } from "../interfaces/IGameState";
import { Chat, Visibility } from "@mui/icons-material";
import { TEXT_COLOR } from "../constants/style";
import ChatPanel from "../components/common/ChatPanel";
import { motion } from "motion/react";

export default function SessionView() {
    const sessionContext = useContext(SessionContext);
    const menuContext = useContext(MenuContext);

    const activeSession = sessionContext?.activeSession ?? null;
    const setActiveSession = sessionContext?.setActiveSession;
    const setSessionViewport = menuContext?.setSessionViewport;
    const setMenuAction = menuContext?.setMenuAction;

    const { reconnectionToken } = useParams();
    const navigate = useNavigate();
    const client = useClient();

    const [activeRightPanel, setActiveRightPanel] = useState<"spectators" | "chat">("spectators");
    const [seenChat, setSeenChat] = useState(true);
    const [openAlert, setOpenAlert] = useState(false);
    const [isError, setIsError] = useState(false);
    const [message, setMessage] = useState("");

    const activeRightPanelRef = useRef<"spectators" | "chat">(activeRightPanel);
    const lastSeenMessageCountRef = useRef(0);
    useEffect(() => {
        activeRightPanelRef.current = activeRightPanel;
    }, [activeRightPanel]);

    const handleOpenAlert = useCallback((error: boolean, alertMsg: string) => {
        setIsError(error);
        setMessage(alertMsg);
        setOpenAlert(true);
    }, []);

    const updateSessionView = useCallback(
        (state: IGameState, sessionId: string) => {
            const player = state.players?.get(sessionId);
            if (!player || !setSessionViewport) return;

            if (player.role === "player") {
                setSessionViewport(
                    player.side === "red" || (!player.side && player.isHost)
                        ? SessionViewport.PLAYER_1
                        : SessionViewport.PLAYER_2
                );
            } else {
                setSessionViewport(SessionViewport.SPECTATOR);
            }
        },
        [setSessionViewport]
    );

    useEffect(() => {
        let cancelled = false;
        let timeout: ReturnType<typeof setTimeout> | null = null;

        if (!activeSession) {
            if (reconnectionToken) {
                timeout = setTimeout(() => {
                    client
                        .reconnect(reconnectionToken)
                        .then((session) => {
                            if (cancelled) {
                                session.leave(true).catch(() => {});
                                return;
                            }
                            setActiveSession?.(session);
                            handleOpenAlert(false, "Successfully reconnected to session");
                            navigate(`/session/${session.reconnectionToken}`, { replace: true });
                        })
                        .catch(() => {
                            if (!cancelled) {
                                handleOpenAlert(true, "Unable to connect to session");
                                setSessionViewport?.(SessionViewport.NONE);
                                setMenuAction?.(MenuAction.ORIGINAL);
                                navigate("/", { replace: true });
                            }
                        });
                }, 100);
            } else {
                navigate("/", { replace: true });
            }

            return () => {
                cancelled = true;
                if (timeout) clearTimeout(timeout);
            };
        }

        const handleStateChange = (state: IGameState) => {
            if (state.hasStarted) {
                navigate(`/game/${activeSession.reconnectionToken}`, { replace: true });
                return;
            }

            updateSessionView(state, activeSession.sessionId);

            const msgCount = state.messages?.length ?? 0;
            const isOnChatPanel = activeRightPanelRef.current === "chat";
            if (isOnChatPanel) {
                lastSeenMessageCountRef.current = msgCount;
                setSeenChat(true);
            } else if (msgCount > lastSeenMessageCountRef.current) {
                setSeenChat(false);
            }
        };

        if (activeSession.state) {
            lastSeenMessageCountRef.current = activeSession.state.messages?.length ?? 0;
            handleStateChange(activeSession.state);
        }

        activeSession.onStateChange(handleStateChange);
        const offError = activeSession.onMessage(SessionMessage.CAUGHT_ERROR, ({ message: errMsg }: IErrorMessage) => {
            handleOpenAlert(true, errMsg);
        });

        return () => {
            cancelled = true;
            if (timeout) clearTimeout(timeout);
            activeSession.onStateChange.remove(handleStateChange);
            offError();
        };
    }, [
        activeSession,
        client,
        handleOpenAlert,
        navigate,
        reconnectionToken,
        setActiveSession,
        setMenuAction,
        setSessionViewport,
        updateSessionView,
    ]);

    if (!sessionContext || !menuContext) return null;

    const handleSwitchToSpectatorPanel = () => {
        setActiveRightPanel("spectators");
    };

    const handleSwitchToChatPanelSwitch = () => {
        setActiveRightPanel("chat");
        lastSeenMessageCountRef.current = activeSession?.state?.messages?.length ?? 0;
        setSeenChat(true);
    };

    const handleCloseAlert = () => setOpenAlert(false);

    return (
        <>
            <Stack className="w-full h-screen justify-between items-center" direction={"row"}>
                <SessionControlPanel />
                <Box
                    className="relative h-full"
                    component={motion.div}
                    initial={{ opacity: 0, x: 50 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.5 }}
                >
                    <Stack className="absolute left-[4.9px] top-1/10" spacing={1.5}>
                        <Tooltip title={"Spectators"} placement={"left"} arrow>
                            <IconButton
                                className="bg-zinc-900! outline-2! outline-zinc-800! rounded-l-sm! rounded-r-none!"
                                onClick={handleSwitchToSpectatorPanel}
                            >
                                <Visibility className={`size-4! ${TEXT_COLOR}`} />
                            </IconButton>
                        </Tooltip>
                        <Tooltip title={"Chat"} placement={"left"} arrow>
                            <IconButton
                                className="bg-zinc-900! outline-2! outline-zinc-800! rounded-l-sm! rounded-r-none!"
                                disableRipple
                                onClick={handleSwitchToChatPanelSwitch}
                            >
                                <Badge
                                    badgeContent={seenChat ? 0 : 1}
                                    color={"error"}
                                    variant={"dot"}
                                    anchorOrigin={{ horizontal: "right", vertical: "bottom" }}
                                >
                                    <Chat className={`size-4! ${TEXT_COLOR}`} />
                                </Badge>
                            </IconButton>
                        </Tooltip>
                    </Stack>
                    {activeRightPanel === "spectators" ? <SpectatorControlPanel /> : <ChatPanel />}
                </Box>
            </Stack>
            <Portal>
                <Snackbar open={openAlert} {...SNACKBAR_COMMON_PROPS} onClose={handleCloseAlert}>
                    <Alert severity={isError ? "error" : "success"} variant={"filled"} onClose={handleCloseAlert}>
                        {message}
                    </Alert>
                </Snackbar>
            </Portal>
        </>
    );
}
