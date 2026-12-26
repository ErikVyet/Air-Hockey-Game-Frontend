import { createXRStore } from "@react-three/xr";
import type { PlayerSide } from "../physics/types";

// Configure WebXR store cleanly for both Immersive Web Emulator extension and Meta Quest 3.
// Disabling built-in `emulate` prevents IWER conflicts with the browser extension and trims bundle bloat.
export const xrStore = createXRStore({
    emulate: false,
    offerSession: false,
    frameRate: "high",
    controller: {
        rayPointer: true,
        grabPointer: false,
    },
    hand: {
        rayPointer: true,
        grabPointer: false,
    },
});

export const VR_FLOOR_WORLD_Y = -0.882; // Places table surface (y = -0.032) at realistic 0.85m waist height
export const VR_MIN_HEIGHT_OFFSET = -0.25;
export const VR_MAX_HEIGHT_OFFSET = 0.25;
export const VR_HEIGHT_STEP = 0.05;
export const VR_DIRECT_GRAB_HEIGHT_THRESHOLD = 0.24;

export type VRHandPreference = "right" | "left";

export interface VROriginPose {
    position: [number, number, number];
    rotation: [number, number, number];
}

export function getVROriginPose(
    role: "player" | "spectator",
    side: PlayerSide | "",
    heightOffset: number
): VROriginPose {
    const floorY = VR_FLOOR_WORLD_Y - heightOffset;

    if (role === "spectator") {
        return {
            position: [-1.45, floorY, 0],
            rotation: [0, -Math.PI / 2, 0],
        };
    }

    if (side === "blue") {
        return {
            position: [0, floorY, -1.32],
            rotation: [0, Math.PI, 0],
        };
    }

    return {
        position: [0, floorY, 1.32],
        rotation: [0, 0, 0],
    };
}

export function clampVRHeightOffset(value: number): number {
    return Math.max(VR_MIN_HEIGHT_OFFSET, Math.min(VR_MAX_HEIGHT_OFFSET, Math.round(value * 100) / 100));
}

type ExtendedGamepad = Gamepad & {
    hapticActuators?: ReadonlyArray<{
        pulse?: (value: number, duration: number) => Promise<boolean> | boolean;
    }>;
    vibrationActuator?: {
        playEffect?: (
            type: string,
            params: {
                startDelay?: number;
                duration: number;
                weakMagnitude?: number;
                strongMagnitude?: number;
            }
        ) => Promise<string> | void;
    };
};

/**
 * Triggers safe controller haptic pulse on Meta Quest 3 and other WebXR controllers.
 */
export function triggerVRHaptics(
    inputSource: XRInputSource | undefined,
    intensity: number,
    durationMs: number
): void {
    const gamepad = inputSource?.gamepad as ExtendedGamepad | undefined;
    if (!gamepad) return;

    const clampedIntensity = Math.max(0.05, Math.min(1, intensity));
    const clampedDuration = Math.max(12, Math.min(350, Math.round(durationMs)));

    try {
        const actuator = gamepad.hapticActuators?.[0];
        if (actuator && typeof actuator.pulse === "function") {
            const result = actuator.pulse(clampedIntensity, clampedDuration);
            if (result && typeof (result as Promise<boolean>).catch === "function") {
                (result as Promise<boolean>).catch(() => {});
            }
            return;
        }

        if (gamepad.vibrationActuator && typeof gamepad.vibrationActuator.playEffect === "function") {
            const result = gamepad.vibrationActuator.playEffect("dual-rumble", {
                startDelay: 0,
                duration: clampedDuration,
                weakMagnitude: clampedIntensity * 0.6,
                strongMagnitude: clampedIntensity,
            });
            if (result && typeof (result as Promise<string>).catch === "function") {
                (result as Promise<string>).catch(() => {});
            }
        }
    } catch {
        // Ignore unsupported haptic actuators (e.g. desktop emulators)
    }
}

export async function checkWebXRVRSupport(): Promise<boolean> {
    if (typeof navigator === "undefined") return false;
    const nav = navigator as Navigator & { xr?: XRSystem };
    if (!nav.xr || typeof nav.xr.isSessionSupported !== "function") return false;
    try {
        return await nav.xr.isSessionSupported("immersive-vr");
    } catch {
        return false;
    }
}
