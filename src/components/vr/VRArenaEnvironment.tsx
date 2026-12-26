import { useXR } from "@react-three/xr";
import { VR_FLOOR_WORLD_Y } from "../../utils/vr";

/**
 * Lightweight neon arcade environment rendered exclusively inside WebXR VR sessions.
 * Keeps triangle & shader cost ultra-low to sustain 72-90fps on Meta Quest 3.
 */
export default function VRArenaEnvironment() {
    const isVR = useXR((state) => state.mode === "immersive-vr");
    if (!isVR) return null;

    const floorY = VR_FLOOR_WORLD_Y;
    const wallY = floorY + 1.4;

    return (
        <group name="vr-arena-environment">
            {/* Dark arcade floor plane */}
            <mesh position={[0, floorY, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[12, 12]} />
                <meshStandardMaterial color="#09090f" roughness={0.85} metalness={0.15} />
            </mesh>

            {/* Subtle glowing floor grid for strong spatial grounding */}
            <gridHelper args={[12, 24, "#7c3aed", "#1e1b4b"]} position={[0, floorY + 0.002, 0]} />

            {/* Neon perimeter trim strips on the floor */}
            <mesh position={[0, floorY + 0.006, 3.2]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[6.4, 0.04]} />
                <meshBasicMaterial color="#ef4444" />
            </mesh>
            <mesh position={[0, floorY + 0.006, -3.2]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[6.4, 0.04]} />
                <meshBasicMaterial color="#3b82f6" />
            </mesh>
            <mesh position={[-3.2, floorY + 0.006, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 2]}>
                <planeGeometry args={[6.4, 0.04]} />
                <meshBasicMaterial color="#9333ea" />
            </mesh>
            <mesh position={[3.2, floorY + 0.006, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 2]}>
                <planeGeometry args={[6.4, 0.04]} />
                <meshBasicMaterial color="#9333ea" />
            </mesh>

            {/* Four minimalist corner neon pillars */}
            {[
                [-3.2, -3.2, "#3b82f6"],
                [3.2, -3.2, "#3b82f6"],
                [-3.2, 3.2, "#ef4444"],
                [3.2, 3.2, "#ef4444"],
            ].map(([x, z, accent], idx) => (
                <group key={idx} position={[x as number, wallY, z as number]}>
                    <mesh>
                        <boxGeometry args={[0.16, 2.8, 0.16]} />
                        <meshStandardMaterial color="#141422" roughness={0.7} metalness={0.3} />
                    </mesh>
                    <mesh position={[0, 0, 0]}>
                        <boxGeometry args={[0.175, 2.7, 0.03]} />
                        <meshBasicMaterial color={accent as string} />
                    </mesh>
                </group>
            ))}

            {/* Overhead neon arena light canopy */}
            <group position={[0, 1.55, 0]}>
                <mesh>
                    <boxGeometry args={[1.15, 0.05, 2.15]} />
                    <meshStandardMaterial color="#181828" roughness={0.6} metalness={0.4} />
                </mesh>
                <mesh position={[0, -0.028, 0]} rotation={[Math.PI / 2, 0, 0]}>
                    <planeGeometry args={[0.92, 1.9]} />
                    <meshBasicMaterial color="#e0e7ff" />
                </mesh>
            </group>
        </group>
    );
}
