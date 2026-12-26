import { CameraControls, CameraControlsImpl } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { XR } from "@react-three/xr";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Alert, Box, Button, IconButton, Snackbar, Stack, Tooltip, Typography } from "@mui/material";
import { ArrowBack, Pause, PlayArrow, Replay, ViewInAr } from "@mui/icons-material";
import { blue, green, grey, purple } from "@mui/material/colors";
import { Mesh, Plane, Vector2, Vector3 } from "three";
import HockeyTable from "../components/common/HockeyTable";
import Striker from "../components/common/Striker";
import Puck from "../components/common/Puck";
import VRArenaEnvironment from "../components/vr/VRArenaEnvironment";
import VRPlayerRig from "../components/vr/VRPlayerRig";
import VRHud3D from "../components/vr/VRHud3D";
import {
    BLUE_STRIKER_INITIAL_POSITION,
    BLUE_STRIKER_NAME,
    CAMERA_TRANSITION_DURATION,
    DEFAULT_CAMERA_POSITION,
    PUCK_INITIAL_POSITION,
    RED_STRIKER_INITIAL_POSITION,
    RED_STRIKER_NAME,
} from "../constants/scene";
import { FONT_FAMILY, TEXT_COLOR } from "../constants/style";
import { SNACKBAR_COMMON_PROPS } from "../constants/props";
import { SettingContext } from "../contexts/SettingContext";
import { useVRStrikerInput } from "../hooks/useVRStrikerInput";
import useViewport from "../hooks/useViewport";
import { getGameCameraPose } from "../utils/camera";
import { clampVRHeightOffset } from "../utils/vr";
import { soundEngine } from "../utils/sound";
import { FIXED_DT, PUCK_Y, STRIKER_Y, TABLE_SURFACE_Y } from "../physics/constants";
import {
    createInitialPhysicsState,
    resetPhysicsForServe,
    setStrikerTarget,
    stepPhysics,
} from "../physics/engine";
import { createInitialBotAIState, updateBotAITarget, type AIDifficulty } from "../physics/ai";
import type { MatchPhase } from "../interfaces/IGameState";
import type { PlayerSide, ServeSide } from "../physics/types";

const TABLE_PLANE = new Plane(new Vector3(0, 1, 0), -TABLE_SURFACE_Y);
const TOUCH_STRIKER_OFFSET_Z = 0.12;
const PRACTICE_TARGET_SCORE = 5;

type PracticeSceneProps = {
    difficulty: AIDifficulty;
    phase: MatchPhase;
    isPaused: boolean;
    serveToken: number;
    serveSide: ServeSide;
    isMenuOpen: boolean;
    onGoalScored: (scoredBy: PlayerSide) => void;
    onToggleVRMenu: () => void;
};

function PracticeScene({
    difficulty,
    phase,
    isPaused,
    serveToken,
    serveSide,
    isMenuOpen,
    onGoalScored,
    onToggleVRMenu,
}: PracticeSceneProps) {
    const settingContext = useContext(SettingContext);
    const { gl } = useThree();

    const masterVolume = settingContext?.masterVolume ?? 100;
    const touchOffset = settingContext?.touchOffset ?? true;
    const vrHand = settingContext?.vrHand ?? "right";
    const setVrHand = settingContext?.setVrHand;

    const { isVR, sampleVRTarget, pulseHaptics } = useVRStrikerInput({
        preferredHand: vrHand,
        onSelectHand: (hand) => {
            setVrHand?.(hand);
            localStorage.setItem("vr-hand", hand);
        },
        onToggleMenu: onToggleVRMenu,
    });

    const redMeshRef = useRef<Mesh>(null);
    const blueMeshRef = useRef<Mesh>(null);
    const puckMeshRef = useRef<Mesh>(null);
    const vrAimRingRef = useRef<Mesh>(null);
    const planeHitRef = useRef<Vector3>(new Vector3());

    const physicsRef = useRef(createInitialPhysicsState("center"));
    const botAIRef = useRef(createInitialBotAIState());
    const simAccumRef = useRef(0);

    const pointerNdcRef = useRef(new Vector2());
    const lastPointerTypeRef = useRef("mouse");
    const hasValidPointerRef = useRef(false);
    const isTouchingRef = useRef(false);
    const activeTouchIdRef = useRef<number | null>(null);

    const phaseRef = useRef<MatchPhase>(phase);
    const isPausedRef = useRef<boolean>(isPaused);
    const difficultyRef = useRef<AIDifficulty>(difficulty);
    const isMenuOpenRef = useRef<boolean>(isMenuOpen);
    const masterVolumeRef = useRef<number>(masterVolume);
    const touchOffsetRef = useRef<boolean>(touchOffset);
    const onGoalScoredRef = useRef(onGoalScored);
    const pulseHapticsRef = useRef(pulseHaptics);

    useEffect(() => {
        phaseRef.current = phase;
        isPausedRef.current = isPaused;
        difficultyRef.current = difficulty;
        isMenuOpenRef.current = isMenuOpen;
        masterVolumeRef.current = masterVolume;
        touchOffsetRef.current = touchOffset;
        onGoalScoredRef.current = onGoalScored;
        pulseHapticsRef.current = pulseHaptics;

        if (phase !== "playing" || isPaused) {
            hasValidPointerRef.current = false;
            isTouchingRef.current = false;
            activeTouchIdRef.current = null;
        }
    }, [difficulty, isMenuOpen, isPaused, masterVolume, onGoalScored, phase, pulseHaptics, touchOffset]);

    // Reset physics whenever a new serve/match begins
    useEffect(() => {
        resetPhysicsForServe(physicsRef.current, serveSide);
        botAIRef.current = createInitialBotAIState();
        simAccumRef.current = 0;
    }, [serveToken, serveSide]);

    // Track real pointer/touch events on canvas (desktop & mobile)
    useEffect(() => {
        const domElement = gl.domElement;

        const updateNdc = (event: PointerEvent) => {
            const rect = domElement.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return;
            pointerNdcRef.current.set(
                ((event.clientX - rect.left) / rect.width) * 2 - 1,
                -((event.clientY - rect.top) / rect.height) * 2 + 1
            );
        };

        const handlePointerDown = (event: PointerEvent) => {
            if (event.pointerType) lastPointerTypeRef.current = event.pointerType;
            if (event.pointerType === "touch") {
                if (activeTouchIdRef.current !== null) return;
                activeTouchIdRef.current = event.pointerId;
                isTouchingRef.current = true;
                try {
                    domElement.setPointerCapture(event.pointerId);
                } catch {
                    // Ignore unsupported pointer capture
                }
            }
            updateNdc(event);
            hasValidPointerRef.current = true;
        };

        const handlePointerMove = (event: PointerEvent) => {
            if (event.pointerType) lastPointerTypeRef.current = event.pointerType;
            if (event.pointerType === "touch") {
                if (!isTouchingRef.current || activeTouchIdRef.current !== event.pointerId) return;
            } else if (phaseRef.current !== "playing" || isPausedRef.current) {
                return;
            }
            updateNdc(event);
            hasValidPointerRef.current = true;
        };

        const handlePointerUp = (event: PointerEvent) => {
            if (event.pointerType === "touch" && activeTouchIdRef.current === event.pointerId) {
                isTouchingRef.current = false;
                activeTouchIdRef.current = null;
            }
        };

        domElement.addEventListener("pointerdown", handlePointerDown);
        domElement.addEventListener("pointermove", handlePointerMove);
        window.addEventListener("pointerup", handlePointerUp);
        window.addEventListener("pointercancel", handlePointerUp);

        return () => {
            domElement.removeEventListener("pointerdown", handlePointerDown);
            domElement.removeEventListener("pointermove", handlePointerMove);
            window.removeEventListener("pointerup", handlePointerUp);
            window.removeEventListener("pointercancel", handlePointerUp);
        };
    }, [gl]);

    useFrame(({ raycaster, camera }, delta, frame) => {
        const dt = Math.min(delta, 0.05);
        const st = physicsRef.current;

        let showAimRing = false;
        let aimRingX = 0;
        let aimRingZ = 0;

        if (phaseRef.current === "playing" && !isMenuOpenRef.current && !isPausedRef.current) {
            // 1. Update Red (Human) target from VR or Mouse/Touch
            if (isVR) {
                const vrSample = sampleVRTarget(frame);
                if (vrSample) {
                    const clamped = setStrikerTarget(st, "red", vrSample.x, vrSample.z);
                    if (vrSample.mode === "raycast") {
                        showAimRing = true;
                        aimRingX = clamped.x;
                        aimRingZ = clamped.z;
                    }
                }
            } else if (
                !document.hidden &&
                hasValidPointerRef.current &&
                (lastPointerTypeRef.current !== "touch" || isTouchingRef.current)
            ) {
                raycaster.setFromCamera(pointerNdcRef.current, camera);
                const hit = raycaster.ray.intersectPlane(TABLE_PLANE, planeHitRef.current);
                if (hit) {
                    const targetZ =
                        lastPointerTypeRef.current === "touch" && touchOffsetRef.current
                            ? hit.z - TOUCH_STRIKER_OFFSET_Z
                            : hit.z;
                    setStrikerTarget(st, "red", hit.x, targetZ);
                }
            }

            // 2. Step fixed 120Hz local simulation with Bot AI
            simAccumRef.current += dt;
            let ticks = 0;
            while (simAccumRef.current >= FIXED_DT && ticks < 6) {
                simAccumRef.current -= FIXED_DT;
                ticks++;

                const botTarget = updateBotAITarget(st, botAIRef.current, difficultyRef.current, FIXED_DT);
                setStrikerTarget(st, "blue", botTarget.x, botTarget.z);

                const res = stepPhysics(st, FIXED_DT, {
                    detectGoals: true,
                    enableAntiStuck: true,
                    simulatePuck: true,
                    simulateRed: true,
                    simulateBlue: true,
                });

                if (res.collisions.length > 0) {
                    let strongest = res.collisions[0];
                    for (let i = 1; i < res.collisions.length; i++) {
                        if (res.collisions[i].intensity > strongest.intensity) {
                            strongest = res.collisions[i];
                        }
                    }
                    soundEngine.playCollision(strongest.kind, strongest.intensity, masterVolumeRef.current);
                    if (strongest.kind === "striker" && strongest.side === "red") {
                        pulseHapticsRef.current(Math.max(0.28, strongest.intensity), 45, false);
                    }
                }

                if (res.goalScoredBy) {
                    soundEngine.playGoal(masterVolumeRef.current);
                    pulseHapticsRef.current(0.85, 220, true);
                    onGoalScoredRef.current(res.goalScoredBy);
                    break;
                }
            }
        }

        if (puckMeshRef.current) {
            puckMeshRef.current.position.set(st.puck.x, PUCK_Y, st.puck.z);
        }
        if (redMeshRef.current) {
            redMeshRef.current.position.set(st.redStriker.x, STRIKER_Y, st.redStriker.z);
        }
        if (blueMeshRef.current) {
            blueMeshRef.current.position.set(st.blueStriker.x, STRIKER_Y, st.blueStriker.z);
        }
        if (vrAimRingRef.current) {
            vrAimRingRef.current.visible = showAimRing;
            if (showAimRing) {
                vrAimRingRef.current.position.set(aimRingX, TABLE_SURFACE_Y + 0.004, aimRingZ);
            }
        }
    });

    return (
        <group>
            <VRArenaEnvironment />
            <HockeyTable showLegs={isVR} />
            <Striker ref={redMeshRef} name={RED_STRIKER_NAME} position={RED_STRIKER_INITIAL_POSITION} color={"red"} />
            <Striker ref={blueMeshRef} name={BLUE_STRIKER_NAME} position={BLUE_STRIKER_INITIAL_POSITION} color={"blue"} />
            <Puck ref={puckMeshRef} position={PUCK_INITIAL_POSITION} />
            <mesh ref={vrAimRingRef} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.078, 0.092, 32]} />
                <meshBasicMaterial color="#a855f7" opacity={0.75} transparent />
            </mesh>
        </group>
    );
}

export default function PracticeView() {
    const settingContext = useContext(SettingContext);
    const viewport = useViewport();
    const navigate = useNavigate();

    const cameraControlsRef = useRef<CameraControlsImpl | null>(null);
    const timersRef = useRef<{
        countdown: ReturnType<typeof setInterval> | null;
        startBanner: ReturnType<typeof setTimeout> | null;
        goal: ReturnType<typeof setTimeout> | null;
    }>({ countdown: null, startBanner: null, goal: null });

    const [isControlsReady, setIsControlsReady] = useState(false);
    const [difficulty, setDifficulty] = useState<AIDifficulty>("medium");
    const [phase, setPhase] = useState<MatchPhase>("countdown");
    const [countDown, setCountDown] = useState(3);
    const [round, setRound] = useState(1);
    const [redScore, setRedScore] = useState(0);
    const [blueScore, setBlueScore] = useState(0);
    const [lastGoalBy, setLastGoalBy] = useState<"" | PlayerSide>("");
    const [winnerSide, setWinnerSide] = useState<"" | PlayerSide>("");
    const [serveSide, setServeSide] = useState<ServeSide>("center");
    const [serveToken, setServeToken] = useState(0);
    const [isPaused, setIsPaused] = useState(false);
    const [isVRMenuOpen, setIsVRMenuOpen] = useState(false);
    const [isInVR, setIsInVR] = useState(false);

    const [openAlert, setOpenAlert] = useState(false);
    const [alertMessage, setAlertMessage] = useState("");

    const store = settingContext?.store;
    const masterVolume = settingContext?.masterVolume ?? 100;
    const masterVolumeRef = useRef(masterVolume);
    const scoresRef = useRef({ red: 0, blue: 0 });
    const pendingGoalActionRef = useRef<
        { type: "finish"; winner: PlayerSide } | { type: "nextServe"; serveSide: ServeSide } | null
    >(null);
    const countDownValueRef = useRef(3);
    const phaseStateRef = useRef<MatchPhase>("countdown");
    const isPausedStateRef = useRef(false);
    const isInVRStateRef = useRef(false);

    const vrHand = settingContext?.vrHand ?? "right";
    const setVrHand = settingContext?.setVrHand;
    const vrHeightOffset = settingContext?.vrHeightOffset ?? 0;
    const setVrHeightOffset = settingContext?.setVrHeightOffset;

    useEffect(() => {
        masterVolumeRef.current = masterVolume;
        countDownValueRef.current = countDown;
        phaseStateRef.current = phase;
        isPausedStateRef.current = isPaused;
        isInVRStateRef.current = isInVR;
    }, [countDown, isInVR, isPaused, masterVolume, phase]);

    const clearAllTimers = useCallback(() => {
        if (timersRef.current.countdown) {
            clearInterval(timersRef.current.countdown);
            timersRef.current.countdown = null;
        }
        if (timersRef.current.startBanner) {
            clearTimeout(timersRef.current.startBanner);
            timersRef.current.startBanner = null;
        }
        if (timersRef.current.goal) {
            clearTimeout(timersRef.current.goal);
            timersRef.current.goal = null;
        }
    }, []);

    const startCountdownInterval = useCallback(
        (startFrom = 3) => {
            clearAllTimers();
            soundEngine.playCountdown(false, masterVolumeRef.current);

            let current = startFrom;
            timersRef.current.countdown = setInterval(() => {
                current--;
                if (current <= 0) {
                    if (timersRef.current.countdown) {
                        clearInterval(timersRef.current.countdown);
                        timersRef.current.countdown = null;
                    }
                    setCountDown(0);
                    setPhase("playing");
                    soundEngine.playCountdown(true, masterVolumeRef.current);
                    timersRef.current.startBanner = setTimeout(() => {
                        setCountDown(-1);
                    }, 650);
                } else {
                    setCountDown(current);
                    soundEngine.playCountdown(false, masterVolumeRef.current);
                }
            }, 1000);
        },
        [clearAllTimers]
    );

    const beginCountdown = useCallback(() => {
        setPhase("countdown");
        setCountDown(3);
        startCountdownInterval(3);
    }, [startCountdownInterval]);

    const startFreshMatch = useCallback(() => {
        clearAllTimers();
        pendingGoalActionRef.current = null;
        scoresRef.current = { red: 0, blue: 0 };
        setRedScore(0);
        setBlueScore(0);
        setRound(1);
        setLastGoalBy("");
        setWinnerSide("");
        setServeSide("center");
        setServeToken((t) => t + 1);
        setIsPaused(false);
        setIsVRMenuOpen(false);
        beginCountdown();
    }, [beginCountdown, clearAllTimers]);

    const handleTogglePause = useCallback(() => {
        if (phaseStateRef.current === "finished") return;

        if (!isPausedStateRef.current) {
            clearAllTimers();
            setIsPaused(true);
            return;
        }

        setIsPaused(false);
        const currentPhase = phaseStateRef.current;

        if (currentPhase === "countdown") {
            const remaining = countDownValueRef.current;
            if (remaining > 0) {
                startCountdownInterval(remaining);
            } else {
                setCountDown(-1);
                setPhase("playing");
            }
        } else if (currentPhase === "goal" && pendingGoalActionRef.current) {
            const pending = pendingGoalActionRef.current;
            pendingGoalActionRef.current = null;
            if (pending.type === "finish") {
                setWinnerSide(pending.winner);
                setPhase("finished");
                soundEngine.playMatchEnd(masterVolumeRef.current);
            } else {
                setLastGoalBy("");
                setRound((r) => r + 1);
                setServeSide(pending.serveSide);
                setServeToken((t) => t + 1);
                beginCountdown();
            }
        }
    }, [beginCountdown, clearAllTimers, startCountdownInterval]);

    useEffect(() => {
        startCountdownInterval(3);
        return () => clearAllTimers();
    }, [clearAllTimers, startCountdownInterval]);

    // Toggle Pause with Esc key on desktop
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key !== "Escape" || isInVRStateRef.current || phaseStateRef.current === "finished") return;
            handleTogglePause();
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [handleTogglePause]);

    // Unlock audio on first gesture
    useEffect(() => {
        const unlock = () => soundEngine.unlock();
        window.addEventListener("pointerdown", unlock, { passive: true });
        window.addEventListener("keydown", unlock, { passive: true });
        return () => {
            window.removeEventListener("pointerdown", unlock);
            window.removeEventListener("keydown", unlock);
        };
    }, []);

    // Sync WebXR session state
    useEffect(() => {
        if (!store) return;
        const syncMode = () => {
            const active = store.getState().mode === "immersive-vr";
            setIsInVR(active);
            if (!active) setIsVRMenuOpen(false);
        };
        syncMode();
        const unsub = store.subscribe(syncMode);
        const unsubEnd = store.onSessionEnd(syncMode);
        return () => {
            unsub();
            unsubEnd();
        };
    }, [store]);

    // Adaptive non-VR camera framing
    useEffect(() => {
        if (!isControlsReady || isInVR) return;
        const controls = cameraControlsRef.current;
        if (!controls) return;
        const pose = getGameCameraPose("player", "red", viewport);
        controls.setLookAt(
            pose.position[0],
            pose.position[1],
            pose.position[2],
            pose.target[0],
            pose.target[1],
            pose.target[2],
            true
        );
    }, [isControlsReady, isInVR, viewport]);

    const handleGoalScored = useCallback(
        (scoredBy: PlayerSide) => {
            clearAllTimers();
            setPhase("goal");
            setLastGoalBy(scoredBy);

            const nextRed = scoredBy === "red" ? scoresRef.current.red + 1 : scoresRef.current.red;
            const nextBlue = scoredBy === "blue" ? scoresRef.current.blue + 1 : scoresRef.current.blue;
            scoresRef.current = { red: nextRed, blue: nextBlue };
            setRedScore(nextRed);
            setBlueScore(nextBlue);

            if (nextRed >= PRACTICE_TARGET_SCORE || nextBlue >= PRACTICE_TARGET_SCORE) {
                pendingGoalActionRef.current = { type: "finish", winner: scoredBy };
                timersRef.current.goal = setTimeout(() => {
                    pendingGoalActionRef.current = null;
                    setWinnerSide(scoredBy);
                    setPhase("finished");
                    soundEngine.playMatchEnd(masterVolumeRef.current);
                }, 1500);
                return;
            }

            const nextServe: ServeSide = scoredBy === "red" ? "blue" : "red";
            pendingGoalActionRef.current = { type: "nextServe", serveSide: nextServe };
            timersRef.current.goal = setTimeout(() => {
                pendingGoalActionRef.current = null;
                setLastGoalBy("");
                setRound((r) => r + 1);
                setServeSide(nextServe);
                setServeToken((t) => t + 1);
                beginCountdown();
            }, 1500);
        },
        [beginCountdown, clearAllTimers]
    );

    const handleEnterVR = () => {
        if (!store) return;
        soundEngine.unlock();
        if (isPausedStateRef.current) {
            handleTogglePause();
        }
        if (store.getState().mode === "immersive-vr") {
            store.getState().session?.end().catch(() => {});
            return;
        }
        store
            .enterVR()
            .then((session) => {
                if (!session) {
                    setAlertMessage("WebXR VR not detected — open on Meta Quest 3 or enable Immersive Web Emulator");
                    setOpenAlert(true);
                }
            })
            .catch(() => {
                setAlertMessage("Unable to enter VR — check Meta Quest 3 browser or Immersive Web Emulator");
                setOpenAlert(true);
            });
    };

    const handleExitVR = () => {
        store?.getState().session?.end().catch(() => {});
    };

    const handleLeavePractice = () => {
        store?.getState().session?.end().catch(() => {});
        navigate("/", { replace: true });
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

    if (!settingContext || !store) return null;

    return (
        <Box className="relative w-full h-dvh overflow-hidden touch-none select-none bg-zinc-950">
            {/* Top HUD Bar (Non-VR) */}
            {!isInVR && (
                <Stack className="fixed top-0 inset-x-0 z-30 safe-hud-top pointer-events-none" spacing={1}>
                    <Stack className="w-full items-center justify-between gap-2" direction="row">
                        <Stack className="items-center pointer-events-auto" direction="row" spacing={1.25}>
                            <Tooltip title="Leave Practice" placement="bottom" arrow>
                                <IconButton
                                    size="small"
                                    aria-label="Leave practice"
                                    className="size-10! rounded-lg! bg-zinc-900/90! outline-2! outline-zinc-700! hover:bg-zinc-800!"
                                    onClick={handleLeavePractice}
                                >
                                    <ArrowBack className={`size-4.5! ${TEXT_COLOR}`} />
                                </IconButton>
                            </Tooltip>

                            <Tooltip title={isPaused ? "Resume (Esc)" : "Pause (Esc)"} placement="bottom" arrow>
                                <span>
                                    <IconButton
                                        size="small"
                                        aria-label={isPaused ? "Resume practice" : "Pause practice"}
                                        disabled={phase === "finished"}
                                        className={`size-10! rounded-lg! outline-2! ${isPaused ? "bg-amber-600/90! outline-amber-400! hover:bg-amber-500!" : "bg-zinc-900/90! outline-zinc-700! hover:bg-zinc-800!"}`}
                                        onClick={handleTogglePause}
                                    >
                                        {isPaused ? (
                                            <PlayArrow className={`size-5! ${TEXT_COLOR}`} />
                                        ) : (
                                            <Pause className={`size-5! ${TEXT_COLOR}`} />
                                        )}
                                    </IconButton>
                                </span>
                            </Tooltip>

                            {/* Compact Score Pill with optically centered colon */}
                            <Stack
                                className="h-10 items-center px-3 rounded-lg bg-zinc-900/90 outline-2 outline-zinc-700"
                                direction="row"
                                spacing={1.25}
                            >
                                <Typography className={`${FONT_FAMILY} text-red-400! text-xs! sm:text-sm! font-semibold! leading-none!`}>
                                    YOU
                                </Typography>
                                <Stack
                                    className="h-7 px-2.5 items-center justify-center rounded-md bg-zinc-800 outline-1 outline-zinc-600"
                                    direction="row"
                                    spacing={0.75}
                                >
                                    <Typography className={`${FONT_FAMILY} text-red-400! text-sm! sm:text-base! font-bold! leading-none!`}>
                                        {redScore}
                                    </Typography>
                                    <Typography className={`${FONT_FAMILY} text-zinc-400 text-sm! sm:text-base! font-bold! leading-none!`}>
                                        :
                                    </Typography>
                                    <Typography className={`${FONT_FAMILY} text-blue-400! text-sm! sm:text-base! font-bold! leading-none!`}>
                                        {blueScore}
                                    </Typography>
                                </Stack>
                                <Typography className={`${FONT_FAMILY} text-blue-400! text-xs! sm:text-sm! font-semibold! leading-none!`}>
                                    BOT
                                </Typography>
                            </Stack>
                        </Stack>

                        {/* Uniform-height controls: Difficulty Switcher (Tablet/Desktop) + Enter VR + Restart */}
                        <Stack className="items-center pointer-events-auto" direction="row" spacing={1.25}>
                            {!viewport.isMobile && (
                                <Stack
                                    className="h-10 p-1 items-center rounded-lg bg-zinc-900/90 outline-2 outline-zinc-700"
                                    direction="row"
                                    spacing={0.5}
                                >
                                    {(["easy", "medium", "hard"] as AIDifficulty[]).map((level) => (
                                        <Button
                                            key={level}
                                            size="small"
                                            className={`h-full! min-w-0! px-3! py-0! ${FONT_FAMILY} text-xs! uppercase rounded-md! leading-none! ${difficulty === level ? "bg-blue-600! text-white!" : "bg-transparent! text-zinc-400! hover:text-zinc-200!"}`}
                                            disableRipple
                                            onClick={() => setDifficulty(level)}
                                        >
                                            {level}
                                        </Button>
                                    ))}
                                </Stack>
                            )}

                            <Button
                                size="small"
                                variant="contained"
                                startIcon={<ViewInAr className="size-4.5!" />}
                                className={`h-10! px-3.5! rounded-lg! ${FONT_FAMILY} ${TEXT_COLOR} text-xs! normal-case! bg-purple-600! hover:bg-purple-500! outline-2! outline-purple-400!`}
                                sx={{ boxShadow: `-3px 3px 0 ${purple[900]}` }}
                                disableRipple
                                onClick={handleEnterVR}
                            >
                                Enter VR
                            </Button>

                            <Tooltip title="Restart Match" placement="bottom" arrow>
                                <IconButton
                                    size="small"
                                    aria-label="Restart practice"
                                    className="size-10! rounded-lg! bg-zinc-900/90! outline-2! outline-zinc-700! hover:bg-zinc-800!"
                                    onClick={startFreshMatch}
                                >
                                    <Replay className={`size-4.5! ${TEXT_COLOR}`} />
                                </IconButton>
                            </Tooltip>
                        </Stack>
                    </Stack>

                    {/* Mobile-only Difficulty Bar (rendered exclusively when viewport.isMobile) */}
                    {viewport.isMobile && (
                        <Stack
                            className="h-9 self-center p-1 items-center rounded-lg bg-zinc-900/90 outline-2 outline-zinc-700 pointer-events-auto"
                            direction="row"
                            spacing={0.5}
                        >
                            {(["easy", "medium", "hard"] as AIDifficulty[]).map((level) => (
                                <Button
                                    key={level}
                                    size="small"
                                    className={`h-full! min-w-0! px-3! py-0! ${FONT_FAMILY} text-[11px]! uppercase rounded-md! leading-none! ${difficulty === level ? "bg-blue-600! text-white!" : "bg-transparent! text-zinc-400!"}`}
                                    disableRipple
                                    onClick={() => setDifficulty(level)}
                                >
                                    {level}
                                </Button>
                            ))}
                        </Stack>
                    )}
                </Stack>
            )}

            {/* 2D Countdown Banner with high-contrast dark backing over white table */}
            {!isInVR && !isPaused && countDown >= 0 && phase !== "goal" && phase !== "finished" && (
                <Stack className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 items-center pointer-events-none" spacing={1.5}>
                    {countDown > 0 && (
                        <Box className="px-5 py-1.5 rounded-full bg-zinc-950/85 backdrop-blur-xs outline-2 outline-zinc-700 shadow-lg">
                            <Typography className={`${FONT_FAMILY} text-amber-300 text-base! sm:text-xl! font-semibold! tracking-widest uppercase leading-none!`}>
                                Round {round}
                            </Typography>
                        </Box>
                    )}
                    <Typography
                        className={`${FONT_FAMILY} ${countDown === 0 ? "text-green-400" : "text-amber-400"} text-5xl! sm:text-7xl! xl:text-9xl! font-bold! leading-none!`}
                        sx={{ textShadow: "0 4px 18px rgba(0, 0, 0, 0.85), 0 0 4px rgba(0, 0, 0, 0.9)" }}
                    >
                        {countDown === 0 ? "Start!" : countDown}
                    </Typography>
                </Stack>
            )}

            {/* 2D Goal Banner */}
            {!isInVR && !isPaused && phase === "goal" && lastGoalBy && (
                <Box className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 px-6 sm:px-10 py-3.5 sm:py-5 rounded-xl bg-zinc-950/85 outline-3 outline-zinc-700 pointer-events-none">
                    <Typography
                        className={`${FONT_FAMILY} ${lastGoalBy === "red" ? "text-red-500" : "text-blue-400"} text-2xl! sm:text-4xl! font-bold! uppercase whitespace-nowrap`}
                    >
                        {lastGoalBy === "red" ? "You Scored!" : "Bot Scored!"}
                    </Typography>
                </Box>
            )}

            {/* 2D Practice Pause Overlay */}
            {!isInVR && isPaused && phase !== "finished" && (
                <Box
                    className="fixed inset-0 z-40 flex items-center justify-center bg-zinc-950/65 backdrop-blur-xs pl-7 pr-6 py-6 pointer-events-auto"
                    onClick={handleTogglePause}
                >
                    <Stack
                        className="w-full max-w-xs p-6 sm:p-8 items-center text-center bg-zinc-900/95 outline-3 outline-zinc-700 rounded-xl"
                        spacing={2.5}
                        sx={{ boxShadow: `-8px 8px 0 ${grey[800]}` }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <Typography className={`${FONT_FAMILY} text-amber-400 text-2xl! font-bold! uppercase`}>
                            Paused
                        </Typography>
                        <Typography className={`${FONT_FAMILY} text-zinc-400 text-xs!`}>
                            Press Esc or Resume to continue
                        </Typography>
                        <Stack className="w-full" spacing={1.75}>
                            <Button
                                className={`min-h-11! ${FONT_FAMILY} ${TEXT_COLOR} bg-blue-600! outline-2! outline-blue-500!`}
                                variant="contained"
                                sx={{ boxShadow: `-4px 4px 0 ${blue[900]}` }}
                                fullWidth
                                disableRipple
                                onClick={handleTogglePause}
                            >
                                Resume
                            </Button>
                            <Button
                                className={`min-h-11! ${FONT_FAMILY} ${TEXT_COLOR} bg-green-600! outline-2! outline-green-500!`}
                                variant="contained"
                                sx={{ boxShadow: `-4px 4px 0 ${green[900]}` }}
                                fullWidth
                                disableRipple
                                onClick={startFreshMatch}
                            >
                                Restart
                            </Button>
                            <Button
                                className={`min-h-11! ${FONT_FAMILY} ${TEXT_COLOR} bg-zinc-800! outline-2! outline-zinc-600!`}
                                variant="contained"
                                sx={{ boxShadow: `-4px 4px 0 ${grey[800]}` }}
                                fullWidth
                                disableRipple
                                onClick={handleLeavePractice}
                            >
                                Main Menu
                            </Button>
                        </Stack>
                    </Stack>
                </Box>
            )}

            {/* 2D Practice Result Overlay */}
            {!isInVR && phase === "finished" && (
                <Box className="fixed inset-0 z-40 flex items-center justify-center bg-zinc-950/70 backdrop-blur-xs pl-7 pr-6 py-6 pointer-events-auto">
                    <Stack
                        className="w-full max-w-xs p-6 sm:p-8 items-center text-center bg-zinc-900/95 outline-3 outline-zinc-700 rounded-xl"
                        spacing={2.5}
                        sx={{ boxShadow: `-8px 8px 0 ${grey[800]}` }}
                    >
                        <Typography className={`${FONT_FAMILY} text-amber-400 text-lg! uppercase`}>
                            Practice Complete
                        </Typography>
                        <Typography
                            className={`${FONT_FAMILY} ${winnerSide === "red" ? "text-red-400" : "text-blue-400"} text-3xl! font-bold!`}
                        >
                            {winnerSide === "red" ? "You Win!" : "Bot Wins!"}
                        </Typography>
                        <Typography className={`${FONT_FAMILY} ${TEXT_COLOR} text-2xl! font-semibold!`}>
                            {redScore} : {blueScore}
                        </Typography>
                        <Stack className="w-full" spacing={1.5}>
                            <Button
                                className={`min-h-11! ${FONT_FAMILY} ${TEXT_COLOR} bg-green-600! outline-2! outline-green-500!`}
                                variant="contained"
                                sx={{ boxShadow: `-4px 4px 0 ${green[900]}` }}
                                fullWidth
                                disableRipple
                                onClick={startFreshMatch}
                            >
                                Play Again
                            </Button>
                            <Button
                                className={`min-h-11! ${FONT_FAMILY} ${TEXT_COLOR} bg-blue-600! outline-2! outline-blue-500!`}
                                variant="contained"
                                sx={{ boxShadow: `-4px 4px 0 ${blue[900]}` }}
                                fullWidth
                                disableRipple
                                onClick={handleLeavePractice}
                            >
                                Main Menu
                            </Button>
                        </Stack>
                    </Stack>
                </Box>
            )}

            {/* 3D Canvas + WebXR */}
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
                    <VRPlayerRig role="player" side="red" heightOffset={vrHeightOffset} />
                    <PracticeScene
                        difficulty={difficulty}
                        phase={phase}
                        isPaused={isPaused}
                        serveToken={serveToken}
                        serveSide={serveSide}
                        isMenuOpen={isVRMenuOpen}
                        onGoalScored={handleGoalScored}
                        onToggleVRMenu={() => setIsVRMenuOpen((prev) => !prev)}
                    />
                    <VRHud3D
                        role="player"
                        side="red"
                        redName="YOU"
                        blueName={`BOT (${difficulty.toUpperCase()})`}
                        redScore={redScore}
                        blueScore={blueScore}
                        targetScore={PRACTICE_TARGET_SCORE}
                        round={round}
                        phase={phase}
                        countDown={countDown}
                        lastGoalBy={lastGoalBy}
                        pingMs={0}
                        winnerSide={winnerSide}
                        isMenuOpen={isVRMenuOpen}
                        onToggleMenu={() => setIsVRMenuOpen((prev) => !prev)}
                        vrHand={vrHand}
                        onToggleHand={handleToggleVRHand}
                        vrHeightOffset={vrHeightOffset}
                        onAdjustHeight={handleAdjustVRHeight}
                        onResetHeight={handleResetVRHeight}
                        onExitVR={handleExitVR}
                        onLeaveMatch={handleLeavePractice}
                        isPractice
                        aiDifficulty={difficulty}
                        onChangeDifficulty={(nextDiff) => setDifficulty(nextDiff)}
                        onRestartPractice={startFreshMatch}
                    />
                </XR>
            </Canvas>

            <Snackbar open={openAlert} {...SNACKBAR_COMMON_PROPS} onClose={() => setOpenAlert(false)}>
                <Alert severity="warning" variant="filled" onClose={() => setOpenAlert(false)}>
                    {alertMessage}
                </Alert>
            </Snackbar>
        </Box>
    );
}
