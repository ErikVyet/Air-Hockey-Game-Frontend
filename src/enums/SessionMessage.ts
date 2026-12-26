export enum SessionMessage {
    START_GAME = "startGame",
    UPDATE_MAX_ROUNDS = "updateMaxRounds",
    UPDATE_MAX_SPECTATORS = "updateMaxSpectator",
    UPDATE_PLAYER_NAME = "updatePlayerName",
    UPDATE_PLAYER_ROLE = "updatePlayerRole",
    UPDATE_PLAYER_READY_STATE = "updatePlayerReadyState",
    KICK_PLAYER = "kickPlayer",
    SEND_MESSAGE = "sendMessage",
    CAUGHT_ERROR = "caughtError",
    RESTORE_STATE = "restoreState",
    NAVIGATE_TO_RESULT = "navigateToResult",

    // High-frequency gameplay & sync messages
    STRIKER_INPUT = "strikerInput",
    PHYSICS_SNAPSHOT = "physicsSnapshot",
    PHYSICS_EVENT = "physicsEvent",
    PING = "ping",
    PONG = "pong",
    FORFEIT_GAME = "forfeitGame",
}
