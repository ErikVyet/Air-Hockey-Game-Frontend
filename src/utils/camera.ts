import {
    BLUE_STRIKER_CAMERA_POSITION,
    DEFAULT_CAMERA_POSITION,
    HOSTING_CAMERA_POSITION,
    JOINING_CAMERA_POSITION,
    RED_STRIKER_CAMERA_POSITION,
    SPECTATOR_CAMERA_POSITION,
} from "../constants/scene";
import { MenuAction } from "../enums/MenuAction";
import { SessionViewport } from "../enums/SessionViewport";
import type { ViewportInfo } from "../hooks/useViewport";

export interface CameraPose {
    position: [number, number, number];
    target: [number, number, number];
}

const CAMERA_FOV_RAD = (50 * Math.PI) / 180;
const TAN_HALF_V = Math.tan(CAMERA_FOV_RAD / 2); // ~0.4663
const TABLE_FIT_HALF_W = 0.68; // Table width + walls + comfortable side breathing room
const TABLE_FIT_HALF_L = 1.20; // Table length + goals + top HUD breathing room

/**
 * Computes an aspect-adaptive 3D camera pose so the entire 1:2 Air Hockey table
 * and both goals remain cleanly visible across portrait phones, tablets, and desktops.
 */
export function getGameCameraPose(
    role: "player" | "spectator",
    side: "red" | "blue" | "",
    viewport: ViewportInfo
): CameraPose {
    const aspect = Math.max(0.35, viewport.aspect);
    const tanHalfH = TAN_HALF_V * aspect;

    if (role === "spectator") {
        if (viewport.isDesktop) {
            return {
                position: [...SPECTATOR_CAMERA_POSITION],
                target: [0, 0, 0],
            };
        }
        const neededY = Math.max(TABLE_FIT_HALF_L / TAN_HALF_V, TABLE_FIT_HALF_W / tanHalfH) * 1.12;
        return {
            position: [0, Math.max(2.6, neededY), 0.01],
            target: [0, 0, 0],
        };
    }

    const isRed = side !== "blue";

    // Preserve exact original desktop perspective
    if (viewport.isDesktop) {
        if (isRed) {
            return {
                position: [...RED_STRIKER_CAMERA_POSITION],
                target: [RED_STRIKER_CAMERA_POSITION[0], 0, 0],
            };
        }
        return {
            position: [-BLUE_STRIKER_CAMERA_POSITION[0], BLUE_STRIKER_CAMERA_POSITION[1], BLUE_STRIKER_CAMERA_POSITION[2]],
            target: [-BLUE_STRIKER_CAMERA_POSITION[0], 0, 0],
        };
    }

    // Mobile & Tablet: center table on X=0 and scale camera distance by viewport aspect ratio
    const zSign = isRed ? 1 : -1;
    const isPortrait = aspect < 1;

    // Steeper overhead angle on portrait phones minimizes perspective distortion during touch drag
    const dirY = isPortrait ? 0.90 : 0.79;
    const dirZ = isPortrait ? 0.435 : 0.613;

    // Horizontal fit at the player's near end (z ≈ 1.05) + vertical fit across full table length
    const requiredNearDepth = (TABLE_FIT_HALF_W / tanHalfH) * 1.04;
    const distForWidth = requiredNearDepth + 1.05 * dirZ;
    const distForHeight = ((TABLE_FIT_HALF_L * dirY) / TAN_HALF_V) * (viewport.isPhoneLandscape ? 1.18 : 1.10);

    const distance = Math.max(2.35, distForWidth, distForHeight);
    // Slight look-target offset toward opponent half leaves comfortable bottom margin for the hand
    const targetZ = isPortrait ? -0.06 * zSign : 0;

    return {
        position: [0, distance * dirY, distance * dirZ * zSign],
        target: [0, 0, targetZ],
    };
}

export function getMenuCameraPose(
    menuAction: MenuAction,
    sessionViewport: SessionViewport,
    viewport: ViewportInfo
): CameraPose {
    if (sessionViewport !== SessionViewport.NONE) {
        if (sessionViewport === SessionViewport.SPECTATOR) {
            return getGameCameraPose("spectator", "", viewport);
        }
        return getGameCameraPose(
            "player",
            sessionViewport === SessionViewport.PLAYER_1 ? "red" : "blue",
            viewport
        );
    }

    if (viewport.isDesktop) {
        switch (menuAction) {
            case MenuAction.HOSTING:
                return { position: [...HOSTING_CAMERA_POSITION], target: [0, 0, 0] };
            case MenuAction.JOINING:
                return { position: [...JOINING_CAMERA_POSITION], target: [0, 0, 0] };
            case MenuAction.ORIGINAL:
            default:
                return { position: [...DEFAULT_CAMERA_POSITION], target: [0, 0, 0] };
        }
    }

    // Pull menu background camera out slightly on narrow portrait screens so the 3D table frames cleanly
    const aspect = Math.max(0.35, viewport.aspect);
    const zoomFactor = aspect < 0.75 ? Math.min(1.55, 0.9 / aspect) : 1.08;

    switch (menuAction) {
        case MenuAction.HOSTING:
            return {
                position: [0, HOSTING_CAMERA_POSITION[1] * zoomFactor, 0.01],
                target: [0, 0, 0],
            };
        case MenuAction.JOINING:
            return {
                position: [
                    JOINING_CAMERA_POSITION[0] * zoomFactor,
                    JOINING_CAMERA_POSITION[1] * zoomFactor,
                    JOINING_CAMERA_POSITION[2],
                ],
                target: [0, 0, 0],
            };
        case MenuAction.ORIGINAL:
        default:
            return {
                position: [
                    DEFAULT_CAMERA_POSITION[0] * zoomFactor,
                    DEFAULT_CAMERA_POSITION[1] * zoomFactor,
                    DEFAULT_CAMERA_POSITION[2] * zoomFactor,
                ],
                target: [0, 0, 0],
            };
    }
}
