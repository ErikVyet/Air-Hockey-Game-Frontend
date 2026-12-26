import { Container } from "@mui/material";
import { Canvas } from "@react-three/fiber";
import { Outlet } from "react-router-dom";
import { CameraControls, CameraControlsImpl, Loader, useProgress } from "@react-three/drei";
import { FixedGameScene } from "../components/common/GameScene";
import { useEffect, useRef, useState } from "react";
import { MenuAction } from "../enums/MenuAction";
import { MenuContext } from "../contexts/MenuContext";
import { CAMERA_TRANSITION_DURATION, DEFAULT_CAMERA_POSITION } from "../constants/scene";
import { SessionViewport } from "../enums/SessionViewport";
import useViewport from "../hooks/useViewport";
import { getMenuCameraPose } from "../utils/camera";

export default function MenuLayout() {
    const { active } = useProgress();
    const viewport = useViewport();

    const cameraControlsRef = useRef<CameraControlsImpl | null>(null);

    const [menuAction, setMenuAction] = useState<MenuAction>(MenuAction.ORIGINAL);
    const [sessionViewport, setSessionViewport] = useState<SessionViewport>(SessionViewport.NONE);

    useEffect(() => {
        const delay = sessionViewport !== SessionViewport.NONE ? 250 : 0;
        const timeout = setTimeout(() => {
            const cameraControls = cameraControlsRef.current;
            if (!cameraControls) return;

            const pose = getMenuCameraPose(menuAction, sessionViewport, viewport);
            cameraControls.setLookAt(
                pose.position[0],
                pose.position[1],
                pose.position[2],
                pose.target[0],
                pose.target[1],
                pose.target[2],
                true
            );
        }, delay);

        return () => clearTimeout(timeout);
    }, [menuAction, sessionViewport, viewport]);

    return (
        <Container
            className="relative h-dvh min-h-dvh w-full overflow-hidden flex flex-col justify-center items-center safe-viewport"
            maxWidth={false}
            disableGutters
        >
            {active ? (
                <Loader
                    containerStyles={{ background: "#0f172a" }}
                    innerStyles={{ width: "min(300px, 80vw)" }}
                    barStyles={{ background: "#9333ea" }}
                    dataInterpolation={(progress) => `Loading Hockey Arena ${progress.toFixed(0)}%`}
                />
            ) : (
                <MenuContext.Provider value={{ menuAction, setMenuAction, sessionViewport, setSessionViewport }}>
                    <Canvas
                        className="fixed! -z-10 inset-0 size-full pointer-events-none lg:pointer-events-auto"
                        camera={{ position: DEFAULT_CAMERA_POSITION, fov: 50 }}
                        shadows
                    >
                        <ambientLight position={[1, 1, 1]} intensity={2} />
                        <CameraControls
                            ref={cameraControlsRef}
                            smoothTime={CAMERA_TRANSITION_DURATION}
                            enabled={!viewport.isTouchDevice}
                        />
                        <FixedGameScene />
                    </Canvas>
                    <Outlet />
                </MenuContext.Provider>
            )}
        </Container>
    );
}
