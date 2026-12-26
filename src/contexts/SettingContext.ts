import type { XRStore } from "@react-three/xr";
import { createContext, type Dispatch, type SetStateAction } from "react";

export const SettingContext = createContext<{
    masterVolume: number;
    setMasterVolume: Dispatch<SetStateAction<number>>;
    fps: number;
    setFps: Dispatch<SetStateAction<number>>;
    fullScreen: boolean;
    setFullScreen: Dispatch<SetStateAction<boolean>>;
    touchOffset: boolean;
    setTouchOffset: Dispatch<SetStateAction<boolean>>;
    vrMode: boolean;
    setVrMode: Dispatch<SetStateAction<boolean>>;
    arMode: boolean;
    setArMode: Dispatch<SetStateAction<boolean>>;
    store: XRStore;
} | null>(null);
