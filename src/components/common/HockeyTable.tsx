import { purple } from "@mui/material/colors";
import { useMemo, type Ref } from "react";
import { ExtrudeGeometry, Mesh, Path, Shape, type ExtrudeGeometryOptions } from "three";
import { BLUE_GOAL, RED_GOAL } from "../../constants/scene";

type HockeyTableSurfaceProps = {
    ref?: Ref<Mesh>;
};

function HockeyTableSurface({ ref }: HockeyTableSurfaceProps) {
    return (
        <mesh ref={ref} receiveShadow>
            <boxGeometry args={[1, 0.1, 2]} />
            <meshStandardMaterial color={"white"} />
        </mesh>
    );
}

function HockeyTableWall({
    surfaceWidth = 1,
    surfaceLength = 2,
    wallThickness = 0.1,
    wallHeight = 0.2,
    cornerRadius = 0.15,
    goalWidth = 0.45,
}) {
    const { geometry } = useMemo(() => {
        const shape = new Shape();

        // Outer boundary math
        const outerW = surfaceWidth / 2 + wallThickness;
        const outerL = surfaceLength / 2 + wallThickness;
        const outerR = cornerRadius + wallThickness;

        // Inner playfield boundary math
        const innerW = surfaceWidth / 2;
        const innerL = surfaceLength / 2;
        const innerR = cornerRadius;
        const halfGoal = goalWidth / 2;

        // --- Outer Boundary (Clockwise) ---
        shape.moveTo(-outerW + outerR, -outerL);
        shape.lineTo(outerW - outerR, -outerL);
        shape.absarc(outerW - outerR, -outerL + outerR, outerR, -Math.PI / 2, 0, false);
        shape.lineTo(outerW, outerL - outerR);
        shape.absarc(outerW - outerR, outerL - outerR, outerR, 0, Math.PI / 2, false);
        shape.lineTo(-outerW + outerR, outerL);
        shape.absarc(-outerW + outerR, outerL - outerR, outerR, Math.PI / 2, Math.PI, false);
        shape.lineTo(-outerW, -outerL + outerR);
        shape.absarc(-outerW + outerR, -outerL + outerR, outerR, Math.PI, -Math.PI / 2, false);

        // --- Inner Boundary Cutout with Goal Openings (Counter-Clockwise) ---
        const hole = new Path();

        // Bottom Wall (-Z) with Goal Gap
        hole.moveTo(-halfGoal, -innerL);
        hole.lineTo(-innerW + innerR, -innerL);
        hole.absarc(-innerW + innerR, -innerL + innerR, innerR, -Math.PI / 2, Math.PI, true);

        // Left Wall (-X)
        hole.lineTo(-innerW, innerL - innerR);
        hole.absarc(-innerW + innerR, innerL - innerR, innerR, Math.PI, Math.PI / 2, true);

        // Top Wall (+Z) with Goal Gap
        hole.lineTo(-halfGoal, innerL);
        hole.lineTo(-halfGoal, innerL + wallThickness);
        hole.lineTo(halfGoal, innerL + wallThickness);
        hole.lineTo(halfGoal, innerL);
        hole.lineTo(innerW - innerR, innerL);
        hole.absarc(innerW - innerR, innerL - innerR, innerR, Math.PI / 2, 0, true);

        // Right Wall (+X)
        hole.lineTo(innerW, -innerL + innerR);
        hole.absarc(innerW - innerR, -innerL + innerR, innerR, 0, -Math.PI / 2, true);

        // Complete Bottom Goal Cutout
        hole.lineTo(halfGoal, -innerL);
        hole.lineTo(halfGoal, -innerL - wallThickness);
        hole.lineTo(-halfGoal, -innerL - wallThickness);
        hole.lineTo(-halfGoal, -innerL);

        shape.holes.push(hole);

        const extrudeSettings: ExtrudeGeometryOptions = {
            depth: wallHeight,
            bevelEnabled: true,
            bevelThickness: 0.02,
            bevelSize: 0.02,
            bevelSegments: 2,
            curveSegments: 24,
        };

        const geo = new ExtrudeGeometry(shape, extrudeSettings);
        return { geometry: geo };
    }, [surfaceWidth, surfaceLength, wallThickness, wallHeight, cornerRadius, goalWidth]);

    return (
        <group>
            <mesh position={[0, wallHeight - 0.026, 1.035]}>
                <boxGeometry args={[goalWidth, wallHeight - 0.17, wallThickness]} />
                <meshStandardMaterial color={"white"} roughness={0.1} metalness={0.2} />
            </mesh>
            <mesh geometry={geometry} position={[0, -0.031, 0]} rotation={[-Math.PI / 2, 0, 0]} castShadow receiveShadow>
                <meshStandardMaterial color={purple.A700} roughness={0.1} metalness={0.2} />
            </mesh>
            <mesh position={[0, wallHeight - 0.026, -1.035]}>
                <boxGeometry args={[goalWidth, wallHeight - 0.17, wallThickness]} />
                <meshStandardMaterial color={"white"} roughness={0.1} metalness={0.2} />
            </mesh>
        </group>
    );
}

type HockeyTableProps = {
    surfaceRef?: Ref<Mesh>;
    showLegs?: boolean;
};

export default function HockeyTable({ surfaceRef, showLegs = false }: HockeyTableProps) {
    return (
        <group position={[0, -0.082, 0]}>
            <group>
                <HockeyTableSurface ref={surfaceRef} />
                <HockeyTableWall />
                {/* Subtle center line & goal crease markings */}
                <mesh position={[0, 0.0505, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <planeGeometry args={[0.96, 0.012]} />
                    <meshBasicMaterial color={"#18181b"} opacity={0.85} transparent />
                </mesh>
                <mesh position={[0, 0.0506, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <ringGeometry args={[0.14, 0.152, 48]} />
                    <meshBasicMaterial color={"#18181b"} opacity={0.8} transparent />
                </mesh>
                <mesh position={[0, 0.0505, 0.98]} rotation={[-Math.PI / 2, 0, 0]}>
                    <ringGeometry args={[0.20, 0.212, 32, 1, 0, Math.PI]} />
                    <meshBasicMaterial color={"#ef4444"} opacity={0.45} transparent />
                </mesh>
                <mesh position={[0, 0.0505, -0.98]} rotation={[-Math.PI / 2, 0, 0]}>
                    <ringGeometry args={[0.20, 0.212, 32, 1, Math.PI, Math.PI]} />
                    <meshBasicMaterial color={"#3b82f6"} opacity={0.45} transparent />
                </mesh>
            </group>
            <mesh name={BLUE_GOAL} position={[0, 0.1, -1.04]}>
                <boxGeometry args={[0.41, 0.118, 0.08]} />
                <meshStandardMaterial color={"black"} />
            </mesh>
            <mesh name={RED_GOAL} position={[0, 0.1, 1.04]}>
                <boxGeometry args={[0.41, 0.118, 0.08]} />
                <meshStandardMaterial color={"black"} />
            </mesh>
            {showLegs && (
                <group name="hockey-table-legs">
                    {/* Under-table cabinet skirt */}
                    <mesh position={[0, -0.11, 0]}>
                        <boxGeometry args={[1.08, 0.14, 2.08]} />
                        <meshStandardMaterial color="#18181b" roughness={0.6} metalness={0.35} />
                    </mesh>
                    {/* Four sturdy arcade legs reaching VR floor (local y = -0.80 -> world -0.882) */}
                    {[
                        [-0.44, -0.88],
                        [0.44, -0.88],
                        [-0.44, 0.88],
                        [0.44, 0.88],
                    ].map(([lx, lz], idx) => (
                        <mesh key={idx} position={[lx, -0.49, lz]}>
                            <boxGeometry args={[0.1, 0.62, 0.1]} />
                            <meshStandardMaterial color="#27272a" roughness={0.5} metalness={0.5} />
                        </mesh>
                    ))}
                    {/* Lower stabilizer beam */}
                    <mesh position={[0, -0.68, 0]}>
                        <boxGeometry args={[0.82, 0.06, 1.66]} />
                        <meshStandardMaterial color="#1f1f27" roughness={0.6} metalness={0.4} />
                    </mesh>
                </group>
            )}
        </group>
    );
}
