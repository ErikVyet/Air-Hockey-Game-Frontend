import { useCallback, useRef } from "react";
import { useXR, useXRControllerButtonEvent, useXRInputSourceState } from "@react-three/xr";
import { Matrix4, Plane, Quaternion, Ray, Vector3 } from "three";
import { TABLE_SURFACE_Y } from "../physics/constants";
import {
    triggerVRHaptics,
    VR_DIRECT_GRAB_HEIGHT_THRESHOLD,
    type VRHandPreference,
} from "../utils/vr";

const VR_TABLE_PLANE = new Plane(new Vector3(0, 1, 0), -TABLE_SURFACE_Y);
const FORWARD_Z = new Vector3(0, 0, -1);

export interface VRStrikerSample {
    x: number;
    z: number;
    mode: "direct" | "raycast";
}

interface UseVRStrikerInputOptions {
    preferredHand: VRHandPreference;
    onSelectHand?: (hand: VRHandPreference) => void;
    onToggleMenu?: () => void;
}

/**
 * Provides Hybrid VR striker tracking (1:1 Direct physical proximity when lowered near the table
 * + Raycast laser onto the table plane from afar or on Immersive Web Emulator),
 * Meta Quest 3 Hand Tracking fallback, Trigger hand-switching, B/Y menu toggle, and Haptics.
 */
export function useVRStrikerInput({
    preferredHand,
    onSelectHand,
    onToggleMenu,
}: UseVRStrikerInputOptions) {
    const isVR = useXR((s) => s.mode === "immersive-vr");
    const originReferenceSpace = useXR((s) => s.originReferenceSpace);
    const origin = useXR((s) => s.origin);

    const rightController = useXRInputSourceState("controller", "right");
    const leftController = useXRInputSourceState("controller", "left");
    const rightHand = useXRInputSourceState("hand", "right");
    const leftHand = useXRInputSourceState("hand", "left");

    // Pre-allocated scratch math objects (zero GC allocations per frame)
    const matRef = useRef(new Matrix4());
    const posRef = useRef(new Vector3());
    const quatRef = useRef(new Quaternion());
    const dirRef = useRef(new Vector3());
    const rayRef = useRef(new Ray());
    const hitRef = useRef(new Vector3());
    const activeInputSourceRef = useRef<XRInputSource | undefined>(undefined);

    // Toggle in-VR 3D menu via B (right) or Y (left) controller button
    useXRControllerButtonEvent(rightController, "b-button", (state) => {
        if (state === "pressed") onToggleMenu?.();
    });
    useXRControllerButtonEvent(leftController, "y-button", (state) => {
        if (state === "pressed") onToggleMenu?.();
    });

    // Auto-switch active hand when pressing Trigger on either controller
    useXRControllerButtonEvent(rightController, "xr-standard-trigger", (state) => {
        if (state === "pressed" && preferredHand !== "right") {
            onSelectHand?.("right");
        }
    });
    useXRControllerButtonEvent(leftController, "xr-standard-trigger", (state) => {
        if (state === "pressed" && preferredHand !== "left") {
            onSelectHand?.("left");
        }
    });

    const getSpaceWorldMatrix = useCallback(
        (space: XRSpace | undefined, frame: XRFrame | undefined, outMat: Matrix4): boolean => {
            if (!frame || !originReferenceSpace || !space) return false;
            try {
                const pose = frame.getPose(space, originReferenceSpace);
                if (!pose) return false;
                outMat.fromArray(pose.transform.matrix);
                if (origin) {
                    origin.updateWorldMatrix(true, false);
                    outMat.premultiply(origin.matrixWorld);
                }
                return true;
            } catch {
                return false;
            }
        },
        [origin, originReferenceSpace]
    );

    const sampleVRTarget = useCallback(
        (frame: XRFrame | undefined): VRStrikerSample | null => {
            if (!isVR) {
                activeInputSourceRef.current = undefined;
                return null;
            }

            const primaryController = preferredHand === "right" ? rightController : leftController;
            const fallbackController = preferredHand === "right" ? leftController : rightController;
            const activeController = primaryController ?? fallbackController;

            // 1. Controller Hybrid Tracking (Direct 1:1 near table, Raycast from afar/Emulator)
            if (activeController) {
                activeInputSourceRef.current = activeController.inputSource;
                const mat = matRef.current;

                // Try physical grip/controller position first for direct 1:1 check
                const hasGripPose = getSpaceWorldMatrix(
                    activeController.inputSource.gripSpace ?? activeController.inputSource.targetRaySpace,
                    frame,
                    mat
                );

                if (hasGripPose) {
                    posRef.current.setFromMatrixPosition(mat);
                } else if (activeController.object) {
                    activeController.object.getWorldPosition(posRef.current);
                }

                if (hasGripPose || activeController.object) {
                    const gx = posRef.current.x;
                    const gy = posRef.current.y;
                    const gz = posRef.current.z;
                    if (
                        Math.abs(gy - TABLE_SURFACE_Y) <= VR_DIRECT_GRAB_HEIGHT_THRESHOLD &&
                        Math.abs(gx) <= 0.72 &&
                        Math.abs(gz) <= 1.28
                    ) {
                        return { x: gx, z: gz, mode: "direct" };
                    }
                }

                // Otherwise perform crisp targetRaySpace laser raycast onto table plane
                const hasRayPose = getSpaceWorldMatrix(activeController.inputSource.targetRaySpace, frame, mat);
                if (hasRayPose) {
                    posRef.current.setFromMatrixPosition(mat);
                    quatRef.current.setFromRotationMatrix(mat);
                } else if (activeController.object) {
                    activeController.object.getWorldPosition(posRef.current);
                    activeController.object.getWorldQuaternion(quatRef.current);
                } else {
                    return null;
                }

                dirRef.current.copy(FORWARD_Z).applyQuaternion(quatRef.current).normalize();
                rayRef.current.set(posRef.current, dirRef.current);

                const hit = rayRef.current.intersectPlane(VR_TABLE_PLANE, hitRef.current);
                if (hit && Math.abs(hit.x) < 3.2 && Math.abs(hit.z) < 3.6) {
                    return { x: hit.x, z: hit.z, mode: "raycast" };
                }
                return null;
            }

            // 2. Meta Quest 3 Hand Tracking Fallback (when controllers are set down)
            const primaryHand = preferredHand === "right" ? rightHand : leftHand;
            const fallbackHand = preferredHand === "right" ? leftHand : rightHand;
            const activeHand = primaryHand ?? fallbackHand;

            if (activeHand) {
                activeInputSourceRef.current = activeHand.inputSource;
                const mat = matRef.current;
                const handJoints = activeHand.inputSource.hand;
                const palmOrTipSpace =
                    handJoints?.get("middle-finger-metacarpal") ??
                    handJoints?.get("index-finger-tip") ??
                    handJoints?.get("wrist");

                if (getSpaceWorldMatrix(palmOrTipSpace, frame, mat)) {
                    posRef.current.setFromMatrixPosition(mat);
                    const hx = posRef.current.x;
                    const hy = posRef.current.y;
                    const hz = posRef.current.z;
                    if (
                        Math.abs(hy - TABLE_SURFACE_Y) <= VR_DIRECT_GRAB_HEIGHT_THRESHOLD + 0.05 &&
                        Math.abs(hx) <= 0.72 &&
                        Math.abs(hz) <= 1.28
                    ) {
                        return { x: hx, z: hz, mode: "direct" };
                    }
                }

                if (getSpaceWorldMatrix(activeHand.inputSource.targetRaySpace, frame, mat)) {
                    posRef.current.setFromMatrixPosition(mat);
                    quatRef.current.setFromRotationMatrix(mat);
                    dirRef.current.copy(FORWARD_Z).applyQuaternion(quatRef.current).normalize();
                    rayRef.current.set(posRef.current, dirRef.current);
                    const hit = rayRef.current.intersectPlane(VR_TABLE_PLANE, hitRef.current);
                    if (hit && Math.abs(hit.x) < 3.2 && Math.abs(hit.z) < 3.6) {
                        return { x: hit.x, z: hit.z, mode: "raycast" };
                    }
                }
            }

            return null;
        },
        [getSpaceWorldMatrix, isVR, leftController, leftHand, preferredHand, rightController, rightHand]
    );

    const pulseHaptics = useCallback(
        (intensity: number, durationMs: number, bothHands = false) => {
            if (!isVR) return;
            if (bothHands) {
                triggerVRHaptics(rightController?.inputSource, intensity, durationMs);
                triggerVRHaptics(leftController?.inputSource, intensity, durationMs);
            } else {
                triggerVRHaptics(activeInputSourceRef.current, intensity, durationMs);
            }
        },
        [isVR, leftController, rightController]
    );

    return {
        isVR,
        sampleVRTarget,
        pulseHaptics,
    };
}
