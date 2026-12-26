import HockeyTable from "./HockeyTable";
import Striker from "./Striker";
import Puck from "./Puck";
import { useContext, useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { SessionContext } from "../../contexts/SessionContext";
import { Mesh, Plane, Vector2, Vector3 } from "three";
import {
    BLUE_STRIKER_INITIAL_POSITION,
    BLUE_STRIKER_NAME,
    PUCK_INITIAL_POSITION,
    RED_STRIKER_INITIAL_POSITION,
    RED_STRIKER_NAME,
} from "../../constants/scene";
import { SessionMessage } from "../../enums/SessionMessage";
import { SettingContext } from "../../contexts/SettingContext";
import type { IRestoreStatePayload } from "../../interfaces/IRestoreStatePayload";
import type { IGameState, MatchPhase } from "../../interfaces/IGameState";
import {
    PUCK_Y,
    STRIKER_Y,
    TABLE_SURFACE_Y,
} from "../../physics/constants";
import {
    clamp,
    clampStrikerPosition,
    createInitialPhysicsState,
    setStrikerTarget,
    stepPhysics,
} from "../../physics/engine";
import type {
    PhysicsSnapshotPayload,
    PhysicsState2D,
    PlayerSide,
} from "../../physics/types";
import { soundEngine } from "../../utils/sound";
import { useVRStrikerInput } from "../../hooks/useVRStrikerInput";
import VRArenaEnvironment from "../vr/VRArenaEnvironment";

const TABLE_PLANE = new Plane(new Vector3(0, 1, 0), -TABLE_SURFACE_Y);
const INTERP_DELAY_MS = 35;
const MAX_SNAPSHOT_BUFFER = 8;
const TOUCH_STRIKER_OFFSET_Z = 0.12;

type TimedSnapshot = {
    receivedAt: number;
    data: PhysicsSnapshotPayload;
};

type PhysicsEventPayload = {
    type: "collision" | "goal" | "nudge";
    kind?: "wall" | "striker" | "post";
    side?: PlayerSide;
    intensity?: number;
    scoredBy?: PlayerSide;
};

export function FixedGameScene() {
    return (
        <group>
            <HockeyTable />
            <Striker position={BLUE_STRIKER_INITIAL_POSITION} color={"blue"} />
            <Striker position={RED_STRIKER_INITIAL_POSITION} color={"red"} />
            <Puck position={PUCK_INITIAL_POSITION} />
        </group>
    );
}

type DynamicGameSceneProps = {
    onPingUpdate?: (rttMs: number) => void;
    isMenuOpen?: boolean;
    isChatOpen?: boolean;
    onToggleVRMenu?: () => void;
};

export function DynamicGameScene({
    onPingUpdate,
    isMenuOpen = false,
    isChatOpen = false,
    onToggleVRMenu,
}: DynamicGameSceneProps) {
    const settingContext = useContext(SettingContext);
    const sessionContext = useContext(SessionContext);
    const { gl } = useThree();

    const fps = settingContext?.fps ?? 60;
    const masterVolume = settingContext?.masterVolume ?? 100;
    const touchOffset = settingContext?.touchOffset ?? true;
    const vrHand = settingContext?.vrHand ?? "right";
    const setVrHand = settingContext?.setVrHand;
    const activeSession = sessionContext?.activeSession ?? null;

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

    // Authoritative / predicted simulation state (zero React state inside 60fps loop)
    const localPhysicsRef = useRef<PhysicsState2D>(createInitialPhysicsState("center"));
    const scratchPhysicsRef = useRef<PhysicsState2D>(createInitialPhysicsState("center"));
    const snapshotBufferRef = useRef<TimedSnapshot[]>([]);
    const latestSnapshotRef = useRef<TimedSnapshot | null>(null);

    const controlledSideRef = useRef<PlayerSide | null>(null);
    const phaseRef = useRef<MatchPhase>("countdown");
    const rttMsRef = useRef<number>(40);
    const inputSeqRef = useRef<number>(0);
    const lastInputSentAtRef = useRef<number>(0);
    const lastSentPosRef = useRef<{ x: number; z: number }>({ x: Number.NaN, z: Number.NaN });
    const recentLocalHitUntilRef = useRef<number>(0);
    const lastLocalHitSoundAtRef = useRef<number>(0);
    const needsHardSnapRef = useRef<boolean>(true);
    const lastPointerTypeRef = useRef<string>("mouse");
    const pointerNdcRef = useRef<Vector2>(new Vector2());
    const hasValidPointerRef = useRef<boolean>(false);
    const isTouchingRef = useRef<boolean>(false);
    const activeTouchIdRef = useRef<number | null>(null);
    const masterVolumeRef = useRef<number>(masterVolume);
    const fpsRef = useRef<number>(fps);
    const touchOffsetRef = useRef<boolean>(touchOffset);
    const isOverlayBlockingInputRef = useRef<boolean>(isMenuOpen || isChatOpen);
    const onPingUpdateRef = useRef(onPingUpdate);
    const pulseHapticsRef = useRef(pulseHaptics);

    useEffect(() => {
        masterVolumeRef.current = masterVolume;
        fpsRef.current = fps;
        touchOffsetRef.current = touchOffset;
        isOverlayBlockingInputRef.current = isMenuOpen || isChatOpen;
        onPingUpdateRef.current = onPingUpdate;
        pulseHapticsRef.current = pulseHaptics;
    }, [fps, isChatOpen, isMenuOpen, masterVolume, onPingUpdate, pulseHaptics, touchOffset]);

    // Track real pointer/touch events on the canvas so strikers never fly to default (0, 0) center
    useEffect(() => {
        const domElement = gl.domElement;

        const updateNdcFromEvent = (event: PointerEvent) => {
            const rect = domElement.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return;
            const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
            const ny = -((event.clientY - rect.top) / rect.height) * 2 + 1;
            pointerNdcRef.current.set(nx, ny);
        };

        const handlePointerDown = (event: PointerEvent) => {
            if (event.pointerType) {
                lastPointerTypeRef.current = event.pointerType;
            }
            if (event.pointerType === "touch") {
                if (activeTouchIdRef.current !== null) return;
                activeTouchIdRef.current = event.pointerId;
                isTouchingRef.current = true;
                try {
                    domElement.setPointerCapture(event.pointerId);
                } catch {
                    // Ignore if capture is unsupported
                }
            }
            updateNdcFromEvent(event);
            hasValidPointerRef.current = true;
        };

        const handlePointerMove = (event: PointerEvent) => {
            if (event.pointerType) {
                lastPointerTypeRef.current = event.pointerType;
            }
            if (event.pointerType === "touch") {
                if (!isTouchingRef.current || activeTouchIdRef.current !== event.pointerId) return;
            } else if (phaseRef.current !== "playing") {
                return;
            }
            updateNdcFromEvent(event);
            hasValidPointerRef.current = true;
        };

        const handlePointerUpOrCancel = (event: PointerEvent) => {
            if (event.pointerType === "touch" && activeTouchIdRef.current === event.pointerId) {
                isTouchingRef.current = false;
                activeTouchIdRef.current = null;
                try {
                    if (domElement.hasPointerCapture(event.pointerId)) {
                        domElement.releasePointerCapture(event.pointerId);
                    }
                } catch {
                    // Ignore release failures
                }
            }
        };

        domElement.addEventListener("pointerdown", handlePointerDown);
        domElement.addEventListener("pointermove", handlePointerMove);
        window.addEventListener("pointerup", handlePointerUpOrCancel);
        window.addEventListener("pointercancel", handlePointerUpOrCancel);

        return () => {
            domElement.removeEventListener("pointerdown", handlePointerDown);
            domElement.removeEventListener("pointermove", handlePointerMove);
            window.removeEventListener("pointerup", handlePointerUpOrCancel);
            window.removeEventListener("pointercancel", handlePointerUpOrCancel);
        };
    }, [gl]);

    const applySnapshotHard = (snap: PhysicsSnapshotPayload) => {
        const st = localPhysicsRef.current;
        st.puck.x = snap.puck[0];
        st.puck.z = snap.puck[1];
        st.puck.vx = snap.puck[2];
        st.puck.vz = snap.puck[3];

        st.redStriker.x = snap.red[0];
        st.redStriker.z = snap.red[1];
        st.redStriker.vx = snap.red[2];
        st.redStriker.vz = snap.red[3];
        st.redTarget.x = snap.red[0];
        st.redTarget.z = snap.red[1];

        st.blueStriker.x = snap.blue[0];
        st.blueStriker.z = snap.blue[1];
        st.blueStriker.vx = snap.blue[2];
        st.blueStriker.vz = snap.blue[3];
        st.blueTarget.x = snap.blue[0];
        st.blueTarget.z = snap.blue[1];

        needsHardSnapRef.current = false;
    };

    useEffect(() => {
        if (!activeSession) return;

        // Reset local networking & pointer tracking cleanly on fresh/reconnected session
        inputSeqRef.current = 0;
        lastInputSentAtRef.current = 0;
        lastSentPosRef.current.x = Number.NaN;
        lastSentPosRef.current.z = Number.NaN;
        recentLocalHitUntilRef.current = 0;
        needsHardSnapRef.current = true;
        hasValidPointerRef.current = false;
        isTouchingRef.current = false;
        activeTouchIdRef.current = null;
        snapshotBufferRef.current = [];
        latestSnapshotRef.current = null;

        const syncMetadataFromState = (state: IGameState) => {
            phaseRef.current = (state.phase as MatchPhase) ?? "countdown";
            const me = state.players?.get(activeSession.sessionId);
            if (me?.role === "player" && (me.side === "red" || me.side === "blue")) {
                controlledSideRef.current = me.side;
            } else {
                controlledSideRef.current = null;
            }
        };

        if (activeSession.state) {
            syncMetadataFromState(activeSession.state);
        }

        const handleStateChange = (state: IGameState) => {
            const prevPhase = phaseRef.current;
            syncMetadataFromState(state);
            if (prevPhase !== state.phase && (state.phase === "countdown" || state.phase === "goal" || state.phase === "paused_disconnect")) {
                needsHardSnapRef.current = true;
                hasValidPointerRef.current = false;
                isTouchingRef.current = false;
                activeTouchIdRef.current = null;
            }
        };

        const handlePhysicsSnapshot = (snap: PhysicsSnapshotPayload) => {
            const now = performance.now();
            const entry: TimedSnapshot = { receivedAt: now, data: snap };
            latestSnapshotRef.current = entry;

            const buf = snapshotBufferRef.current;
            buf.push(entry);
            if (buf.length > MAX_SNAPSHOT_BUFFER) {
                buf.shift();
            }

            const mySide = controlledSideRef.current;
            const phase = phaseRef.current;

            if (needsHardSnapRef.current || phase !== "playing" || !mySide) {
                if (needsHardSnapRef.current || phase !== "playing") {
                    applySnapshotHard(snap);
                }
                return;
            }

            const local = localPhysicsRef.current;

            // 1. Own striker soft reconciliation
            const srvMy = mySide === "red" ? snap.red : snap.blue;
            const myBody = mySide === "red" ? local.redStriker : local.blueStriker;
            const strikerErr = Math.hypot(srvMy[0] - myBody.x, srvMy[1] - myBody.z);
            if (strikerErr > 0.25) {
                myBody.x = srvMy[0];
                myBody.z = srvMy[1];
                myBody.vx = srvMy[2];
                myBody.vz = srvMy[3];
            } else if (strikerErr > 0.025) {
                const acked = mySide === "red" ? snap.ackRed : snap.ackBlue;
                const factor = acked >= inputSeqRef.current ? 0.28 : 0.1;
                myBody.x += (srvMy[0] - myBody.x) * factor;
                myBody.z += (srvMy[1] - myBody.z) * factor;
            }

            // 2. RTT-compensated authoritative puck prediction
            const oneWaySec = clamp((rttMsRef.current * 0.5) / 1000, 0, 0.075);
            const scratch = scratchPhysicsRef.current;
            scratch.puck.x = snap.puck[0];
            scratch.puck.z = snap.puck[1];
            scratch.puck.vx = snap.puck[2];
            scratch.puck.vz = snap.puck[3];
            scratch.redStriker.x = snap.red[0];
            scratch.redStriker.z = snap.red[1];
            scratch.redStriker.vx = snap.red[2];
            scratch.redStriker.vz = snap.red[3];
            scratch.blueStriker.x = snap.blue[0];
            scratch.blueStriker.z = snap.blue[1];
            scratch.blueStriker.vx = snap.blue[2];
            scratch.blueStriker.vz = snap.blue[3];

            if (oneWaySec > 0.002) {
                stepPhysics(scratch, oneWaySec, {
                    detectGoals: false,
                    enableAntiStuck: false,
                    simulatePuck: true,
                    simulateRed: false,
                    simulateBlue: false,
                });
            }

            const targetX = scratch.puck.x;
            const targetZ = scratch.puck.z;
            const targetVx = scratch.puck.vx;
            const targetVz = scratch.puck.vz;

            const posErr = Math.hypot(targetX - local.puck.x, targetZ - local.puck.z);
            const inLocalHitWindow = now < recentLocalHitUntilRef.current;

            if (posErr > 0.3 && !inLocalHitWindow) {
                local.puck.x = targetX;
                local.puck.z = targetZ;
                local.puck.vx = targetVx;
                local.puck.vz = targetVz;
            } else {
                const posBlend = inLocalHitWindow ? 0.12 : posErr > 0.12 ? 0.5 : 0.32;
                const velBlend = inLocalHitWindow ? 0.16 : 0.65;
                local.puck.x += (targetX - local.puck.x) * posBlend;
                local.puck.z += (targetZ - local.puck.z) * posBlend;
                local.puck.vx += (targetVx - local.puck.vx) * velBlend;
                local.puck.vz += (targetVz - local.puck.vz) * velBlend;
            }
        };

        const handlePhysicsEvent = (evt: PhysicsEventPayload) => {
            if (!evt) return;
            const vol = masterVolumeRef.current;

            if (evt.type === "goal") {
                if (vol > 0) soundEngine.playGoal(vol);
                pulseHapticsRef.current(0.85, 220, true);
                return;
            }

            if (evt.type === "collision" && evt.kind) {
                if (
                    evt.kind === "striker" &&
                    evt.side === controlledSideRef.current &&
                    performance.now() - lastLocalHitSoundAtRef.current < 160
                ) {
                    return;
                }
                if (vol > 0) {
                    soundEngine.playCollision(evt.kind, evt.intensity ?? 0.5, vol);
                }
            }
        };

        const handleRestoreState = (payload: IRestoreStatePayload) => {
            if (payload?.snapshot) {
                applySnapshotHard(payload.snapshot);
            }
        };

        const handlePong = (payload: { clientTime?: number }) => {
            if (typeof payload?.clientTime !== "number") return;
            const sampleRtt = Math.max(0, Math.min(1000, performance.now() - payload.clientTime));
            rttMsRef.current = rttMsRef.current * 0.7 + sampleRtt * 0.3;
            onPingUpdateRef.current?.(Math.round(rttMsRef.current));
        };

        activeSession.onStateChange(handleStateChange);
        const offSnapshot = activeSession.onMessage(SessionMessage.PHYSICS_SNAPSHOT, handlePhysicsSnapshot);
        const offEvent = activeSession.onMessage(SessionMessage.PHYSICS_EVENT, handlePhysicsEvent);
        const offRestore = activeSession.onMessage(SessionMessage.RESTORE_STATE, handleRestoreState);
        const offPong = activeSession.onMessage(SessionMessage.PONG, handlePong);

        const sendPing = () => {
            try {
                activeSession.send(SessionMessage.PING, performance.now());
            } catch {
                // Ignore if socket is closing
            }
        };
        sendPing();
        const pingInterval = setInterval(sendPing, 1500);

        const handleVisibilityChange = () => {
            if (!document.hidden) {
                needsHardSnapRef.current = true;
            }
        };
        document.addEventListener("visibilitychange", handleVisibilityChange);

        return () => {
            clearInterval(pingInterval);
            document.removeEventListener("visibilitychange", handleVisibilityChange);
            activeSession.onStateChange.remove(handleStateChange);
            offSnapshot();
            offEvent();
            offRestore();
            offPong();
        };
    }, [activeSession]);

    useFrame(({ raycaster, camera }, delta, frame) => {
        const dt = Math.min(delta, 0.05);
        const mySide = controlledSideRef.current;
        const phase = phaseRef.current;
        const local = localPhysicsRef.current;
        const now = performance.now();

        let showAimRing = false;
        let aimRingX = 0;
        let aimRingZ = 0;

        if (mySide && activeSession) {
            let nextTargetX: number | null = null;
            let nextTargetZ: number | null = null;

            if (isVR) {
                if (phase === "playing" && !isOverlayBlockingInputRef.current) {
                    const vrSample = sampleVRTarget(frame);
                    if (vrSample) {
                        nextTargetX = vrSample.x;
                        nextTargetZ = vrSample.z;
                        if (vrSample.mode === "raycast") {
                            showAimRing = true;
                        }
                    }
                }
            } else {
                const canTrackPointer =
                    phase === "playing" &&
                    !isOverlayBlockingInputRef.current &&
                    !document.hidden &&
                    hasValidPointerRef.current &&
                    (lastPointerTypeRef.current !== "touch" || isTouchingRef.current);

                if (canTrackPointer) {
                    raycaster.setFromCamera(pointerNdcRef.current, camera);
                    const hit = raycaster.ray.intersectPlane(TABLE_PLANE, planeHitRef.current);
                    if (hit) {
                        nextTargetX = hit.x;
                        nextTargetZ = hit.z;
                        if (lastPointerTypeRef.current === "touch" && touchOffsetRef.current) {
                            nextTargetZ += mySide === "red" ? -TOUCH_STRIKER_OFFSET_Z : TOUCH_STRIKER_OFFSET_Z;
                        }
                    }
                }
            }

            if (nextTargetX !== null && nextTargetZ !== null) {
                const clamped = setStrikerTarget(local, mySide, nextTargetX, nextTargetZ);
                aimRingX = clamped.x;
                aimRingZ = clamped.z;

                const sendIntervalMs = 1000 / clamp(fpsRef.current, 30, 120);
                const movedEnough =
                    !Number.isFinite(lastSentPosRef.current.x) ||
                    Math.hypot(clamped.x - lastSentPosRef.current.x, clamped.z - lastSentPosRef.current.z) > 0.0008;

                if (
                    now - lastInputSentAtRef.current >= sendIntervalMs &&
                    (movedEnough || now - lastInputSentAtRef.current >= 50)
                ) {
                    lastInputSentAtRef.current = now;
                    lastSentPosRef.current.x = clamped.x;
                    lastSentPosRef.current.z = clamped.z;
                    inputSeqRef.current++;
                    try {
                        activeSession.send(SessionMessage.STRIKER_INPUT, {
                            seq: inputSeqRef.current,
                            x: clamped.x,
                            z: clamped.z,
                        });
                    } catch {
                        // Ignore send errors on closing socket
                    }
                }
            }

            // 2. Smoothly extrapolate/interpolate opponent striker
            const latest = latestSnapshotRef.current;
            const oppSide: PlayerSide = mySide === "red" ? "blue" : "red";
            const oppBody = oppSide === "red" ? local.redStriker : local.blueStriker;
            if (latest) {
                const srvOpp = oppSide === "red" ? latest.data.red : latest.data.blue;
                const ageSec = phase === "playing" ? clamp((now - latest.receivedAt) / 1000, 0, 0.05) : 0;
                const predictedOpp = clampStrikerPosition(
                    oppSide,
                    srvOpp[0] + srvOpp[2] * ageSec,
                    srvOpp[1] + srvOpp[3] * ageSec
                );
                const damp = 1 - Math.exp(-32 * dt);
                oppBody.x += (predictedOpp.x - oppBody.x) * damp;
                oppBody.z += (predictedOpp.z - oppBody.z) * damp;
                oppBody.vx = srvOpp[2];
                oppBody.vz = srvOpp[3];
            }

            // 3. Advance local client-side physics prediction
            if (phase === "playing") {
                const stepResult = stepPhysics(local, dt, {
                    detectGoals: false,
                    enableAntiStuck: false,
                    simulatePuck: true,
                    simulateRed: mySide === "red",
                    simulateBlue: mySide === "blue",
                });

                for (let i = 0; i < stepResult.collisions.length; i++) {
                    const col = stepResult.collisions[i];
                    if (col.kind === "striker" && col.side === mySide) {
                        const hitHoldMs = clamp(rttMsRef.current + 30, 55, 160);
                        recentLocalHitUntilRef.current = now + hitHoldMs;
                        lastLocalHitSoundAtRef.current = now;
                        soundEngine.playCollision("striker", col.intensity, masterVolumeRef.current);
                        pulseHapticsRef.current(Math.max(0.28, col.intensity), 45, false);
                        break;
                    }
                }
            }
        } else {
            // Spectator mode: buffered snapshot interpolation
            const buf = snapshotBufferRef.current;
            if (buf.length >= 2 && phase === "playing") {
                const renderTime = now - INTERP_DELAY_MS;
                let a = buf[0];
                let b = buf[buf.length - 1];

                for (let i = 0; i < buf.length - 1; i++) {
                    if (buf[i].receivedAt <= renderTime && buf[i + 1].receivedAt >= renderTime) {
                        a = buf[i];
                        b = buf[i + 1];
                        break;
                    }
                }

                const span = b.receivedAt - a.receivedAt;
                if (renderTime >= b.receivedAt) {
                    const extraSec = clamp((renderTime - b.receivedAt) / 1000, 0, 0.04);
                    local.puck.x = b.data.puck[0] + b.data.puck[2] * extraSec;
                    local.puck.z = b.data.puck[1] + b.data.puck[3] * extraSec;
                    local.redStriker.x = b.data.red[0] + b.data.red[2] * extraSec;
                    local.redStriker.z = b.data.red[1] + b.data.red[3] * extraSec;
                    local.blueStriker.x = b.data.blue[0] + b.data.blue[2] * extraSec;
                    local.blueStriker.z = b.data.blue[1] + b.data.blue[3] * extraSec;
                } else if (span > 0.001) {
                    const t = clamp((renderTime - a.receivedAt) / span, 0, 1);
                    local.puck.x = a.data.puck[0] + (b.data.puck[0] - a.data.puck[0]) * t;
                    local.puck.z = a.data.puck[1] + (b.data.puck[1] - a.data.puck[1]) * t;
                    local.redStriker.x = a.data.red[0] + (b.data.red[0] - a.data.red[0]) * t;
                    local.redStriker.z = a.data.red[1] + (b.data.red[1] - a.data.red[1]) * t;
                    local.blueStriker.x = a.data.blue[0] + (b.data.blue[0] - a.data.blue[0]) * t;
                    local.blueStriker.z = a.data.blue[1] + (b.data.blue[1] - a.data.blue[1]) * t;
                }
            } else if (latestSnapshotRef.current) {
                applySnapshotHard(latestSnapshotRef.current.data);
            }
        }

        if (puckMeshRef.current) {
            puckMeshRef.current.position.set(local.puck.x, PUCK_Y, local.puck.z);
        }
        if (redMeshRef.current) {
            redMeshRef.current.position.set(local.redStriker.x, STRIKER_Y, local.redStriker.z);
        }
        if (blueMeshRef.current) {
            blueMeshRef.current.position.set(local.blueStriker.x, STRIKER_Y, local.blueStriker.z);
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
            {/* Subtle VR Raycast Target Indicator on Table */}
            <mesh ref={vrAimRingRef} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.078, 0.092, 32]} />
                <meshBasicMaterial color="#a855f7" opacity={0.75} transparent />
            </mesh>
        </group>
    );
}
