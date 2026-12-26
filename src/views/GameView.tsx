import { CameraControls, CameraControlsImpl } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { XR } from "@react-three/xr";
import { CAMERA_TRANSITION_DURATION, DEFAULT_CAMERA_POSITION } from "../constants/scene";
import { DynamicGameScene } from "../components/common/GameScene";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { SessionContext } from "../contexts/SessionContext";
import { useNavigate, useParams } from "react-router-dom";
import useClient from "../hooks/useClient";
import { Alert, Badge, Box, Button, Chip, IconButton, Snackbar, Stack, Tooltip, Typography } from "@mui/material";
import { SNACKBAR_COMMON_PROPS } from "../constants/props";
import { SessionMessage } from "../enums/SessionMessage";
import { FONT_FAMILY, TEXT_COLOR } from "../constants/style";
import { SettingContext } from "../contexts/SettingContext";
import type { IGameState, MatchPhase } from "../interfaces/IGameState";
import type { IGameResult } from "../interfaces/IGameResult";
import { Chat, Close, Menu as MenuIcon, NetworkPing, ScreenRotation, ViewInAr } from "@mui/icons-material";
import { blue, grey, purple, red } from "@mui/material/colors";
import { soundEngine } from "../utils/sound";
import useViewport from "../hooks/useViewport";
import { getGameCameraPose } from "../utils/camera";
import Scoreboard from "../components/common/Scoreboard";
import ChatPanel from "../components/common/ChatPanel";
import { motion } from "motion/react";
import VRPlayerRig from "../components/vr/VRPlayerRig";
import VRHud3D from "../components/vr/VRHud3D";
import { checkWebXRVRSupport, clampVRHeightOffset } from "../utils/vr";
import type { PlayerSide } from "../physics/types";

export default function GameView() {
    const settingContext = useContext(SettingContext);
    const sessionContext = useContext(SessionContext);
    const viewport = useViewport();

    const { reconnectionToken } = useParams();
    const navigate = useNavigate();
    const client = useClient();

    const cameraControlsRef = useRef<CameraControlsImpl | null>(null);
    const isNavigatingToResultRef = useRef(false);
    const prevCountDownRef = useRef<number>(-1);
    const masterVolume = settingContext?.masterVolume ?? 100;
    const masterVolumeRef = useRef<number>(masterVolume);
    const isChatOpenRef = useRef<boolean>(false);
    const lastSeenMessageCountRef = useRef<number>(0);
    const isInVRRef = useRef<boolean>(false);
    const pendingVRResultRef = useRef<IGameResult | null>(null);

    const [isControlsReady, setIsControlsReady] = useState(false);
    const [phase, setPhase] = useState<MatchPhase>("countdown");
    const [countDown, setCountDown] = useState(3);
    const [lastGoalBy, setLastGoalBy] = useState<"" | PlayerSide>("");
    const [disconnectedPlayerName, setDisconnectedPlayerName] = useState("");
    const [reconnectSecondsLeft, setReconnectSecondsLeft] = useState(0);
    const [round, setRound] = useState(1);
    const [redName, setRedName] = useState("Red");
    const [blueName, setBlueName] = useState("Blue");
    const [redScore, setRedScore] = useState(0);
    const [blueScore, setBlueScore] = useState(0);
    const [targetScore, setTargetScore] = useState(5);
    const [winnerSide, setWinnerSide] = useState<"" | PlayerSide>("");
    const [endReasonText, setEndReasonText] = useState("");

    const [pingMs, setPingMs] = useState<number | null>(null);
    const [isEscMenuOpen, setIsEscMenuOpen] = useState(false);
    const [isVRMenuOpen, setIsVRMenuOpen] = useState(false);
    const [isChatDrawerOpen, setIsChatDrawerOpen] = useState(false);
    const [seenChat, setSeenChat] = useState(true);
    const [confirmLeave, setConfirmLeave] = useState(false);
    const [dismissedRotateHint, setDismissedRotateHint] = useState(false);
    const [isVRSupported, setIsVRSupported] = useState<boolean>(false);
    const [isInVR, setIsInVR] = useState<boolean>(false);

    const [openAlert, setOpenAlert] = useState(false);
    const [isError, setIsError] = useState(false);
    const [message, setMessage] = useState("");

    const activeSession = sessionContext?.activeSession ?? null;
    const setActiveSession = sessionContext?.setActiveSession;
    const store = settingContext?.store;
    const vrHand = settingContext?.vrHand ?? "right";
    const setVrHand = settingContext?.setVrHand;
    const vrHeightOffset = settingContext?.vrHeightOffset ?? 0;
    const setVrHeightOffset = settingContext?.setVrHeightOffset;

    const currentPlayer = activeSession?.state?.players?.get(activeSession.sessionId);
    const isSpectator = currentPlayer?.role === "spectator";
    const myRole: "player" | "spectator" = isSpectator ? "spectator" : "player";
    const mySide: PlayerSide | "" =
        currentPlayer?.role === "player"
            ? ((currentPlayer.side || (currentPlayer.isHost ? "red" : "blue")) as PlayerSide)
            : "";

    useEffect(() => {
        masterVolumeRef.current = masterVolume;
    }, [masterVolume]);

    useEffect(() => {
        isChatOpenRef.current = isChatDrawerOpen;
    }, [isChatDrawerOpen]);

    useEffect(() => {
        isInVRRef.current = isInVR;
    }, [isInVR]);

    // Check WebXR immersive-vr capability and subscribe to XR store mode changes
    useEffect(() => {
        let mounted = true;
        checkWebXRVRSupport().then((supported) => {
            if (mounted) setIsVRSupported(supported);
        });

        if (!store) return () => { mounted = false; };

        const syncMode = () => {
            const activeVR = store.getState().mode === "immersive-vr";
            setIsInVR(activeVR);
            if (!activeVR) {
                setIsVRMenuOpen(false);
                // If match finished while in VR, navigate smoothly once VR session ends
                if (pendingVRResultRef.current) {
                    const result = pendingVRResultRef.current;
                    pendingVRResultRef.current = null;
                    activeSession?.leave(true).catch(() => {});
                    setActiveSession?.(null);
                    navigate("/game/result", { replace: true, state: result });
                }
            }
        };

        syncMode();
        const unsubStore = store.subscribe(syncMode);
        const unsubEnd = store.onSessionEnd(syncMode);

        return () => {
            mounted = false;
            unsubStore();
            unsubEnd();
        };
    }, [activeSession, navigate, setActiveSession, store]);

    const handleOpenAlert = useCallback((error: boolean, alertMessage: string) => {
        setIsError(error);
        setMessage(alertMessage);
        setOpenAlert(true);
    }, []);

    const handleUpdatePlayerView = useCallback(() => {
        if (isInVRRef.current) return;
        const cameraControls = cameraControlsRef.current;
        if (!activeSession?.state?.players || !cameraControls) return;

        const player = activeSession.state.players.get(activeSession.sessionId);
        if (!player) return;

        const role = player.role === "player" ? "player" : "spectator";
        const side = player.side || (player.isHost ? "red" : "blue");
        const pose = getGameCameraPose(role, side, viewport);

        cameraControls.setLookAt(
            pose.position[0],
            pose.position[1],
            pose.position[2],
            pose.target[0],
            pose.target[1],
            pose.target[2],
            true
        );
    }, [activeSession, viewport]);

    // Unlock Web Audio on first user interaction
    useEffect(() => {
        const unlock = () => soundEngine.unlock();
        window.addEventListener("pointerdown", unlock, { passive: true });
        window.addEventListener("keydown", unlock, { passive: true });
        return () => {
            window.removeEventListener("pointerdown", unlock);
            window.removeEventListener("keydown", unlock);
        };
    }, []);

    // Esc closes chat drawer first, then toggles match menu
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key !== "Escape") return;
            const activeEl = document.activeElement as HTMLElement | null;
            if (activeEl && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA")) {
                activeEl.blur();
                return;
            }
            if (isChatOpenRef.current) {
                setIsChatDrawerOpen(false);
                return;
            }
            setConfirmLeave(false);
            setIsEscMenuOpen((prev) => !prev);
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, []);

    // Reconnection & room state/message subscriptions
    useEffect(() => {
        let cancelled = false;
        let reconnectTimeout: ReturnType<typeof setTimeout> | null = null;

        if (!activeSession) {
            if (reconnectionToken) {
                reconnectTimeout = setTimeout(() => {
                    client
                        .reconnect(reconnectionToken)
                        .then((session) => {
                            if (cancelled) {
                                session.leave(true).catch(() => {});
                                return;
                            }
                            setActiveSession?.(session);
                            handleOpenAlert(false, "Successfully reconnected to session");
                            navigate(`/game/${session.reconnectionToken}`, { replace: true });
                        })
                        .catch(() => {
                            if (!cancelled) {
                                handleOpenAlert(true, "Unable to reconnect to session");
                                navigate("/", { replace: true });
                            }
                        });
                }, 100);
            } else {
                navigate("/", { replace: true });
            }

            return () => {
                cancelled = true;
                if (reconnectTimeout) clearTimeout(reconnectTimeout);
            };
        }

        isNavigatingToResultRef.current = false;

        const syncFromState = (state: IGameState) => {
            setPhase((state.phase as MatchPhase) ?? "countdown");
            setCountDown(state.countDown);
            setLastGoalBy((state.lastGoalBy as "" | PlayerSide) ?? "");
            setDisconnectedPlayerName(state.disconnectedPlayerName ?? "");
            setReconnectSecondsLeft(state.reconnectSecondsLeft ?? 0);
            setRound(state.round ?? 1);
            setRedScore(state.redScore ?? 0);
            setBlueScore(state.blueScore ?? 0);
            setTargetScore(state.maxRounds ?? 5);

            state.players?.forEach((player) => {
                if (player.role !== "player") return;
                if (player.side === "red" || (!player.side && player.isHost)) {
                    setRedName(player.name);
                } else {
                    setBlueName(player.name);
                }
            });

            const msgCount = state.messages?.length ?? 0;
            if (isChatOpenRef.current) {
                lastSeenMessageCountRef.current = msgCount;
                setSeenChat(true);
            } else if (msgCount > lastSeenMessageCountRef.current) {
                setSeenChat(false);
            }

            if (state.countDown !== prevCountDownRef.current && state.countDown >= 0 && state.countDown <= 3) {
                soundEngine.playCountdown(state.countDown === 0, masterVolumeRef.current);
            }
            prevCountDownRef.current = state.countDown;
        };

        if (activeSession.state) {
            lastSeenMessageCountRef.current = activeSession.state.messages?.length ?? 0;
            syncFromState(activeSession.state);
        }
        handleUpdatePlayerView();

        const handleStateChange = (state: IGameState) => {
            syncFromState(state);
        };

        const offResult = activeSession.onMessage(SessionMessage.NAVIGATE_TO_RESULT, (payload?: IGameResult) => {
            if (isNavigatingToResultRef.current) return;
            isNavigatingToResultRef.current = true;

            let result: IGameResult;
            if (payload && typeof payload.redScore === "number" && typeof payload.blueScore === "number") {
                result = payload;
            } else {
                let rName = "Red";
                let bName = "Blue";
                activeSession.state.players.forEach((player) => {
                    if (player.role !== "player") return;
                    if (player.side === "red" || player.isHost) rName = player.name;
                    else bName = player.name;
                });
                result = {
                    redName: rName,
                    blueName: bName,
                    redScore: activeSession.state.redScore,
                    blueScore: activeSession.state.blueScore,
                    winnerSide: activeSession.state.winnerSide,
                    reason: activeSession.state.endReason || "score",
                };
            }

            setRedName(result.redName);
            setBlueName(result.blueName);
            setRedScore(result.redScore);
            setBlueScore(result.blueScore);
            setWinnerSide((result.winnerSide as "" | PlayerSide) || "");
            setEndReasonText(
                result.reason === "forfeit"
                    ? `${result.forfeitedBy || "Opponent"} left the match (Forfeit)`
                    : result.reason === "disconnect_timeout"
                      ? `${result.forfeitedBy || "Opponent"} disconnected (Timeout)`
                      : ""
            );
            setPhase("finished");

            // If inside VR, display the 3D Result Panel until user clicks Exit VR
            if (isInVRRef.current) {
                pendingVRResultRef.current = result;
                soundEngine.playMatchEnd(masterVolumeRef.current);
                return;
            }

            activeSession
                .leave(true)
                .catch(() => {})
                .finally(() => {
                    setActiveSession?.(null);
                    navigate("/game/result", { replace: true, state: result });
                });
        });

        const handleLeave = () => {
            if (isNavigatingToResultRef.current) return;
            store?.getState().session?.end().catch(() => {});
            setActiveSession?.(null);
            navigate("/", { replace: true });
        };

        activeSession.onStateChange(handleStateChange);
        activeSession.onLeave(handleLeave);

        return () => {
            cancelled = true;
            if (reconnectTimeout) clearTimeout(reconnectTimeout);
            activeSession.onStateChange.remove(handleStateChange);
            activeSession.onLeave.remove(handleLeave);
            offResult();
        };
    }, [activeSession, client, handleOpenAlert, handleUpdatePlayerView, navigate, reconnectionToken, setActiveSession, store]);

    useEffect(() => {
        if (activeSession && isControlsReady && !isInVR) {
            handleUpdatePlayerView();
        }
    }, [activeSession, isControlsReady, isInVR, handleUpdatePlayerView]);

    const handleEnterVR = () => {
        if (!store) return;
        soundEngine.unlock();
        if (store.getState().mode === "immersive-vr") {
            store.getState().session?.end().catch(() => {});
            return;
        }
        store
            .enterVR()
            .then((session) => {
                if (!session) {
                    handleOpenAlert(true, "WebXR VR not detected — open on Meta Quest 3 or enable Immersive Web Emulator");
                }
            })
            .catch(() => {
                handleOpenAlert(true, "Unable to enter VR — check Meta Quest 3 browser or Immersive Web Emulator");
            });
    };

    const handleExitVR = () => {
        store?.getState().session?.end().catch(() => {});
    };

    const handleLeaveMatch = () => {
        store?.getState().session?.end().catch(() => {});
        if (!activeSession) {
            navigate("/", { replace: true });
            return;
        }
        if (!isSpectator) {
            try {
                activeSession.send(SessionMessage.FORFEIT_GAME);
            } catch {
                // Fallback to direct leave
            }
        }
        activeSession
            .leave(true)
            .catch(() => {})
            .finally(() => {
                setActiveSession?.(null);
                navigate("/", { replace: true });
            });
    };

    const handleToggleVRHand = () => {
        setVrHand?.((prev) => {
            const next = prev === "right" ? "left" : "right";
            localStorage.setItem("vr-hand", next);
            return next;
        });
    };

    const handleAdjustVRHeight = (delta: number) => {
        setVrHeightOffset?.((prev) => {
            const next = clampVRHeightOffset(prev + delta);
            localStorage.setItem("vr-height-offset", String(next));
            return next;
        });
    };

    const handleResetVRHeight = () => {
        setVrHeightOffset?.(0);
        localStorage.setItem("vr-height-offset", "0");
    };

    const handleToggleChatDrawer = () => {
        setIsChatDrawerOpen((prev) => {
            const next = !prev;
            if (next) {
                lastSeenMessageCountRef.current = activeSession?.state?.messages?.length ?? 0;
                setSeenChat(true);
            }
            return next;
        });
    };

    const handleCloseAlert = () => setOpenAlert(false);

    if (!settingContext || !sessionContext || !store) return null;

    const pingColor =
        pingMs === null ? "#a1a1aa" : pingMs < 60 ? "#22c55e" : pingMs < 120 ? "#eab308" : "#ef4444";

    return (
        <Box className="relative w-full h-dvh overflow-hidden touch-none select-none">
            {/* Desktop Top-Center Ping, Enter VR & Menu HUD */}
            {viewport.isDesktop ? (
                <Stack
                    className="fixed top-4 left-1/2 -translate-x-1/2 z-30 items-center pointer-events-auto"
                    direction={"row"}
                    spacing={1.25}
                >
                    <Chip
                        icon={<NetworkPing sx={{ color: `${pingColor} !important`, fontSize: 16 }} />}
                        label={pingMs !== null ? `${pingMs} ms` : "-- ms"}
                        size="small"
                        className={`${FONT_FAMILY} bg-zinc-900/85! text-zinc-100! outline-2 outline-zinc-700`}
                        sx={{ "& .MuiChip-label": { color: pingColor, fontWeight: 600 } }}
                    />
                    <Tooltip title={isVRSupported ? "Enter WebXR VR (Quest 3 / Emulator)" : "Requires WebXR / Immersive Web Emulator"}>
                        <Button
                            size="small"
                            variant="contained"
                            startIcon={<ViewInAr className="size-4!" />}
                            className={`${FONT_FAMILY} ${TEXT_COLOR} text-xs! normal-case! bg-purple-600! hover:bg-purple-500! outline-2! outline-purple-400!`}
                            sx={{ boxShadow: `-3px 3px 0 ${purple[900]}` }}
                            disableRipple
                            onClick={handleEnterVR}
                        >
                            {isInVR ? "Exit VR" : "Enter VR"}
                        </Button>
                    </Tooltip>
                    <IconButton
                        size="small"
                        aria-label="Open match menu"
                        className="bg-zinc-900/85! outline-2! outline-zinc-700! hover:bg-zinc-800!"
                        onClick={() => {
                            setConfirmLeave(false);
                            setIsEscMenuOpen((prev) => !prev);
                        }}
                    >
                        <MenuIcon className={`size-4! ${TEXT_COLOR}`} />
                    </IconButton>
                </Stack>
            ) : (
                /* Mobile & Tablet Unified Compact Top HUD Bar */
                <Stack className="fixed top-0 inset-x-0 z-30 safe-hud-top pointer-events-none" spacing={1}>
                    <Stack className="w-full items-center justify-between gap-2" direction={"row"}>
                        <Box className="min-w-0 flex-1 flex justify-start">
                            <Scoreboard compact />
                        </Box>

                        <Stack className="shrink-0 items-center pointer-events-auto" direction={"row"} spacing={0.75}>
                            <Chip
                                icon={<NetworkPing sx={{ color: `${pingColor} !important`, fontSize: 14 }} />}
                                label={pingMs !== null ? `${pingMs}ms` : "--"}
                                size="small"
                                className={`${FONT_FAMILY} h-8! bg-zinc-900/85! outline-2 outline-zinc-700`}
                                sx={{
                                    "& .MuiChip-icon": {
                                        display: { xs: "none", sm: "inline-flex" },
                                    },
                                    "& .MuiChip-label": {
                                        color: pingColor,
                                        fontWeight: 600,
                                        fontSize: "11px",
                                        px: { xs: 1, sm: 0.75 },
                                    },
                                }}
                            />
                            <IconButton
                                size="small"
                                aria-label="Enter VR"
                                className="size-9! bg-purple-700/90! outline-2! outline-purple-400!"
                                onClick={handleEnterVR}
                            >
                                <ViewInAr className={`size-4! ${TEXT_COLOR}`} />
                            </IconButton>
                            <IconButton
                                size="small"
                                aria-label="Toggle chat"
                                className="size-9! bg-zinc-900/85! outline-2! outline-zinc-700!"
                                onClick={handleToggleChatDrawer}
                            >
                                <Badge
                                    badgeContent={seenChat ? 0 : 1}
                                    color={"error"}
                                    variant={"dot"}
                                    anchorOrigin={{ horizontal: "right", vertical: "top" }}
                                >
                                    <Chat className={`size-4! ${TEXT_COLOR}`} />
                                </Badge>
                            </IconButton>
                            <IconButton
                                size="small"
                                aria-label="Open match menu"
                                className="size-9! bg-zinc-900/85! outline-2! outline-zinc-700!"
                                onClick={() => {
                                    setIsChatDrawerOpen(false);
                                    setConfirmLeave(false);
                                    setIsEscMenuOpen((prev) => !prev);
                                }}
                            >
                                <MenuIcon className={`size-4! ${TEXT_COLOR}`} />
                            </IconButton>
                        </Stack>
                    </Stack>

                    {/* Gentle Portrait Recommendation Pill for Phone Landscape */}
                    {viewport.isPhoneLandscape && !dismissedRotateHint && (
                        <Box className="self-center pointer-events-auto">
                            <Stack
                                className="items-center px-3 py-1 rounded-full bg-zinc-900/85 backdrop-blur-xs outline-1 outline-amber-500/60"
                                direction={"row"}
                                spacing={1}
                            >
                                <ScreenRotation className="size-3.5! text-amber-400" />
                                <Typography className={`${FONT_FAMILY} text-amber-300 text-[10px]!`}>
                                    Portrait view is recommended for best table angle
                                </Typography>
                                <IconButton
                                    size="small"
                                    aria-label="Dismiss rotate hint"
                                    className="p-0.5!"
                                    onClick={() => setDismissedRotateHint(true)}
                                >
                                    <Close className="size-3.5! text-zinc-400" />
                                </IconButton>
                            </Stack>
                        </Box>
                    )}
                </Stack>
            )}

            {/* Mobile & Tablet Slide-Over Chat Drawer */}
            {viewport.isCompactLayout && isChatDrawerOpen && (
                <Box
                    className="fixed inset-0 z-40 flex justify-end bg-zinc-950/50 backdrop-blur-[2px] pointer-events-auto"
                    onClick={() => setIsChatDrawerOpen(false)}
                >
                    <Box
                        className="w-[86vw] max-w-sm h-full bg-zinc-900/95 border-l-2 border-zinc-700 safe-drawer-pad overflow-hidden"
                        component={motion.div}
                        initial={{ x: "100%" }}
                        animate={{ x: 0 }}
                        transition={{ duration: 0.22, ease: "easeOut" }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <ChatPanel embedded onClose={() => setIsChatDrawerOpen(false)} />
                    </Box>
                </Box>
            )}

            {/* Countdown Banner (2D DOM for non-VR) */}
            {!isInVR && countDown >= 0 && phase !== "paused_disconnect" && phase !== "goal" && activeSession?.state && (
                <Stack className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 items-center pointer-events-none" spacing={1.5}>
                    {countDown > 0 && (
                        <Box className="px-5 py-1.5 rounded-full bg-zinc-950/85 backdrop-blur-xs outline-2 outline-zinc-700 shadow-lg">
                            <Typography className={`${FONT_FAMILY} text-amber-300 text-base! sm:text-xl! xl:text-2xl! font-semibold! tracking-widest uppercase leading-none!`}>
                                Round {round}
                            </Typography>
                        </Box>
                    )}
                    <Typography
                        className={`${FONT_FAMILY} ${countDown === 0 ? "text-green-400" : "text-amber-400"} text-5xl! sm:text-7xl! xl:text-9xl! font-bold! leading-none! whitespace-nowrap`}
                        sx={{ textShadow: "0 4px 18px rgba(0, 0, 0, 0.85), 0 0 4px rgba(0, 0, 0, 0.9)" }}
                    >
                        {countDown === 0 ? "Start!" : countDown}
                    </Typography>
                </Stack>
            )}

            {/* Goal Celebration Banner (2D DOM for non-VR) */}
            {!isInVR && phase === "goal" && lastGoalBy && (
                <Box className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 px-6 sm:px-10 py-3.5 sm:py-5 rounded-xl bg-zinc-950/85 outline-3 outline-zinc-700 pointer-events-none">
                    <Typography
                        className={`${FONT_FAMILY} ${lastGoalBy === "red" ? "text-red-500" : "text-blue-400"} text-2xl! sm:text-4xl! xl:text-6xl! font-bold! uppercase whitespace-nowrap`}
                    >
                        {lastGoalBy === "red" ? "Red Scored!" : "Blue Scored!"}
                    </Typography>
                </Box>
            )}

            {/* Disconnect Pause / Reconnect Countdown Overlay */}
            {!isInVR && phase === "paused_disconnect" && (
                <Box className="fixed inset-0 z-40 flex items-center justify-center bg-zinc-950/70 backdrop-blur-xs p-4 pointer-events-auto">
                    <Stack
                        className="w-sm max-w-[90vw] p-6 sm:p-8 items-center text-center bg-zinc-900/95 outline-3 outline-amber-500/80 rounded-xl"
                        spacing={2}
                        sx={{ boxShadow: `-8px 8px 0 ${grey[800]}` }}
                    >
                        <Typography className={`${FONT_FAMILY} text-amber-400 text-xl! sm:text-2xl! font-semibold! uppercase`}>
                            Match Paused
                        </Typography>
                        <Typography className={`${FONT_FAMILY} ${TEXT_COLOR} text-xs! sm:text-sm!`}>
                            {disconnectedPlayerName || "Opponent"} disconnected. Waiting for reconnection...
                        </Typography>
                        <Typography className={`${FONT_FAMILY} text-amber-300 text-4xl! sm:text-5xl! font-bold!`}>
                            {reconnectSecondsLeft}s
                        </Typography>
                        <Typography className={`${FONT_FAMILY} text-zinc-400 text-[11px]! sm:text-xs!`}>
                            If they do not return in time, the match ends by forfeit.
                        </Typography>
                    </Stack>
                </Box>
            )}

            {/* In-Game Esc / Mobile Menu Overlay */}
            {!isInVR && isEscMenuOpen && (
                <Box
                    className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/65 backdrop-blur-xs p-4 pointer-events-auto"
                    onClick={() => {
                        setConfirmLeave(false);
                        setIsEscMenuOpen(false);
                    }}
                >
                    <Stack
                        className="w-xs max-w-[90vw] p-6 sm:p-7 items-center bg-zinc-900/95 outline-3 outline-zinc-700 rounded-xl"
                        spacing={2.5}
                        sx={{ boxShadow: `-8px 8px 0 ${grey[800]}` }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <Typography className={`${FONT_FAMILY} ${TEXT_COLOR} text-xl! sm:text-2xl! font-semibold! uppercase`}>
                            Match Menu
                        </Typography>
                        {!isSpectator && (
                            <Typography className={`${FONT_FAMILY} text-zinc-400 text-xs! text-center`}>
                                The online match continues running in the background.
                            </Typography>
                        )}
                        <Stack className="w-full" spacing={2}>
                            <Button
                                className={`min-h-11! ${FONT_FAMILY} ${TEXT_COLOR} bg-blue-500! outline-2! outline-blue-600!`}
                                variant="contained"
                                sx={{ boxShadow: `-4px 4px 0 ${blue[800]}` }}
                                fullWidth
                                disableRipple
                                onClick={() => {
                                    setConfirmLeave(false);
                                    setIsEscMenuOpen(false);
                                }}
                            >
                                Resume
                            </Button>

                            {!confirmLeave ? (
                                <Button
                                    className={`min-h-11! ${FONT_FAMILY} ${TEXT_COLOR} bg-red-600! outline-2! outline-red-800!`}
                                    variant="contained"
                                    sx={{ boxShadow: `-4px 4px 0 ${red[900]}` }}
                                    fullWidth
                                    disableRipple
                                    onClick={() => {
                                        if (isSpectator) {
                                            handleLeaveMatch();
                                        } else {
                                            setConfirmLeave(true);
                                        }
                                    }}
                                >
                                    {isSpectator ? "Leave Spectating" : "Forfeit & Leave"}
                                </Button>
                            ) : (
                                <Stack spacing={1.5}>
                                    <Typography className={`${FONT_FAMILY} text-red-400 text-xs! text-center`}>
                                        Leaving awards the match to your opponent. Confirm?
                                    </Typography>
                                    <Stack direction="row" spacing={1.5}>
                                        <Button
                                            className={`flex-1 min-h-10! ${FONT_FAMILY} ${TEXT_COLOR} bg-red-600! outline-2! outline-red-800!`}
                                            variant="contained"
                                            disableRipple
                                            onClick={handleLeaveMatch}
                                        >
                                            Confirm
                                        </Button>
                                        <Button
                                            className={`flex-1 min-h-10! ${FONT_FAMILY} ${TEXT_COLOR} bg-zinc-800! outline-2! outline-zinc-600!`}
                                            variant="contained"
                                            disableRipple
                                            onClick={() => setConfirmLeave(false)}
                                        >
                                            Cancel
                                        </Button>
                                    </Stack>
                                </Stack>
                            )}
                        </Stack>
                    </Stack>
                </Box>
            )}

            {/* 3D Arena Canvas with full WebXR support */}
            <Canvas className="w-full h-dvh! touch-none" camera={{ position: DEFAULT_CAMERA_POSITION, fov: 50 }} shadows>
                <XR store={store}>
                    <ambientLight intensity={1.8} />
                    <directionalLight position={[2, 4, 2]} intensity={1.2} castShadow />
                    <CameraControls
                        ref={(node) => {
                            cameraControlsRef.current = node;
                            if (node && !isControlsReady) {
                                setIsControlsReady(true);
                            }
                        }}
                        smoothTime={CAMERA_TRANSITION_DURATION}
                        enabled={false}
                    />
                    <VRPlayerRig role={myRole} side={mySide} heightOffset={vrHeightOffset} />
                    <DynamicGameScene
                        onPingUpdate={setPingMs}
                        isMenuOpen={isEscMenuOpen || isVRMenuOpen}
                        isChatOpen={isChatDrawerOpen}
                        onToggleVRMenu={() => setIsVRMenuOpen((prev) => !prev)}
                    />
                    <VRHud3D
                        role={myRole}
                        side={mySide}
                        redName={redName}
                        blueName={blueName}
                        redScore={redScore}
                        blueScore={blueScore}
                        targetScore={targetScore}
                        round={round}
                        phase={phase}
                        countDown={countDown}
                        lastGoalBy={lastGoalBy}
                        pingMs={pingMs}
                        disconnectedPlayerName={disconnectedPlayerName}
                        reconnectSecondsLeft={reconnectSecondsLeft}
                        winnerSide={winnerSide}
                        endReasonText={endReasonText}
                        isMenuOpen={isVRMenuOpen}
                        onToggleMenu={() => setIsVRMenuOpen((prev) => !prev)}
                        vrHand={vrHand}
                        onToggleHand={handleToggleVRHand}
                        vrHeightOffset={vrHeightOffset}
                        onAdjustHeight={handleAdjustVRHeight}
                        onResetHeight={handleResetVRHeight}
                        onExitVR={handleExitVR}
                        onLeaveMatch={handleLeaveMatch}
                    />
                </XR>
            </Canvas>

            <Snackbar open={openAlert} {...SNACKBAR_COMMON_PROPS} onClose={handleCloseAlert}>
                <Alert severity={isError ? "error" : "success"} variant={"filled"} onClose={handleCloseAlert}>
                    {message}
                </Alert>
            </Snackbar>
        </Box>
    );
}
