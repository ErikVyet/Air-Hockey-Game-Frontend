import type { XRStore } from "@react-three/xr";
import { createContext, type Dispatch, type SetStateAction } from "react";
import type { VRHandPreference } from "../utils/vr";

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
    vrHand: VRHandPreference;
    setVrHand: Dispatch<SetStateAction<VRHandPreference>>;
    vrHeightOffset: number;
    setVrHeightOffset: Dispatch<SetStateAction<number>>;
    arMode: boolean;
    setArMode: Dispatch<SetStateAction<boolean>>;
    store: XRStore;
} | null>(null);
