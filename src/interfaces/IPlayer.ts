export interface IPlayer {
    sessionId: string;
    name: string;
    role: "player" | "spectator";
    side: "red" | "blue" | "";
    isHost: boolean;
    isReady: boolean;
    isConnected: boolean;
}
