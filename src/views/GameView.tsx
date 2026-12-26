import { CameraControls, CameraControlsImpl } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import {
    BLUE_STRIKER_CAMERA_POSITION,
    CAMERA_TRANSITION_DURATION,
    DEFAULT_CAMERA_POSITION,
    RED_STRIKER_CAMERA_POSITION,
    SPECTATOR_CAMERA_POSITION,
} from "../constants/scene";
import { DynamicGameScene } from "../components/common/GameScene";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { SessionContext } from "../contexts/SessionContext";
import { useNavigate, useParams } from "react-router-dom";
import useClient from "../hooks/useClient";
import { Alert, Box, Button, Chip, IconButton, Snackbar, Stack, Typography } from "@mui/material";
import { SNACKBAR_COMMON_PROPS } from "../constants/props";
import { SessionMessage } from "../enums/SessionMessage";
import { FONT_FAMILY, TEXT_COLOR } from "../constants/style";
import { SettingContext } from "../contexts/SettingContext";
import type { IGameState, MatchPhase } from "../interfaces/IGameState";
import type { IGameResult } from "../interfaces/IGameResult";
import { Menu as MenuIcon, NetworkPing } from "@mui/icons-material";
import { blue, grey, red } from "@mui/material/colors";
import { soundEngine } from "../utils/sound";

export default function GameView() {
    const settingContext = useContext(SettingContext);
    const sessionContext = useContext(SessionContext);

    const { reconnectionToken } = useParams();
    const navigate = useNavigate();
    const client = useClient();

    const cameraControlsRef = useRef<CameraControlsImpl | null>(null);
    const isNavigatingToResultRef = useRef(false);
    const prevCountDownRef = useRef<number>(-1);
    const masterVolume = settingContext?.masterVolume ?? 100;
    const masterVolumeRef = useRef<number>(masterVolume);
    useEffect(() => {
        masterVolumeRef.current = masterVolume;
    }, [masterVolume]);

    const [isControlsReady, setIsControlsReady] = useState(false);
    const [phase, setPhase] = useState<MatchPhase>("countdown");
    const [countDown, setCountDown] = useState(3);
    const [lastGoalBy, setLastGoalBy] = useState<"" | "red" | "blue">("");
    const [disconnectedPlayerName, setDisconnectedPlayerName] = useState("");
    const [reconnectSecondsLeft, setReconnectSecondsLeft] = useState(0);
    const [round, setRound] = useState(1);
    const [pingMs, setPingMs] = useState<number | null>(null);
    const [isEscMenuOpen, setIsEscMenuOpen] = useState(false);
    const [confirmLeave, setConfirmLeave] = useState(false);

    const [openAlert, setOpenAlert] = useState(false);
    const [isError, setIsError] = useState(false);
    const [message, setMessage] = useState("");

    const activeSession = sessionContext?.activeSession ?? null;
    const setActiveSession = sessionContext?.setActiveSession;

    const currentPlayer = activeSession?.state?.players?.get(activeSession.sessionId);
    const isSpectator = currentPlayer?.role === "spectator";

    const handleOpenAlert = useCallback((error: boolean, alertMessage: string) => {
        setIsError(error);
        setMessage(alertMessage);
        setOpenAlert(true);
    }, []);

    const handleUpdatePlayerView = useCallback(() => {
        const cameraControls = cameraControlsRef.current;
        if (!activeSession?.state?.players || !cameraControls) return;

        const player = activeSession.state.players.get(activeSession.sessionId);
        if (player?.role === "player") {
            if (player.side === "red" || (!player.side && player.isHost)) {
                cameraControls.setLookAt(
                    RED_STRIKER_CAMERA_POSITION[0],
                    RED_STRIKER_CAMERA_POSITION[1],
                    RED_STRIKER_CAMERA_POSITION[2],
                    RED_STRIKER_CAMERA_POSITION[0],
                    0,
                    0,
                    true
                );
            } else {
                cameraControls.setLookAt(
                    -BLUE_STRIKER_CAMERA_POSITION[0],
                    BLUE_STRIKER_CAMERA_POSITION[1],
                    BLUE_STRIKER_CAMERA_POSITION[2],
                    -BLUE_STRIKER_CAMERA_POSITION[0],
                    0,
                    0,
                    true
                );
            }
        } else if (player?.role === "spectator") {
            cameraControls.setLookAt(
                SPECTATOR_CAMERA_POSITION[0],
                SPECTATOR_CAMERA_POSITION[1],
                SPECTATOR_CAMERA_POSITION[2],
                0,
                0,
                0,
                true
            );
        }
    }, [activeSession]);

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

    // Esc key toggles in-game menu (only when not focused inside chat/input)
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key !== "Escape") return;
            const activeEl = document.activeElement as HTMLElement | null;
            if (activeEl && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA")) {
                activeEl.blur();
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
            setLastGoalBy(state.lastGoalBy ?? "");
            setDisconnectedPlayerName(state.disconnectedPlayerName ?? "");
            setReconnectSecondsLeft(state.reconnectSecondsLeft ?? 0);
            setRound(state.round ?? 1);

            if (state.countDown !== prevCountDownRef.current && state.countDown >= 0 && state.countDown <= 3) {
                soundEngine.playCountdown(state.countDown === 0, masterVolumeRef.current);
            }
            prevCountDownRef.current = state.countDown;
        };

        if (activeSession.state) {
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
                let redName = "Red";
                let blueName = "Blue";
                activeSession.state.players.forEach((player) => {
                    if (player.role !== "player") return;
                    if (player.side === "red" || player.isHost) redName = player.name;
                    else blueName = player.name;
                });
                result = {
                    redName,
                    blueName,
                    redScore: activeSession.state.redScore,
                    blueScore: activeSession.state.blueScore,
                    winnerSide: activeSession.state.winnerSide,
                    reason: activeSession.state.endReason || "score",
                };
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
    }, [activeSession, client, handleOpenAlert, handleUpdatePlayerView, navigate, reconnectionToken, setActiveSession]);

    useEffect(() => {
        if (activeSession && isControlsReady) {
            handleUpdatePlayerView();
        }
    }, [activeSession, isControlsReady, handleUpdatePlayerView]);

    const handleLeaveMatch = () => {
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

    const handleCloseAlert = () => setOpenAlert(false);

    if (!settingContext || !sessionContext) return null;

    const pingColor =
        pingMs === null ? "#a1a1aa" : pingMs < 60 ? "#22c55e" : pingMs < 120 ? "#eab308" : "#ef4444";

    return (
        <Box className="relative w-full h-screen overflow-hidden touch-none select-none">
            {/* Top-center Ping HUD & Mobile Menu Trigger */}
            <Stack
                className="fixed top-4 left-1/2 -translate-x-1/2 z-30 items-center pointer-events-auto"
                direction={"row"}
                spacing={1.5}
            >
                <Chip
                    icon={<NetworkPing sx={{ color: `${pingColor} !important`, fontSize: 16 }} />}
                    label={pingMs !== null ? `${pingMs} ms` : "-- ms"}
                    size="small"
                    className={`${FONT_FAMILY} bg-zinc-900/85! text-zinc-100! outline-2 outline-zinc-700`}
                    sx={{ "& .MuiChip-label": { color: pingColor, fontWeight: 600 } }}
                />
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

            {/* Countdown Banner */}
            {countDown >= 0 && phase !== "paused_disconnect" && phase !== "goal" && activeSession?.state && (
                <Stack className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 items-center pointer-events-none" spacing={1}>
                    {countDown > 0 && (
                        <Typography className={`${FONT_FAMILY} text-zinc-200 text-xl! xl:text-3xl! tracking-widest uppercase`}>
                            Point {round}
                        </Typography>
                    )}
                    <Typography
                        className={`${FONT_FAMILY} ${countDown === 0 ? "text-green-400" : "text-amber-400"} text-6xl! xl:text-9xl! font-bold! text-shadow-lg! whitespace-nowrap`}
                    >
                        {countDown === 0 ? "Start!" : countDown}
                    </Typography>
                </Stack>
            )}

            {/* Goal Celebration Banner */}
            {phase === "goal" && lastGoalBy && (
                <Box className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 px-10 py-5 rounded-xl bg-zinc-950/85 outline-3 outline-zinc-700 pointer-events-none">
                    <Typography
                        className={`${FONT_FAMILY} ${lastGoalBy === "red" ? "text-red-500" : "text-blue-400"} text-4xl! xl:text-6xl! font-bold! uppercase whitespace-nowrap`}
                    >
                        {lastGoalBy === "red" ? "Red Scored!" : "Blue Scored!"}
                    </Typography>
                </Box>
            )}

            {/* Disconnect Pause / Reconnect Countdown Overlay */}
            {phase === "paused_disconnect" && (
                <Box className="fixed inset-0 z-40 flex items-center justify-center bg-zinc-950/70 backdrop-blur-xs pointer-events-auto">
                    <Stack
                        className="w-sm max-w-[90vw] p-8 items-center text-center bg-zinc-900/95 outline-3 outline-amber-500/80 rounded-xl"
                        spacing={2.5}
                        sx={{ boxShadow: `-8px 8px 0 ${grey[800]}` }}
                    >
                        <Typography className={`${FONT_FAMILY} text-amber-400 text-2xl! font-semibold! uppercase`}>
                            Match Paused
                        </Typography>
                        <Typography className={`${FONT_FAMILY} ${TEXT_COLOR} text-sm!`}>
                            {disconnectedPlayerName || "Opponent"} disconnected. Waiting for reconnection...
                        </Typography>
                        <Typography className={`${FONT_FAMILY} text-amber-300 text-5xl! font-bold!`}>
                            {reconnectSecondsLeft}s
                        </Typography>
                        <Typography className={`${FONT_FAMILY} text-zinc-400 text-xs!`}>
                            If they do not return in time, the match ends by forfeit.
                        </Typography>
                    </Stack>
                </Box>
            )}

            {/* In-Game Esc Menu Overlay (does not pause online match) */}
            {isEscMenuOpen && (
                <Box
                    className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/65 backdrop-blur-xs pointer-events-auto"
                    onClick={() => {
                        setConfirmLeave(false);
                        setIsEscMenuOpen(false);
                    }}
                >
                    <Stack
                        className="w-xs max-w-[90vw] p-7 items-center bg-zinc-900/95 outline-3 outline-zinc-700 rounded-xl"
                        spacing={3}
                        sx={{ boxShadow: `-8px 8px 0 ${grey[800]}` }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <Typography className={`${FONT_FAMILY} ${TEXT_COLOR} text-2xl! font-semibold! uppercase`}>
                            Match Menu
                        </Typography>
                        {!isSpectator && (
                            <Typography className={`${FONT_FAMILY} text-zinc-400 text-xs! text-center`}>
                                The online match continues running in the background.
                            </Typography>
                        )}
                        <Stack className="w-full" spacing={2}>
                            <Button
                                className={`${FONT_FAMILY} ${TEXT_COLOR} bg-blue-500! outline-2! outline-blue-600!`}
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
                                    className={`${FONT_FAMILY} ${TEXT_COLOR} bg-red-600! outline-2! outline-red-800!`}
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
                                            className={`flex-1 ${FONT_FAMILY} ${TEXT_COLOR} bg-red-600! outline-2! outline-red-800!`}
                                            variant="contained"
                                            disableRipple
                                            onClick={handleLeaveMatch}
                                        >
                                            Confirm
                                        </Button>
                                        <Button
                                            className={`flex-1 ${FONT_FAMILY} ${TEXT_COLOR} bg-zinc-800! outline-2! outline-zinc-600!`}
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

            {/* 3D Arena Canvas */}
            <Canvas className="w-full h-screen! touch-none" camera={{ position: DEFAULT_CAMERA_POSITION, fov: 50 }} shadows>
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
                <DynamicGameScene onPingUpdate={setPingMs} isMenuOpen={isEscMenuOpen} />
            </Canvas>

            <Snackbar open={openAlert} {...SNACKBAR_COMMON_PROPS} onClose={handleCloseAlert}>
                <Alert severity={isError ? "error" : "success"} variant={"filled"} onClose={handleCloseAlert}>
                    {message}
                </Alert>
            </Snackbar>
        </Box>
    );
}
