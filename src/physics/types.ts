export type PlayerSide = "red" | "blue";

export type ServeSide = "center" | "red" | "blue";

export interface Vec2 {
    x: number;
    z: number;
}

export interface Body2D {
    x: number;
    z: number;
    vx: number;
    vz: number;
}

export interface PhysicsState2D {
    puck: Body2D;
    redStriker: Body2D;
    blueStriker: Body2D;
    redTarget: Vec2;
    blueTarget: Vec2;
    stuckTimer: number;
    nudgeParity: number;
    lastTouchedBy: PlayerSide | null;
}

export interface CollisionEvent {
    kind: "wall" | "striker" | "post";
    side?: PlayerSide;
    intensity: number; // Normalized 0..1
}

export interface StepResult {
    goalScoredBy: PlayerSide | null;
    collisions: CollisionEvent[];
    nudged: boolean;
}

export interface StrikerInputPayload {
    seq: number;
    x: number;
    z: number;
}

export interface PhysicsSnapshotPayload {
    tick: number;
    serverTime: number;
    puck: [x: number, z: number, vx: number, vz: number];
    red: [x: number, z: number, vx: number, vz: number];
    blue: [x: number, z: number, vx: number, vz: number];
    ackRed: number;
    ackBlue: number;
}
