import type { Ref } from "react";
import type { Mesh } from "three";
import { PUCK_INITIAL_POSITION } from "../../constants/scene";

type PuckProps = {
    position?: [number, number, number];
    ref?: Ref<Mesh>;
};

export default function Puck({ ref, position = PUCK_INITIAL_POSITION }: PuckProps) {
    return (
        <mesh ref={ref} position={position} castShadow receiveShadow>
            <cylinderGeometry args={[0.05, 0.05, 0.02, 32]} />
            <meshStandardMaterial color="#1a1a1a" roughness={0.3} metalness={0.8} />
        </mesh>
    );
}
