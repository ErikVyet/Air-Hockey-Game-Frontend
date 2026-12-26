export const PHYSICS_VERSION = "2d-v1";

export const SIMULATION_HZ = 120;
export const FIXED_DT = 1 / SIMULATION_HZ;
export const BROADCAST_HZ = 60;
export const BROADCAST_INTERVAL_TICKS = Math.max(1, Math.round(SIMULATION_HZ / BROADCAST_HZ));

// Table inner playfield dimensions matching HockeyTable.tsx ExtrudeGeometry (bevelSize = 0.02)
export const TABLE_SURFACE_Y = -0.032;
export const PLAYFIELD_HALF_WIDTH = 0.48;
export const PLAYFIELD_HALF_LENGTH = 0.98;
export const CORNER_RADIUS = 0.13;
export const CORNER_CENTER_X = PLAYFIELD_HALF_WIDTH - CORNER_RADIUS; // 0.35
export const CORNER_CENTER_Z = PLAYFIELD_HALF_LENGTH - CORNER_RADIUS; // 0.85

// Goal dimensions matching HockeyTable.tsx goal cutout (0.45 - 2 * 0.02 = 0.41)
export const GOAL_HALF_WIDTH = 0.205;
export const GOAL_BACK_Z = 1.09;

// Puck physical & visual parameters
export const PUCK_RADIUS = 0.05;
export const PUCK_Y = -0.022;
export const GOAL_LINE_Z = PLAYFIELD_HALF_LENGTH + PUCK_RADIUS * 0.65; // 1.0125

// Striker physical & visual parameters
export const STRIKER_RADIUS = 0.08;
export const STRIKER_Y = 0;

// Arcade Air Hockey physics feel
export const WALL_RESTITUTION = 0.92;
export const STRIKER_RESTITUTION = 0.88;
export const STRIKER_TANGENTIAL_TRANSFER = 0.14;
export const PUCK_LINEAR_DAMPING = 0.12; // Smooth low-friction air cushion
export const PUCK_STOP_EPSILON = 0.008;
export const PUCK_MAX_SPEED = 5.6;
export const STRIKER_MAX_SPEED = 4.4;
export const STRIKER_TRACKING_GAIN = 40;

// Anti-stuck safeguards
export const PUCK_STUCK_SPEED_THRESHOLD = 0.06;
export const PUCK_STUCK_TIMEOUT_SECONDS = 5.0;
export const PUCK_STUCK_NUDGE_SPEED = 0.85;
export const SQUEEZE_ESCAPE_SPEED = 0.95;

// Spawn & kickoff positions
export const RED_STRIKER_START = { x: 0, z: 0.72 } as const;
export const BLUE_STRIKER_START = { x: 0, z: -0.72 } as const;
export const PUCK_CENTER_START = { x: 0, z: 0 } as const;
export const PUCK_RED_SERVE_START = { x: 0, z: 0.34 } as const;
export const PUCK_BLUE_SERVE_START = { x: 0, z: -0.34 } as const;
