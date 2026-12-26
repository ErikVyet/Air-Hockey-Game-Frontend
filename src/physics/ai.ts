import {
    BLUE_STRIKER_START,
    PLAYFIELD_HALF_WIDTH,
    PUCK_RADIUS,
    STRIKER_RADIUS,
} from "./constants";
import { clamp, clampStrikerPosition } from "./engine";
import type { PhysicsState2D, Vec2 } from "./types";

export type AIDifficulty = "easy" | "medium" | "hard";

export interface BotAIState {
    reactionTimer: number;
    targetX: number;
    targetZ: number;
    aimNoiseX: number;
}

interface AIDifficultyConfig {
    reactionInterval: number;
    maxStepSpeed: number;
    aimJitter: number;
    defenseZ: number;
    attackLineZ: number;
    predictWallBounce: boolean;
}

const AI_CONFIGS: Record<AIDifficulty, AIDifficultyConfig> = {
    easy: {
        reactionInterval: 0.13,
        maxStepSpeed: 1.85,
        aimJitter: 0.085,
        defenseZ: -0.74,
        attackLineZ: -0.22,
        predictWallBounce: false,
    },
    medium: {
        reactionInterval: 0.065,
        maxStepSpeed: 2.95,
        aimJitter: 0.038,
        defenseZ: -0.70,
        attackLineZ: -0.08,
        predictWallBounce: true,
    },
    hard: {
        reactionInterval: 0.028,
        maxStepSpeed: 4.05,
        aimJitter: 0.014,
        defenseZ: -0.66,
        attackLineZ: -0.02,
        predictWallBounce: true,
    },
};

export function createInitialBotAIState(): BotAIState {
    return {
        reactionTimer: 0,
        targetX: BLUE_STRIKER_START.x,
        targetZ: BLUE_STRIKER_START.z,
        aimNoiseX: 0,
    };
}

/**
 * Predicts puck X coordinate at a target Z plane (with optional 1-wall side bounce).
 */
function predictPuckXAtZ(puckX: number, puckZ: number, puckVx: number, puckVz: number, targetZ: number, withBounce: boolean): number {
    if (puckVz >= -0.08) return puckX;
    const t = clamp((targetZ - puckZ) / puckVz, 0, 1.2);
    let predictedX = puckX + puckVx * t;

    const boundX = PLAYFIELD_HALF_WIDTH - PUCK_RADIUS;
    if (withBounce) {
        if (predictedX > boundX) {
            predictedX = boundX - (predictedX - boundX);
        } else if (predictedX < -boundX) {
            predictedX = -boundX - (predictedX + boundX);
        }
    }

    return clamp(predictedX, -boundX, boundX);
}

/**
 * Computes the next Blue-side AI striker target smoothly using the shared 2D playfield bounds.
 */
export function updateBotAITarget(
    physics: PhysicsState2D,
    ai: BotAIState,
    difficulty: AIDifficulty,
    dt: number
): Vec2 {
    const cfg = AI_CONFIGS[difficulty];
    const { puck, blueStriker } = physics;

    ai.reactionTimer += dt;
    if (ai.reactionTimer >= cfg.reactionInterval) {
        ai.reactionTimer = 0;
        // Mild deterministic-feeling pseudo jitter so shots vary naturally
        ai.aimNoiseX = (Math.random() * 2 - 1) * cfg.aimJitter;

        const puckHeadingToBlue = puck.vz < -0.15;
        const puckInBlueHalf = puck.z <= 0.04;

        let desiredX = 0;
        let desiredZ = cfg.defenseZ;

        if (puckInBlueHalf) {
            const puckBehindBot = puck.z < blueStriker.z - 0.02;

            if (puckBehindBot) {
                // Step around to the outside instead of accidentally pulling the puck into own -Z goal
                const evadeOffset = puck.x >= 0 ? -0.16 : 0.16;
                desiredX = clamp(puck.x + evadeOffset, -0.36, 0.36);
                desiredZ = clamp(puck.z - 0.10, -0.88, -STRIKER_RADIUS);
            } else if (puck.z < cfg.attackLineZ) {
                // Strike aggressively toward Red's goal (+Z) with slight angle aim
                const angleBias = difficulty === "hard" ? -Math.sign(physics.redStriker.x || 0.1) * 0.035 : 0;
                desiredX = puck.x + angleBias + ai.aimNoiseX;
                desiredZ = clamp(puck.z + 0.055, -0.86, -STRIKER_RADIUS);
            } else {
                // Track incoming puck smoothly near attack line
                desiredX = predictPuckXAtZ(puck.x, puck.z, puck.vx, puck.vz, -0.35, cfg.predictWallBounce) + ai.aimNoiseX;
                desiredZ = clamp(puck.z - 0.06, cfg.defenseZ, -STRIKER_RADIUS);
            }
        } else if (puckHeadingToBlue) {
            // Anticipate fast incoming shot before it crosses midfield
            const interceptZ = cfg.defenseZ + 0.12;
            desiredX = clamp(
                predictPuckXAtZ(puck.x, puck.z, puck.vx, puck.vz, interceptZ, cfg.predictWallBounce) + ai.aimNoiseX,
                -0.34,
                0.34
            );
            desiredZ = interceptZ;
        } else {
            // Recover smoothly toward goal crease while shadowing puck X
            desiredX = clamp(puck.x * 0.45 + ai.aimNoiseX * 0.5, -0.22, 0.22);
            desiredZ = cfg.defenseZ;
        }

        const clamped = clampStrikerPosition("blue", desiredX, desiredZ);
        ai.targetX = clamped.x;
        ai.targetZ = clamped.z;
    }

    // Rate-limit the AI target movement according to difficulty speed cap
    const dx = ai.targetX - blueStriker.x;
    const dz = ai.targetZ - blueStriker.z;
    const dist = Math.hypot(dx, dz);
    const maxStep = cfg.maxStepSpeed * Math.max(dt, 1 / 120);

    if (dist > maxStep && dist > 1e-6) {
        const scale = maxStep / dist;
        return clampStrikerPosition("blue", blueStriker.x + dx * scale, blueStriker.z + dz * scale);
    }

    return clampStrikerPosition("blue", ai.targetX, ai.targetZ);
}
