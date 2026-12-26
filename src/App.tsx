import { createBrowserRouter, createRoutesFromElements, Route, RouterProvider } from "react-router-dom";
import MenuLayout from "./layouts/MenuLayout";
import MenuView from "./views/MenuView";
import { useEffect, useMemo, useState } from "react";
import { SettingContext } from "./contexts/SettingContext";
import SessionView from "./views/SessionView";
import { SessionContext } from "./contexts/SessionContext";
import type { Room } from "@colyseus/sdk";
import type { IGameState } from "./interfaces/IGameState";
import { GameLayout } from "./layouts/GameLayout";
import GameView from "./views/GameView";
import ResultView from "./views/ResultView";
import { createXRStore } from "@react-three/xr";

const store = createXRStore();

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
    const [vrMode, setVrMode] = useState(false);
    const [arMode, setArMode] = useState(false);
    const [activeSession, setActiveSession] = useState<Room<IGameState> | null>(null);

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

    useEffect(() => {
        if (!vrMode) return;
        const nav = navigator as Navigator & { xr?: unknown };
        const promise = nav.xr ? store.enterVR() : Promise.reject(new Error("WebXR unavailable"));
        promise.catch(() => {
            setVrMode(false);
        });
    }, [vrMode]);

    useEffect(() => {
        if (!arMode) return;
        const nav = navigator as Navigator & { xr?: unknown };
        const promise = nav.xr ? store.enterAR() : Promise.reject(new Error("WebXR unavailable"));
        promise.catch(() => {
            setArMode(false);
        });
    }, [arMode]);

    const browserRouter = useMemo(
        () =>
            createBrowserRouter(
                createRoutesFromElements(
                    <Route>
                        <Route element={<MenuLayout />}>
                            <Route index element={<MenuView />} />
                            <Route path={"session/:reconnectionToken"} element={<SessionView />} />
                        </Route>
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
                    arMode,
                    setArMode,
                    store,
                }}
            >
                <RouterProvider router={browserRouter} />
            </SettingContext.Provider>
        </SessionContext.Provider>
    );
}
