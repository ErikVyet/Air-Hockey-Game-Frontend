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
};

export default function HockeyTable({ surfaceRef }: HockeyTableProps) {
    return (
        <group position={[0, -0.082, 0]}>
            <group>
                <HockeyTableSurface ref={surfaceRef} />
                <HockeyTableWall />
                {/* Subtle center line & goal crease markings */}
                <mesh position={[0, 0.0505, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <planeGeometry args={[0.96, 0.012]} />
                    <meshBasicMaterial color={"#dc2626"} opacity={0.65} transparent />
                </mesh>
                <mesh position={[0, 0.0506, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <ringGeometry args={[0.14, 0.152, 48]} />
                    <meshBasicMaterial color={"#dc2626"} opacity={0.55} transparent />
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
        </group>
    );
}
