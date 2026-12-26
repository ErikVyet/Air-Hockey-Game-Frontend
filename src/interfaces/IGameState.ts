import type { IMessage } from "./IMessage";
import type { IPlayer } from "./IPlayer";

export type MatchPhase = "lobby" | "countdown" | "playing" | "goal" | "paused_disconnect" | "finished";

export interface IGameState {
    hostSessionId: string;
    sessionName: string;
    players: Map<string, IPlayer>;
    spectatorCount: number;
    maxSpectators: number;
    round: number;
    maxRounds: number;
    redScore: number;
    blueScore: number;
    hasStarted: boolean;
    isPaused: boolean;
    phase: MatchPhase;
    countDown: number;
    lastGoalBy: "" | "red" | "blue";
    disconnectedPlayerName: string;
    reconnectSecondsLeft: number;
    winnerSide: "" | "red" | "blue";
    endReason: "" | "score" | "forfeit" | "disconnect_timeout";
    messages: IMessage[];
}
