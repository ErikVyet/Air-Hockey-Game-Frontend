export interface IGameResult {
    redName: string;
    blueName: string;
    redScore: number;
    blueScore: number;
    winnerSide?: "" | "red" | "blue";
    reason?: "score" | "forfeit" | "disconnect_timeout";
    forfeitedBy?: string;
}
