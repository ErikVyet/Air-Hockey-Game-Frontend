import type { PhysicsSnapshotPayload } from "../physics/types";
import type { MatchPhase } from "./IGameState";

export interface IRestoreStatePayload {
    snapshot: PhysicsSnapshotPayload;
    phase: MatchPhase;
    countDown: number;
}
