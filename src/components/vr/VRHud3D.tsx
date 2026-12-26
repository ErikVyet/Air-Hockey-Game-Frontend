import { useState } from "react";
import { Text } from "@react-three/drei";
import { useXR } from "@react-three/xr";
import type { MatchPhase } from "../../interfaces/IGameState";
import type { PlayerSide } from "../../physics/types";
import type { AIDifficulty } from "../../physics/ai";
import type { VRHandPreference } from "../../utils/vr";

type VRButton3DProps = {
    label: string;
    position: [number, number, number];
    width?: number;
    height?: number;
    color?: string;
    hoverColor?: string;
    active?: boolean;
    fontSize?: number;
    onClick: () => void;
};

function VRButton3D({
    label,
    position,
    width = 0.28,
    height = 0.085,
    color = "#27272a",
    hoverColor = "#3f3f46",
    active = false,
    fontSize = 0.032,
    onClick,
}: VRButton3DProps) {
    const [hovered, setHovered] = useState(false);
    const fill = active ? "#2563eb" : hovered ? hoverColor : color;

    return (
        <group position={position}>
            <mesh
                onClick={(e) => {
                    e.stopPropagation();
                    onClick();
                }}
                onPointerOver={(e) => {
                    e.stopPropagation();
                    setHovered(true);
                }}
                onPointerOut={(e) => {
                    e.stopPropagation();
                    setHovered(false);
                }}
            >
                <boxGeometry args={[width, height, 0.014]} />
                <meshBasicMaterial color={fill} />
            </mesh>
            <mesh position={[0, 0, -0.004]}>
                <boxGeometry args={[width + 0.01, height + 0.01, 0.006]} />
                <meshBasicMaterial color={active || hovered ? "#93c5fd" : "#52525b"} />
            </mesh>
            <Text
                position={[0, 0, 0.011]}
                fontSize={fontSize}
                color="#f4f4f5"
                anchorX="center"
                anchorY="middle"
                maxWidth={width - 0.03}
            >
                {label}
            </Text>
        </group>
    );
}

export interface VRHud3DProps {
    role: "player" | "spectator";
    side: PlayerSide | "";
    redName: string;
    blueName: string;
    redScore: number;
    blueScore: number;
    targetScore: number;
    round: number;
    phase: MatchPhase;
    countDown: number;
    lastGoalBy: "" | PlayerSide;
    pingMs: number | null;
    disconnectedPlayerName?: string;
    reconnectSecondsLeft?: number;
    winnerSide?: "" | PlayerSide;
    endReasonText?: string;

    isMenuOpen: boolean;
    onToggleMenu: () => void;
    vrHand: VRHandPreference;
    onToggleHand: () => void;
    vrHeightOffset: number;
    onAdjustHeight: (delta: number) => void;
    onResetHeight: () => void;
    onExitVR: () => void;
    onLeaveMatch: () => void;

    // Optional Solo VR Practice controls
    isPractice?: boolean;
    aiDifficulty?: AIDifficulty;
    onChangeDifficulty?: (difficulty: AIDifficulty) => void;
    onRestartPractice?: () => void;
}

/**
 * Full diegetic 3D HUD & Interactive Menu rendered exclusively inside WebXR VR sessions.
 * Automatically orients all panels to face Red, Blue, or Spectator ergonomically.
 */
export default function VRHud3D({
    role,
    side,
    redName,
    blueName,
    redScore,
    blueScore,
    targetScore,
    round,
    phase,
    countDown,
    lastGoalBy,
    pingMs,
    disconnectedPlayerName = "",
    reconnectSecondsLeft = 0,
    winnerSide = "",
    endReasonText = "",
    isMenuOpen,
    onToggleMenu,
    vrHand,
    onToggleHand,
    vrHeightOffset,
    onAdjustHeight,
    onResetHeight,
    onExitVR,
    onLeaveMatch,
    isPractice = false,
    aiDifficulty = "medium",
    onChangeDifficulty,
    onRestartPractice,
}: VRHud3DProps) {
    const isVR = useXR((s) => s.mode === "immersive-vr");
    if (!isVR) return null;

    const hudYaw = role === "spectator" ? -Math.PI / 2 : side === "blue" ? Math.PI : 0;
    const subtitleText = isPractice
        ? `PRACTICE (${aiDifficulty.toUpperCase()})  •  FIRST TO ${targetScore}`
        : `FIRST TO ${targetScore}  •  PING ${pingMs !== null ? `${pingMs}ms` : "--"}`;

    const heightLabel = `${vrHeightOffset >= 0 ? "+" : ""}${Math.round(vrHeightOffset * 100)}cm`;
    const winnerName = winnerSide === "red" ? redName : winnerSide === "blue" ? blueName : "";

    return (
        <group rotation={[0, hudYaw, 0]} name="vr-hud-3d-root">
            {/* 1. Overhead 3D Scoreboard across the far end of the table */}
            <group position={[0, 0.96, -1.25]}>
                <mesh>
                    <boxGeometry args={[1.34, 0.34, 0.03]} />
                    <meshBasicMaterial color="#111118" />
                </mesh>
                <mesh position={[0, 0, -0.008]}>
                    <boxGeometry args={[1.38, 0.38, 0.012]} />
                    <meshBasicMaterial color="#6d28d9" />
                </mesh>

                {/* Red Name & Score */}
                <Text position={[-0.42, 0.06, 0.022]} fontSize={0.055} color="#f87171" anchorX="center" anchorY="middle" maxWidth={0.42}>
                    {redName}
                </Text>
                <Text position={[-0.14, 0.02, 0.022]} fontSize={0.12} color="#ef4444" anchorX="center" anchorY="middle">
                    {String(redScore)}
                </Text>

                {/* Colon */}
                <Text position={[0, 0.03, 0.022]} fontSize={0.1} color="#a1a1aa" anchorX="center" anchorY="middle">
                    :
                </Text>

                {/* Blue Score & Name */}
                <Text position={[0.14, 0.02, 0.022]} fontSize={0.12} color="#3b82f6" anchorX="center" anchorY="middle">
                    {String(blueScore)}
                </Text>
                <Text position={[0.42, 0.06, 0.022]} fontSize={0.055} color="#60a5fa" anchorX="center" anchorY="middle" maxWidth={0.42}>
                    {blueName}
                </Text>

                {/* Subtitle */}
                <Text position={[0, -0.105, 0.022]} fontSize={0.034} color="#a1a1aa" anchorX="center" anchorY="middle">
                    {subtitleText}
                </Text>

                {/* Quick Menu Button on Scoreboard */}
                <VRButton3D
                    label="MENU (B/Y)"
                    position={[0.50, -0.105, 0.018]}
                    width={0.28}
                    height={0.065}
                    fontSize={0.026}
                    color="#1e1b4b"
                    hoverColor="#312e81"
                    onClick={onToggleMenu}
                />
            </group>

            {/* 2. Floating 3D Countdown */}
            {countDown >= 0 && phase !== "paused_disconnect" && phase !== "goal" && phase !== "finished" && (
                <group position={[0, 0.44, -0.05]}>
                    {countDown > 0 && (
                        <group position={[0, 0.17, 0]}>
                            <mesh position={[0, 0, -0.01]}>
                                <boxGeometry args={[0.42, 0.10, 0.014]} />
                                <meshBasicMaterial color="#09090b" />
                            </mesh>
                            <Text position={[0, 0, 0.005]} fontSize={0.055} color="#fcd34d" anchorX="center" anchorY="middle">
                                {`ROUND ${round}`}
                            </Text>
                        </group>
                    )}
                    <Text
                        position={[0, 0, 0]}
                        fontSize={countDown === 0 ? 0.19 : 0.24}
                        color={countDown === 0 ? "#4ade80" : "#fbbf24"}
                        anchorX="center"
                        anchorY="middle"
                    >
                        {countDown === 0 ? "START!" : String(countDown)}
                    </Text>
                </group>
            )}

            {/* 3. Floating 3D Goal Celebration Banner */}
            {phase === "goal" && lastGoalBy && (
                <group position={[0, 0.48, -0.05]}>
                    <mesh>
                        <boxGeometry args={[0.92, 0.24, 0.02]} />
                        <meshBasicMaterial color="#09090b" />
                    </mesh>
                    <mesh position={[0, 0, -0.008]}>
                        <boxGeometry args={[0.96, 0.28, 0.01]} />
                        <meshBasicMaterial color={lastGoalBy === "red" ? "#ef4444" : "#3b82f6"} />
                    </mesh>
                    <Text
                        position={[0, 0, 0.018]}
                        fontSize={0.095}
                        color={lastGoalBy === "red" ? "#f87171" : "#60a5fa"}
                        anchorX="center"
                        anchorY="middle"
                    >
                        {lastGoalBy === "red" ? "RED SCORED!" : "BLUE SCORED!"}
                    </Text>
                </group>
            )}

            {/* 4. Floating 3D Disconnect Pause Overlay */}
            {phase === "paused_disconnect" && !isMenuOpen && (
                <group position={[0, 0.50, 0.30]}>
                    <mesh>
                        <boxGeometry args={[0.88, 0.44, 0.025]} />
                        <meshBasicMaterial color="#111118" />
                    </mesh>
                    <mesh position={[0, 0, -0.008]}>
                        <boxGeometry args={[0.92, 0.48, 0.01]} />
                        <meshBasicMaterial color="#f59e0b" />
                    </mesh>
                    <Text position={[0, 0.13, 0.02]} fontSize={0.058} color="#fbbf24" anchorX="center" anchorY="middle">
                        MATCH PAUSED
                    </Text>
                    <Text position={[0, 0.04, 0.02]} fontSize={0.034} color="#e4e4e7" anchorX="center" anchorY="middle" maxWidth={0.78}>
                        {`${disconnectedPlayerName || "Opponent"} disconnected`}
                    </Text>
                    <Text position={[0, -0.08, 0.02]} fontSize={0.11} color="#fcd34d" anchorX="center" anchorY="middle">
                        {`${reconnectSecondsLeft}s`}
                    </Text>
                </group>
            )}

            {/* 5. Floating 3D Match Result Panel */}
            {phase === "finished" && (
                <group position={[0, 0.50, 0.30]}>
                    <mesh>
                        <boxGeometry args={[0.96, 0.58, 0.025]} />
                        <meshBasicMaterial color="#111118" />
                    </mesh>
                    <mesh position={[0, 0, -0.008]}>
                        <boxGeometry args={[1.0, 0.62, 0.01]} />
                        <meshBasicMaterial color={winnerSide === "red" ? "#ef4444" : "#3b82f6"} />
                    </mesh>
                    <Text position={[0, 0.19, 0.02]} fontSize={0.046} color="#fbbf24" anchorX="center" anchorY="middle">
                        MATCH COMPLETE
                    </Text>
                    <Text
                        position={[0, 0.09, 0.02]}
                        fontSize={0.075}
                        color={winnerSide === "red" ? "#f87171" : "#60a5fa"}
                        anchorX="center"
                        anchorY="middle"
                    >
                        {winnerName ? `${winnerName} WINS!` : "DRAW!"}
                    </Text>
                    <Text position={[0, -0.01, 0.02]} fontSize={0.065} color="#f4f4f5" anchorX="center" anchorY="middle">
                        {`${redScore}  :  ${blueScore}`}
                    </Text>
                    {endReasonText && (
                        <Text position={[0, -0.09, 0.02]} fontSize={0.03} color="#fcd34d" anchorX="center" anchorY="middle" maxWidth={0.84}>
                            {endReasonText}
                        </Text>
                    )}

                    {isPractice ? (
                        <>
                            <VRButton3D
                                label="PLAY AGAIN"
                                position={[-0.27, -0.20, 0.02]}
                                width={0.26}
                                color="#16a34a"
                                hoverColor="#22c55e"
                                onClick={() => onRestartPractice?.()}
                            />
                            <VRButton3D
                                label="EXIT VR"
                                position={[0.02, -0.20, 0.02]}
                                width={0.24}
                                color="#2563eb"
                                hoverColor="#3b82f6"
                                onClick={onExitVR}
                            />
                            <VRButton3D
                                label="MAIN MENU"
                                position={[0.30, -0.20, 0.02]}
                                width={0.24}
                                color="#3f3f46"
                                hoverColor="#52525b"
                                onClick={onLeaveMatch}
                            />
                        </>
                    ) : (
                        <VRButton3D
                            label="EXIT VR & CONTINUE"
                            position={[0, -0.20, 0.02]}
                            width={0.52}
                            color="#2563eb"
                            hoverColor="#3b82f6"
                            onClick={onExitVR}
                        />
                    )}
                </group>
            )}

            {/* 6. Interactive 3D VR Menu (toggled by B/Y or Scoreboard button) */}
            {isMenuOpen && phase !== "finished" && (
                <group position={[0, 0.50, 0.34]}>
                    <mesh>
                        <boxGeometry args={[0.96, isPractice ? 0.68 : 0.56, 0.025]} />
                        <meshBasicMaterial color="#0f0f17" />
                    </mesh>
                    <mesh position={[0, 0, -0.008]}>
                        <boxGeometry args={[1.0, isPractice ? 0.72 : 0.60, 0.01]} />
                        <meshBasicMaterial color="#7c3aed" />
                    </mesh>

                    <Text position={[0, isPractice ? 0.27 : 0.21, 0.02]} fontSize={0.052} color="#f4f4f5" anchorX="center" anchorY="middle">
                        VR MENU
                    </Text>

                    {/* Hand Preference Row */}
                    <Text position={[-0.26, isPractice ? 0.16 : 0.10, 0.02]} fontSize={0.034} color="#a1a1aa" anchorX="center" anchorY="middle">
                        ACTIVE HAND
                    </Text>
                    <VRButton3D
                        label={vrHand === "right" ? "RIGHT HAND" : "LEFT HAND"}
                        position={[0.16, isPractice ? 0.16 : 0.10, 0.02]}
                        width={0.38}
                        color="#1d4ed8"
                        hoverColor="#2563eb"
                        onClick={onToggleHand}
                    />

                    {/* Table Height Row */}
                    <Text position={[-0.28, isPractice ? 0.04 : -0.02, 0.02]} fontSize={0.032} color="#a1a1aa" anchorX="center" anchorY="middle">
                        {`HEIGHT (${heightLabel})`}
                    </Text>
                    <VRButton3D
                        label="-"
                        position={[0.02, isPractice ? 0.04 : -0.02, 0.02]}
                        width={0.11}
                        onClick={() => onAdjustHeight(-0.05)}
                    />
                    <VRButton3D
                        label="RESET"
                        position={[0.17, isPractice ? 0.04 : -0.02, 0.02]}
                        width={0.15}
                        fontSize={0.026}
                        onClick={onResetHeight}
                    />
                    <VRButton3D
                        label="+"
                        position={[0.32, isPractice ? 0.04 : -0.02, 0.02]}
                        width={0.11}
                        onClick={() => onAdjustHeight(0.05)}
                    />

                    {/* Practice-only Difficulty & Restart Row */}
                    {isPractice && (
                        <>
                            <VRButton3D
                                label="EASY"
                                position={[-0.30, -0.09, 0.02]}
                                width={0.19}
                                active={aiDifficulty === "easy"}
                                onClick={() => onChangeDifficulty?.("easy")}
                            />
                            <VRButton3D
                                label="MEDIUM"
                                position={[-0.08, -0.09, 0.02]}
                                width={0.21}
                                active={aiDifficulty === "medium"}
                                onClick={() => onChangeDifficulty?.("medium")}
                            />
                            <VRButton3D
                                label="HARD"
                                position={[0.14, -0.09, 0.02]}
                                width={0.19}
                                active={aiDifficulty === "hard"}
                                onClick={() => onChangeDifficulty?.("hard")}
                            />
                            <VRButton3D
                                label="RESTART"
                                position={[0.35, -0.09, 0.02]}
                                width={0.19}
                                fontSize={0.026}
                                color="#0f766e"
                                hoverColor="#14b8a6"
                                onClick={() => onRestartPractice?.()}
                            />
                        </>
                    )}

                    {/* Bottom Action Buttons */}
                    <VRButton3D
                        label="RESUME"
                        position={[-0.29, isPractice ? -0.23 : -0.18, 0.02]}
                        width={0.25}
                        color="#16a34a"
                        hoverColor="#22c55e"
                        onClick={onToggleMenu}
                    />
                    <VRButton3D
                        label="EXIT VR"
                        position={[0, isPractice ? -0.23 : -0.18, 0.02]}
                        width={0.25}
                        color="#2563eb"
                        hoverColor="#3b82f6"
                        onClick={onExitVR}
                    />
                    <VRButton3D
                        label={isPractice || role === "spectator" ? "LEAVE" : "FORFEIT"}
                        position={[0.29, isPractice ? -0.23 : -0.18, 0.02]}
                        width={0.25}
                        color="#dc2626"
                        hoverColor="#ef4444"
                        onClick={onLeaveMatch}
                    />
                </group>
            )}
        </group>
    );
}
