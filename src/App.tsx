import { createBrowserRouter, createRoutesFromElements, Route, RouterProvider } from "react-router-dom";
import MenuLayout from "./layouts/MenuLayout";
import MenuView from "./views/MenuView";
import { useEffect, useMemo, useRef, useState } from "react";
import { SettingContext } from "./contexts/SettingContext";
import SessionView from "./views/SessionView";
import { SessionContext } from "./contexts/SessionContext";
import type { Room } from "@colyseus/sdk";
import type { IGameState } from "./interfaces/IGameState";
import { GameLayout } from "./layouts/GameLayout";
import GameView from "./views/GameView";
import ResultView from "./views/ResultView";
import PracticeView from "./views/PracticeView";
import { clampVRHeightOffset, xrStore, type VRHandPreference } from "./utils/vr";
import { soundEngine } from "./utils/sound";

export default function App() {
    const [masterVolume, setMasterVolume] = useState(() => {
        const stored = localStorage.getItem("master-volume") ?? localStorage.getItem("master-volumn");
        const value = Number(stored);
        if (!stored || Number.isNaN(value)) {
            localStorage.setItem("master-volume", "100");
            return 100;
        }
        return Math.max(0, Math.min(100, value));
    });

    const [fps, setFps] = useState(() => {
        const stored = localStorage.getItem("fps");
        const value = Number(stored);
        if (!stored || Number.isNaN(value)) {
            localStorage.setItem("fps", "60");
            return 60;
        }
        return Math.max(30, Math.min(120, value));
    });

    const [fullScreen, setFullScreen] = useState(() => Boolean(document.fullscreenElement));
    const [touchOffset, setTouchOffset] = useState(() => {
        const stored = localStorage.getItem("touch-offset");
        if (stored === null) {
            localStorage.setItem("touch-offset", "true");
            return true;
        }
        return stored === "true";
    });

    const [vrHand, setVrHand] = useState<VRHandPreference>(() => {
        const stored = localStorage.getItem("vr-hand");
        return stored === "left" ? "left" : "right";
    });

    const [vrHeightOffset, setVrHeightOffset] = useState(() => {
        const stored = Number(localStorage.getItem("vr-height-offset"));
        return Number.isFinite(stored) ? clampVRHeightOffset(stored) : 0;
    });

    const [vrMode, setVrMode] = useState(false);
    const [arMode, setArMode] = useState(false);
    const [activeSession, setActiveSession] = useState<Room<IGameState> | null>(null);
    const masterVolumeRef = useRef(masterVolume);

    useEffect(() => {
        masterVolumeRef.current = masterVolume;
    }, [masterVolume]);

    // Preload static WAV audio assets and wire tactile UI click sound globally for interactive buttons
    useEffect(() => {
        soundEngine.preload();

        const handleGlobalClick = (event: MouseEvent) => {
            const target = event.target as HTMLElement | null;
            if (!target) return;
            const interactive = target.closest("button, [role='button'], [role='switch']") as HTMLButtonElement | null;
            if (interactive && !interactive.disabled) {
                soundEngine.unlock();
                soundEngine.playUIClick(masterVolumeRef.current);
            }
        };

        document.addEventListener("click", handleGlobalClick, true);
        return () => document.removeEventListener("click", handleGlobalClick, true);
    }, []);

    // Sync fullscreen state safely without crashing on initial mount or browser Esc exit
    useEffect(() => {
        const handleFullscreenChange = () => {
            setFullScreen(Boolean(document.fullscreenElement));
        };
        document.addEventListener("fullscreenchange", handleFullscreenChange);
        return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
    }, []);

    useEffect(() => {
        if (fullScreen && !document.fullscreenElement) {
            document.documentElement.requestFullscreen?.().catch(() => {
                setFullScreen(false);
            });
        } else if (!fullScreen && document.fullscreenElement) {
            document.exitFullscreen?.().catch(() => {});
        }
    }, [fullScreen]);

    // Keep vrMode state synchronized with the actual WebXR session lifecycle
    useEffect(() => {
        const syncXRState = () => {
            const mode = xrStore.getState().mode;
            setVrMode(mode === "immersive-vr");
            setArMode(mode === "immersive-ar");
        };
        const unsubStore = xrStore.subscribe(syncXRState);
        const unsubEnd = xrStore.onSessionEnd(syncXRState);
        return () => {
            unsubStore();
            unsubEnd();
        };
    }, []);

    const browserRouter = useMemo(
        () =>
            createBrowserRouter(
                createRoutesFromElements(
                    <Route>
                        <Route element={<MenuLayout />}>
                            <Route index element={<MenuView />} />
                            <Route path={"session/:reconnectionToken"} element={<SessionView />} />
                        </Route>
                        <Route path={"practice"} element={<PracticeView />} />
                        <Route element={<GameLayout />}>
                            <Route path={"game/:reconnectionToken"} element={<GameView />} />
                            <Route path={"game/result"} element={<ResultView />} />
                        </Route>
                    </Route>
                )
            ),
        []
    );

    return (
        <SessionContext.Provider value={{ activeSession, setActiveSession }}>
            <SettingContext.Provider
                value={{
                    masterVolume,
                    setMasterVolume,
                    fps,
                    setFps,
                    fullScreen,
                    setFullScreen,
                    touchOffset,
                    setTouchOffset,
                    vrMode,
                    setVrMode,
                    vrHand,
                    setVrHand,
                    vrHeightOffset,
                    setVrHeightOffset,
                    arMode,
                    setArMode,
                    store: xrStore,
                }}
            >
                <RouterProvider router={browserRouter} />
            </SettingContext.Provider>
        </SessionContext.Provider>
    );
}
