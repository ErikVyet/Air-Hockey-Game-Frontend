import {
    BLUE_STRIKER_START,
    CORNER_CENTER_X,
    CORNER_CENTER_Z,
    CORNER_RADIUS,
    GOAL_BACK_Z,
    GOAL_HALF_WIDTH,
    GOAL_LINE_Z,
    PLAYFIELD_HALF_LENGTH,
    PLAYFIELD_HALF_WIDTH,
    PUCK_BLUE_SERVE_START,
    PUCK_CENTER_START,
    PUCK_LINEAR_DAMPING,
    PUCK_MAX_SPEED,
    PUCK_RADIUS,
    PUCK_RED_SERVE_START,
    PUCK_STOP_EPSILON,
    PUCK_STUCK_NUDGE_SPEED,
    PUCK_STUCK_SPEED_THRESHOLD,
    PUCK_STUCK_TIMEOUT_SECONDS,
    RED_STRIKER_START,
    SQUEEZE_ESCAPE_SPEED,
    STRIKER_MAX_SPEED,
    STRIKER_RADIUS,
    STRIKER_RESTITUTION,
    STRIKER_TANGENTIAL_TRANSFER,
    STRIKER_TRACKING_GAIN,
    WALL_RESTITUTION,
} from "./constants";
import type { Body2D, CollisionEvent, PhysicsState2D, PlayerSide, ServeSide, StepResult, Vec2 } from "./types";

const MAX_SUBSTEPS = 12;
const MIN_SUBSTEPS = 2;

export function isFiniteNumber(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value);
}

export function clamp(value: number, min: number, max: number): number {
    if (value < min) return min;
    if (value > max) return max;
    return value;
}

/**
 * Clamps a striker's (x, z) strictly inside its own half of the table,
 * including smooth rounded corner boundaries so it never clips into walls.
 */
export function clampStrikerPosition(side: PlayerSide, rawX: number, rawZ: number): Vec2 {
    const fallback = side === "red" ? RED_STRIKER_START : BLUE_STRIKER_START;
    const safeX = isFiniteNumber(rawX) ? rawX : fallback.x;
    const safeZ = isFiniteNumber(rawZ) ? rawZ : fallback.z;

    const maxX = PLAYFIELD_HALF_WIDTH - STRIKER_RADIUS;
    const maxZ = PLAYFIELD_HALF_LENGTH - STRIKER_RADIUS;

    let x = clamp(safeX, -maxX, maxX);
    let z = side === "red"
        ? clamp(safeZ, STRIKER_RADIUS, maxZ)
        : clamp(safeZ, -maxZ, -STRIKER_RADIUS);

    // Rounded outer corner clamp on the player's defending end
    const absX = Math.abs(x);
    const absZ = Math.abs(z);
    if (absX > CORNER_CENTER_X && absZ > CORNER_CENTER_Z) {
        const signX = x >= 0 ? 1 : -1;
        const signZ = z >= 0 ? 1 : -1;
        const dx = absX - CORNER_CENTER_X;
        const dz = absZ - CORNER_CENTER_Z;
        const dist = Math.hypot(dx, dz);
        const maxCornerDist = CORNER_RADIUS - STRIKER_RADIUS;
        if (dist > maxCornerDist && dist > 1e-8) {
            const scale = maxCornerDist / dist;
            x = signX * (CORNER_CENTER_X + dx * scale);
            z = signZ * (CORNER_CENTER_Z + dz * scale);
        }
    }

    return { x, z };
}

export function getServePuckPosition(serveSide: ServeSide): Vec2 {
    switch (serveSide) {
        case "red":
            return { x: PUCK_RED_SERVE_START.x, z: PUCK_RED_SERVE_START.z };
        case "blue":
            return { x: PUCK_BLUE_SERVE_START.x, z: PUCK_BLUE_SERVE_START.z };
        case "center":
        default:
            return { x: PUCK_CENTER_START.x, z: PUCK_CENTER_START.z };
    }
}

export function createInitialPhysicsState(serveSide: ServeSide = "center"): PhysicsState2D {
    const puckPos = getServePuckPosition(serveSide);
    return {
        puck: { x: puckPos.x, z: puckPos.z, vx: 0, vz: 0 },
        redStriker: { x: RED_STRIKER_START.x, z: RED_STRIKER_START.z, vx: 0, vz: 0 },
        blueStriker: { x: BLUE_STRIKER_START.x, z: BLUE_STRIKER_START.z, vx: 0, vz: 0 },
        redTarget: { x: RED_STRIKER_START.x, z: RED_STRIKER_START.z },
        blueTarget: { x: BLUE_STRIKER_START.x, z: BLUE_STRIKER_START.z },
        stuckTimer: 0,
        nudgeParity: 0,
        lastTouchedBy: null,
    };
}

export function resetPhysicsForServe(state: PhysicsState2D, serveSide: ServeSide): void {
    const puckPos = getServePuckPosition(serveSide);
    state.puck.x = puckPos.x;
    state.puck.z = puckPos.z;
    state.puck.vx = 0;
    state.puck.vz = 0;

    state.redStriker.x = RED_STRIKER_START.x;
    state.redStriker.z = RED_STRIKER_START.z;
    state.redStriker.vx = 0;
    state.redStriker.vz = 0;
    state.redTarget.x = RED_STRIKER_START.x;
    state.redTarget.z = RED_STRIKER_START.z;

    state.blueStriker.x = BLUE_STRIKER_START.x;
    state.blueStriker.z = BLUE_STRIKER_START.z;
    state.blueStriker.vx = 0;
    state.blueStriker.vz = 0;
    state.blueTarget.x = BLUE_STRIKER_START.x;
    state.blueTarget.z = BLUE_STRIKER_START.z;

    state.stuckTimer = 0;
    state.lastTouchedBy = null;
}

export function setStrikerTarget(state: PhysicsState2D, side: PlayerSide, rawX: number, rawZ: number): Vec2 {
    const clamped = clampStrikerPosition(side, rawX, rawZ);
    if (side === "red") {
        state.redTarget.x = clamped.x;
        state.redTarget.z = clamped.z;
    } else {
        state.blueTarget.x = clamped.x;
        state.blueTarget.z = clamped.z;
    }
    return clamped;
}

export function clampPuckSpeed(puck: Body2D): void {
    const speedSq = puck.vx * puck.vx + puck.vz * puck.vz;
    if (speedSq > PUCK_MAX_SPEED * PUCK_MAX_SPEED) {
        const scale = PUCK_MAX_SPEED / Math.sqrt(speedSq);
        puck.vx *= scale;
        puck.vz *= scale;
    }
}

function advanceStriker(striker: Body2D, target: Vec2, side: PlayerSide, dt: number): void {
    if (dt <= 0) return;

    const dx = target.x - striker.x;
    const dz = target.z - striker.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 1e-6) {
        striker.vx = 0;
        striker.vz = 0;
        return;
    }

    // Proportional velocity capped at STRIKER_MAX_SPEED and never overshooting target within dt
    const desiredSpeed = Math.min(dist * STRIKER_TRACKING_GAIN, STRIKER_MAX_SPEED, dist / dt);
    const nx = dx / dist;
    const nz = dz / dist;

    const nextRawX = striker.x + nx * desiredSpeed * dt;
    const nextRawZ = striker.z + nz * desiredSpeed * dt;
    const clamped = clampStrikerPosition(side, nextRawX, nextRawZ);

    striker.vx = (clamped.x - striker.x) / dt;
    striker.vz = (clamped.z - striker.z) / dt;
    striker.x = clamped.x;
    striker.z = clamped.z;
}

function resolveStrikerPuckCollision(
    puck: Body2D,
    striker: Body2D,
    side: PlayerSide,
    collisions: CollisionEvent[]
): boolean {
    const minDist = STRIKER_RADIUS + PUCK_RADIUS;
    const dx = puck.x - striker.x;
    const dz = puck.z - striker.z;
    const distSq = dx * dx + dz * dz;

    if (distSq >= minDist * minDist) {
        return false;
    }

    let nx: number;
    let nz: number;
    const dist = Math.sqrt(distSq);

    if (dist > 1e-6) {
        nx = dx / dist;
        nz = dz / dist;
    } else {
        // Degenerate center overlap: push toward center of table
        const fallbackX = -striker.x;
        const fallbackZ = side === "red" ? -1 : 1;
        const fallbackLen = Math.hypot(fallbackX, fallbackZ) || 1;
        nx = fallbackX / fallbackLen;
        nz = fallbackZ / fallbackLen;
    }

    // Push puck outside striker cleanly
    const overlap = minDist - dist;
    puck.x += nx * (overlap + 1e-5);
    puck.z += nz * (overlap + 1e-5);

    const relVx = puck.vx - striker.vx;
    const relVz = puck.vz - striker.vz;
    const relVn = relVx * nx + relVz * nz;

    if (relVn < 0) {
        const impulse = -(1 + STRIKER_RESTITUTION) * relVn;
        puck.vx += impulse * nx;
        puck.vz += impulse * nz;

        // Add subtle tangential transfer from striker slice motion
        const tx = -nz;
        const tz = nx;
        const strikerVt = striker.vx * tx + striker.vz * tz;
        puck.vx += strikerVt * STRIKER_TANGENTIAL_TRANSFER * tx;
        puck.vz += strikerVt * STRIKER_TANGENTIAL_TRANSFER * tz;

        clampPuckSpeed(puck);

        const impactSpeed = Math.abs(relVn);
        if (impactSpeed > 0.08) {
            collisions.push({
                kind: "striker",
                side,
                intensity: clamp(impactSpeed / PUCK_MAX_SPEED, 0.08, 1),
            });
        }
    }

    return true;
}

function resolvePointPinCollision(
    puck: Body2D,
    pinX: number,
    pinZ: number,
    collisions: CollisionEvent[]
): boolean {
    const dx = puck.x - pinX;
    const dz = puck.z - pinZ;
    const distSq = dx * dx + dz * dz;
    if (distSq >= PUCK_RADIUS * PUCK_RADIUS) {
        return false;
    }

    const dist = Math.sqrt(distSq);
    const nx = dist > 1e-6 ? dx / dist : (pinX > 0 ? -1 : 1);
    const nz = dist > 1e-6 ? dz / dist : (pinZ > 0 ? -1 : 1);

    puck.x = pinX + nx * (PUCK_RADIUS + 1e-5);
    puck.z = pinZ + nz * (PUCK_RADIUS + 1e-5);

    const vn = puck.vx * nx + puck.vz * nz;
    if (vn < 0) {
        const impulse = -(1 + WALL_RESTITUTION) * vn;
        puck.vx += impulse * nx;
        puck.vz += impulse * nz;
        clampPuckSpeed(puck);

        const impactSpeed = Math.abs(vn);
        if (impactSpeed > 0.08) {
            collisions.push({
                kind: "post",
                intensity: clamp(impactSpeed / PUCK_MAX_SPEED, 0.08, 1),
            });
        }
    }

    return true;
}

function resolvePuckWalls(puck: Body2D, collisions: CollisionEvent[]): boolean {
    let hitWall = false;
    const maxPuckX = PLAYFIELD_HALF_WIDTH - PUCK_RADIUS;
    const maxPuckZ = PLAYFIELD_HALF_LENGTH - PUCK_RADIUS;

    // 1. Rounded corners (outer four quadrants where |x| > CORNER_CENTER_X && |z| > CORNER_CENTER_Z)
    const absX = Math.abs(puck.x);
    const absZ = Math.abs(puck.z);
    if (absX > CORNER_CENTER_X && absZ > CORNER_CENTER_Z) {
        const signX = puck.x >= 0 ? 1 : -1;
        const signZ = puck.z >= 0 ? 1 : -1;
        const cx = signX * CORNER_CENTER_X;
        const cz = signZ * CORNER_CENTER_Z;
        const dx = puck.x - cx;
        const dz = puck.z - cz;
        const dist = Math.hypot(dx, dz);
        const maxCornerDist = CORNER_RADIUS - PUCK_RADIUS;

        if (dist > maxCornerDist && dist > 1e-8) {
            // Inward normal points from puck toward arc center
            const nx = -dx / dist;
            const nz = -dz / dist;
            puck.x = cx + (dx / dist) * maxCornerDist;
            puck.z = cz + (dz / dist) * maxCornerDist;

            const vn = puck.vx * nx + puck.vz * nz;
            if (vn < 0) {
                const impulse = -(1 + WALL_RESTITUTION) * vn;
                puck.vx += impulse * nx;
                puck.vz += impulse * nz;
                const impact = Math.abs(vn);
                if (impact > 0.08) {
                    collisions.push({
                        kind: "wall",
                        intensity: clamp(impact / PUCK_MAX_SPEED, 0.08, 1),
                    });
                }
            }
            hitWall = true;
        }
    }

    // 2. Left & Right side walls
    if (puck.x > maxPuckX) {
        puck.x = maxPuckX;
        if (puck.vx > 0) {
            const impact = puck.vx;
            puck.vx = -puck.vx * WALL_RESTITUTION;
            if (impact > 0.08) {
                collisions.push({ kind: "wall", intensity: clamp(impact / PUCK_MAX_SPEED, 0.08, 1) });
            }
        }
        hitWall = true;
    } else if (puck.x < -maxPuckX) {
        puck.x = -maxPuckX;
        if (puck.vx < 0) {
            const impact = -puck.vx;
            puck.vx = -puck.vx * WALL_RESTITUTION;
            if (impact > 0.08) {
                collisions.push({ kind: "wall", intensity: clamp(impact / PUCK_MAX_SPEED, 0.08, 1) });
            }
        }
        hitWall = true;
    }

    // 3. Top (+Z) and Bottom (-Z) end walls with goal cutouts
    if (puck.z > maxPuckZ) {
        if (Math.abs(puck.x) >= GOAL_HALF_WIDTH) {
            // Outside goal cutout -> bounce off straight +Z wall
            puck.z = maxPuckZ;
            if (puck.vz > 0) {
                const impact = puck.vz;
                puck.vz = -puck.vz * WALL_RESTITUTION;
                if (impact > 0.08) {
                    collisions.push({ kind: "wall", intensity: clamp(impact / PUCK_MAX_SPEED, 0.08, 1) });
                }
            }
            hitWall = true;
        } else {
            // Near or inside +Z goal mouth -> check goal post corners first
            if (resolvePointPinCollision(puck, -GOAL_HALF_WIDTH, PLAYFIELD_HALF_LENGTH, collisions)) {
                hitWall = true;
            }
            if (resolvePointPinCollision(puck, GOAL_HALF_WIDTH, PLAYFIELD_HALF_LENGTH, collisions)) {
                hitWall = true;
            }
            // Constrain inside goal pocket walls if past goal plane
            if (puck.z > PLAYFIELD_HALF_LENGTH) {
                const maxPocketX = GOAL_HALF_WIDTH - PUCK_RADIUS;
                if (puck.x > maxPocketX) {
                    puck.x = maxPocketX;
                    if (puck.vx > 0) puck.vx = -puck.vx * WALL_RESTITUTION;
                    hitWall = true;
                } else if (puck.x < -maxPocketX) {
                    puck.x = -maxPocketX;
                    if (puck.vx < 0) puck.vx = -puck.vx * WALL_RESTITUTION;
                    hitWall = true;
                }
                const maxPocketZ = GOAL_BACK_Z - PUCK_RADIUS;
                if (puck.z > maxPocketZ) {
                    puck.z = maxPocketZ;
                    if (puck.vz > 0) puck.vz = -puck.vz * 0.4;
                    hitWall = true;
                }
            }
        }
    } else if (puck.z < -maxPuckZ) {
        if (Math.abs(puck.x) >= GOAL_HALF_WIDTH) {
            // Outside goal cutout -> bounce off straight -Z wall
            puck.z = -maxPuckZ;
            if (puck.vz < 0) {
                const impact = -puck.vz;
                puck.vz = -puck.vz * WALL_RESTITUTION;
                if (impact > 0.08) {
                    collisions.push({ kind: "wall", intensity: clamp(impact / PUCK_MAX_SPEED, 0.08, 1) });
                }
            }
            hitWall = true;
        } else {
            // Near or inside -Z goal mouth -> check goal post corners first
            if (resolvePointPinCollision(puck, -GOAL_HALF_WIDTH, -PLAYFIELD_HALF_LENGTH, collisions)) {
                hitWall = true;
            }
            if (resolvePointPinCollision(puck, GOAL_HALF_WIDTH, -PLAYFIELD_HALF_LENGTH, collisions)) {
                hitWall = true;
            }
            // Constrain inside goal pocket walls if past goal plane
            if (puck.z < -PLAYFIELD_HALF_LENGTH) {
                const maxPocketX = GOAL_HALF_WIDTH - PUCK_RADIUS;
                if (puck.x > maxPocketX) {
                    puck.x = maxPocketX;
                    if (puck.vx > 0) puck.vx = -puck.vx * WALL_RESTITUTION;
                    hitWall = true;
                } else if (puck.x < -maxPocketX) {
                    puck.x = -maxPocketX;
                    if (puck.vx < 0) puck.vx = -puck.vx * WALL_RESTITUTION;
                    hitWall = true;
                }
                const maxPocketZ = GOAL_BACK_Z - PUCK_RADIUS;
                if (puck.z < -maxPocketZ) {
                    puck.z = -maxPocketZ;
                    if (puck.vz < 0) puck.vz = -puck.vz * 0.4;
                    hitWall = true;
                }
            }
        }
    }

    return hitWall;
}

/**
 * If a striker pinches the puck tightly against a wall or corner,
 * pop the puck safely toward the open playfield so it never tunnels or vibrates.
 */
function resolveSqueezeEscape(puck: Body2D, striker: Body2D, side: PlayerSide): void {
    const minDist = STRIKER_RADIUS + PUCK_RADIUS;
    const dx = puck.x - striker.x;
    const dz = puck.z - striker.z;
    const dist = Math.hypot(dx, dz);

    if (dist >= minDist - 0.002) return;

    // Escape vector: blend perpendicular tangent away from nearest wall + inward bias toward center
    const toCenterX = -puck.x;
    const toCenterZ = -puck.z;
    const toCenterLen = Math.hypot(toCenterX, toCenterZ) || 1;
    let ex = toCenterX / toCenterLen;
    let ez = toCenterZ / toCenterLen;

    // Add tangential component so puck slides out around the striker cleanly
    if (dist > 1e-5) {
        const nx = dx / dist;
        const nz = dz / dist;
        const t1x = -nz;
        const t1z = nx;
        const dot1 = t1x * ex + t1z * ez;
        const tx = dot1 >= 0 ? t1x : -t1x;
        const tz = dot1 >= 0 ? t1z : -t1z;
        ex = ex * 0.45 + tx * 0.55;
        ez = ez * 0.45 + tz * 0.55;
        const eLen = Math.hypot(ex, ez) || 1;
        ex /= eLen;
        ez /= eLen;
    }

    // Back off striker slightly within its valid half to clear overlap
    const overlap = minDist - dist + 0.003;
    const backedStriker = clampStrikerPosition(side, striker.x - ex * overlap * 0.5, striker.z - ez * overlap * 0.5);
    striker.x = backedStriker.x;
    striker.z = backedStriker.z;

    puck.x += ex * overlap * 0.6;
    puck.z += ez * overlap * 0.6;

    // Give puck clean escape velocity if moving slowly
    const currentOutSpeed = puck.vx * ex + puck.vz * ez;
    if (currentOutSpeed < SQUEEZE_ESCAPE_SPEED) {
        puck.vx += ex * (SQUEEZE_ESCAPE_SPEED - currentOutSpeed);
        puck.vz += ez * (SQUEEZE_ESCAPE_SPEED - currentOutSpeed);
        clampPuckSpeed(puck);
    }
}

export interface StepOptions {
    detectGoals?: boolean;
    enableAntiStuck?: boolean;
    simulatePuck?: boolean;
    simulateRed?: boolean;
    simulateBlue?: boolean;
}

/**
 * Advances the 2D air hockey simulation by dt seconds using adaptive sub-stepping
 * to guarantee zero tunneling at maximum speeds.
 */
export function stepPhysics(
    state: PhysicsState2D,
    dt: number,
    options: StepOptions = {}
): StepResult {
    const {
        detectGoals = true,
        enableAntiStuck = true,
        simulatePuck = true,
        simulateRed = true,
        simulateBlue = true,
    } = options;

    const result: StepResult = {
        goalScoredBy: null,
        collisions: [],
        nudged: false,
    };

    if (!isFiniteNumber(dt) || dt <= 0) {
        return result;
    }

    const safeDt = Math.min(dt, 0.05);

    // Estimate max displacement to choose safe substep count
    const puckSpeed = Math.hypot(state.puck.vx, state.puck.vz);
    const redDist = simulateRed
        ? Math.min(Math.hypot(state.redTarget.x - state.redStriker.x, state.redTarget.z - state.redStriker.z), STRIKER_MAX_SPEED * safeDt)
        : 0;
    const blueDist = simulateBlue
        ? Math.min(Math.hypot(state.blueTarget.x - state.blueStriker.x, state.blueTarget.z - state.blueStriker.z), STRIKER_MAX_SPEED * safeDt)
        : 0;
    const maxMove = Math.max(puckSpeed * safeDt, redDist, blueDist);

    const subSteps = clamp(
        Math.ceil(maxMove / (PUCK_RADIUS * 0.25)),
        MIN_SUBSTEPS,
        MAX_SUBSTEPS
    );
    const subDt = safeDt / subSteps;

    for (let step = 0; step < subSteps; step++) {
        if (simulateRed) {
            advanceStriker(state.redStriker, state.redTarget, "red", subDt);
        }
        if (simulateBlue) {
            advanceStriker(state.blueStriker, state.blueTarget, "blue", subDt);
        }

        if (!simulatePuck) {
            continue;
        }

        state.puck.x += state.puck.vx * subDt;
        state.puck.z += state.puck.vz * subDt;

        // Striker collisions
        const hitRed = resolveStrikerPuckCollision(state.puck, state.redStriker, "red", result.collisions);
        if (hitRed) {
            state.lastTouchedBy = "red";
        }
        const hitBlue = resolveStrikerPuckCollision(state.puck, state.blueStriker, "blue", result.collisions);
        if (hitBlue) {
            state.lastTouchedBy = "blue";
        }

        // Wall, rounded corner, and goal post collisions
        const hitWall = resolvePuckWalls(state.puck, result.collisions);

        // Pinch/squeeze resolution if puck hit a wall while overlapping a striker
        if (hitWall) {
            if (hitRed) {
                resolveSqueezeEscape(state.puck, state.redStriker, "red");
                resolvePuckWalls(state.puck, result.collisions);
            }
            if (hitBlue) {
                resolveSqueezeEscape(state.puck, state.blueStriker, "blue");
                resolvePuckWalls(state.puck, result.collisions);
            }
        }

        // Goal check
        if (detectGoals) {
            if (state.puck.z >= GOAL_LINE_Z && Math.abs(state.puck.x) < GOAL_HALF_WIDTH) {
                result.goalScoredBy = "blue";
                break;
            }
            if (state.puck.z <= -GOAL_LINE_Z && Math.abs(state.puck.x) < GOAL_HALF_WIDTH) {
                result.goalScoredBy = "red";
                break;
            }
        }
    }

    if (simulatePuck) {
        // Air-cushion smooth exponential damping
        const dampingFactor = Math.exp(-PUCK_LINEAR_DAMPING * safeDt);
        state.puck.vx *= dampingFactor;
        state.puck.vz *= dampingFactor;

        const speed = Math.hypot(state.puck.vx, state.puck.vz);
        if (speed < PUCK_STOP_EPSILON) {
            state.puck.vx = 0;
            state.puck.vz = 0;
        } else if (speed > PUCK_MAX_SPEED) {
            clampPuckSpeed(state.puck);
        }

        // Anti-stuck watchdog (center dead zone or trapped in corners)
        if (enableAntiStuck && !result.goalScoredBy) {
            const isNearCenterLine = Math.abs(state.puck.z) < 0.08;
            const isInCorner = Math.abs(state.puck.x) > 0.30 && Math.abs(state.puck.z) > 0.78;
            if (speed < PUCK_STUCK_SPEED_THRESHOLD && (isNearCenterLine || isInCorner)) {
                state.stuckTimer += safeDt;
                if (state.stuckTimer >= PUCK_STUCK_TIMEOUT_SECONDS) {
                    state.stuckTimer = 0;
                    state.nudgeParity = (state.nudgeParity + 1) % 2;

                    let dirX: number;
                    let dirZ: number;
                    if (isInCorner) {
                        // Push straight out of corner toward center
                        dirX = -Math.sign(state.puck.x) * 0.7;
                        dirZ = -Math.sign(state.puck.z) * 0.7;
                    } else {
                        // Gently release puck toward one side away from center line
                        const targetZSign = state.lastTouchedBy === "red"
                            ? -1
                            : state.lastTouchedBy === "blue"
                                ? 1
                                : (state.nudgeParity === 0 ? 1 : -1);
                        dirX = state.nudgeParity === 0 ? 0.35 : -0.35;
                        dirZ = targetZSign * 0.94;
                    }

                    const len = Math.hypot(dirX, dirZ) || 1;
                    state.puck.vx = (dirX / len) * PUCK_STUCK_NUDGE_SPEED;
                    state.puck.vz = (dirZ / len) * PUCK_STUCK_NUDGE_SPEED;
                    result.nudged = true;
                }
            } else {
                state.stuckTimer = 0;
            }
        }
    }

    return result;
}
