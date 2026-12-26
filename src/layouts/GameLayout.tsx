import { Box, Container, Stack } from "@mui/material";
import { Loader, useProgress } from "@react-three/drei";
import { Outlet, useLocation } from "react-router-dom";
import ChatPanel from "../components/common/ChatPanel";
import GuidePanel from "../components/common/GuidePanel";
import Scoreboard from "../components/common/Scoreboard";
import useViewport from "../hooks/useViewport";

export function GameLayout() {
    const { active } = useProgress();
    const { pathname } = useLocation();
    const viewport = useViewport();
    const isResultPage = pathname.includes("result");

    return (
        <Container
            className="relative h-dvh min-h-dvh w-full overflow-hidden place-content-center place-items-center"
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
                <>
                    <Outlet />
                    {/* Desktop side panels remain unchanged; mobile & tablet use compact top HUD + drawer in GameView */}
                    {!isResultPage && viewport.isDesktop && (
                        <Stack
                            className="pointer-events-none fixed inset-0 z-20 w-full h-dvh justify-between"
                            direction={"row"}
                        >
                            <Box className="p-10 pointer-events-none">
                                <Scoreboard />
                                <GuidePanel />
                            </Box>
                            <Box className="h-full pointer-events-auto">
                                <ChatPanel />
                            </Box>
                        </Stack>
                    )}
                </>
            )}
        </Container>
    );
}
