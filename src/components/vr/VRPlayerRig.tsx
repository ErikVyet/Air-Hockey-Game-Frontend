import { XROrigin } from "@react-three/xr";
import type { PlayerSide } from "../../physics/types";
import { getVROriginPose } from "../../utils/vr";

type VRPlayerRigProps = {
    role: "player" | "spectator";
    side: PlayerSide | "";
    heightOffset: number;
};

/**
 * Positions the WebXR floor origin so the player naturally stands (or sits with height offset)
 * at waist level behind their assigned goal without altering 2D physics coordinates.
 */
export default function VRPlayerRig({ role, side, heightOffset }: VRPlayerRigProps) {
    const pose = getVROriginPose(role, side, heightOffset);
    return <XROrigin position={pose.position} rotation={pose.rotation} />;
}
