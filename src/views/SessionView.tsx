import { Alert, Badge, Box, Button, IconButton, Portal, Snackbar, Stack, Tooltip } from "@mui/material";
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
import { Chat, SportsHockey, Visibility } from "@mui/icons-material";
import { FONT_FAMILY, TEXT_COLOR } from "../constants/style";
import ChatPanel from "../components/common/ChatPanel";
import { motion } from "motion/react";
import { grey } from "@mui/material/colors";
import useViewport from "../hooks/useViewport";

type CompactTab = "room" | "spectators" | "chat";

export default function SessionView() {
    const sessionContext = useContext(SessionContext);
    const menuContext = useContext(MenuContext);
    const viewport = useViewport();

    const activeSession = sessionContext?.activeSession ?? null;
    const setActiveSession = sessionContext?.setActiveSession;
    const setSessionViewport = menuContext?.setSessionViewport;
    const setMenuAction = menuContext?.setMenuAction;

    const { reconnectionToken } = useParams();
    const navigate = useNavigate();
    const client = useClient();

    const useTwoColumnLayout = viewport.isDesktop || viewport.isTabletLandscape;

    const [activeRightPanel, setActiveRightPanel] = useState<"spectators" | "chat">("spectators");
    const [compactTab, setCompactTab] = useState<CompactTab>("room");
    const [spectatorBadgeText, setSpectatorBadgeText] = useState("0/0");
    const [seenChat, setSeenChat] = useState(true);
    const [openAlert, setOpenAlert] = useState(false);
    const [isError, setIsError] = useState(false);
    const [message, setMessage] = useState("");

    const isViewingChatRef = useRef(false);
    const lastSeenMessageCountRef = useRef(0);

    useEffect(() => {
        isViewingChatRef.current = useTwoColumnLayout ? activeRightPanel === "chat" : compactTab === "chat";
    }, [activeRightPanel, compactTab, useTwoColumnLayout]);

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
            setSpectatorBadgeText(`${state.spectatorCount ?? 0}/${state.maxSpectators ?? 0}`);

            const msgCount = state.messages?.length ?? 0;
            if (isViewingChatRef.current) {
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

    const handleSwitchToChatPanel = () => {
        setActiveRightPanel("chat");
        lastSeenMessageCountRef.current = activeSession?.state?.messages?.length ?? 0;
        setSeenChat(true);
    };

    const handleCompactTabChange = (tab: CompactTab) => {
        setCompactTab(tab);
        if (tab === "chat") {
            lastSeenMessageCountRef.current = activeSession?.state?.messages?.length ?? 0;
            setSeenChat(true);
        }
    };

    const handleCloseAlert = () => setOpenAlert(false);

    return (
        <>
            {useTwoColumnLayout ? (
                <Stack className="w-full h-dvh justify-between items-stretch overflow-hidden" direction={"row"}>
                    <SessionControlPanel />
                    <Box
                        className="relative h-full flex flex-col"
                        component={motion.div}
                        initial={{ opacity: 0, x: 40 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.45 }}
                    >
                        <Stack className="absolute -left-5 md:left-[2px] lg:left-[4.9px] top-1/10 z-10" spacing={1.5}>
                            <Tooltip title={"Spectators"} placement={"left"} arrow>
                                <IconButton
                                    className={`outline-2! rounded-l-sm! rounded-r-none! ${activeRightPanel === "spectators" ? "bg-zinc-800! outline-zinc-500!" : "bg-zinc-900! outline-zinc-800!"}`}
                                    onClick={handleSwitchToSpectatorPanel}
                                >
                                    <Visibility className={`size-4! ${TEXT_COLOR}`} />
                                </IconButton>
                            </Tooltip>
                            <Tooltip title={"Chat"} placement={"left"} arrow>
                                <IconButton
                                    className={`outline-2! rounded-l-sm! rounded-r-none! ${activeRightPanel === "chat" ? "bg-zinc-800! outline-zinc-500!" : "bg-zinc-900! outline-zinc-800!"}`}
                                    disableRipple
                                    onClick={handleSwitchToChatPanel}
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
            ) : (
                <Box className="w-full h-dvh flex items-center justify-center pl-6 pr-5 py-5 sm:p-6 overflow-hidden">
                    <Stack
                        className="w-full max-w-lg h-[88dvh] max-h-[760px] p-4 sm:p-6 rounded-xl bg-zinc-900/80 backdrop-blur-xs outline-3 outline-zinc-800 overflow-hidden"
                        spacing={2}
                        sx={{ boxShadow: `-8px 8px 0 ${grey[800]}` }}
                    >
                        {/* 3-Tab Segmented Bar for Mobile & Portrait Tablet */}
                        <Stack
                            className="w-full p-1 rounded-lg bg-zinc-950/80 outline-2 outline-zinc-700 shrink-0"
                            direction={"row"}
                            spacing={0.5}
                        >
                            <Button
                                className={`flex-1 min-w-0! min-h-10! px-1.5! whitespace-nowrap ${FONT_FAMILY} text-[11px]! sm:text-xs! normal-case! rounded-md! ${compactTab === "room" ? "bg-blue-600! text-white!" : "bg-transparent! text-zinc-400!"}`}
                                sx={{ "& .MuiButton-startIcon": { mr: 0.5, ml: 0 } }}
                                startIcon={<SportsHockey className="size-3.5! sm:size-4!" />}
                                disableRipple
                                onClick={() => handleCompactTabChange("room")}
                            >
                                Room
                            </Button>
                            <Button
                                className={`flex-1 min-w-0! min-h-10! px-1.5! whitespace-nowrap ${FONT_FAMILY} text-[11px]! sm:text-xs! normal-case! rounded-md! ${compactTab === "spectators" ? "bg-blue-600! text-white!" : "bg-transparent! text-zinc-400!"}`}
                                sx={{ "& .MuiButton-startIcon": { mr: 0.5, ml: 0 } }}
                                startIcon={<Visibility className="size-3.5! sm:size-4!" />}
                                disableRipple
                                onClick={() => handleCompactTabChange("spectators")}
                            >
                                Spec ({spectatorBadgeText})
                            </Button>
                            <Button
                                className={`flex-1 min-w-0! min-h-10! px-1.5! whitespace-nowrap ${FONT_FAMILY} text-[11px]! sm:text-xs! normal-case! rounded-md! ${compactTab === "chat" ? "bg-blue-600! text-white!" : "bg-transparent! text-zinc-400!"}`}
                                sx={{ "& .MuiButton-startIcon": { mr: 0.5, ml: 0 } }}
                                startIcon={
                                    <Badge
                                        badgeContent={seenChat ? 0 : 1}
                                        color={"error"}
                                        variant={"dot"}
                                        anchorOrigin={{ horizontal: "right", vertical: "top" }}
                                    >
                                        <Chat className="size-3.5! sm:size-4!" />
                                    </Badge>
                                }
                                disableRipple
                                onClick={() => handleCompactTabChange("chat")}
                            >
                                Chat
                            </Button>
                        </Stack>

                        {/* Active Tab Content */}
                        <Box className="w-full flex-1 min-h-0 min-w-0 overflow-hidden">
                            {compactTab === "room" ? (
                                <SessionControlPanel embedded />
                            ) : compactTab === "spectators" ? (
                                <SpectatorControlPanel embedded />
                            ) : (
                                <ChatPanel embedded />
                            )}
                        </Box>
                    </Stack>
                </Box>
            )}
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
