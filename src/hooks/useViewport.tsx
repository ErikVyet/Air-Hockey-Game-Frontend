import { useEffect, useState } from "react";

export interface ViewportInfo {
    width: number;
    height: number;
    aspect: number;
    isMobile: boolean;
    isTablet: boolean;
    isDesktop: boolean;
    isCompactLayout: boolean;
    isLandscape: boolean;
    isPhoneLandscape: boolean;
    isTabletLandscape: boolean;
    isTouchDevice: boolean;
}

function readViewport(): ViewportInfo {
    if (typeof window === "undefined") {
        return {
            width: 1280,
            height: 720,
            aspect: 16 / 9,
            isMobile: false,
            isTablet: false,
            isDesktop: true,
            isCompactLayout: false,
            isLandscape: true,
            isPhoneLandscape: false,
            isTabletLandscape: false,
            isTouchDevice: false,
        };
    }

    const width = window.innerWidth;
    const height = window.innerHeight;
    const aspect = width / Math.max(height, 1);
    const isLandscape = width > height;
    const isPhoneLandscape = isLandscape && height < 500;
    const isTouchDevice =
        window.matchMedia?.("(pointer: coarse)")?.matches ||
        (typeof navigator !== "undefined" && navigator.maxTouchPoints > 0);
    const isMobile = width < 640 || isPhoneLandscape;
    const isDesktop = width >= 1024 && !isPhoneLandscape && !(isTouchDevice && width < 1280);
    const isTablet = !isMobile && !isDesktop;
    const isTabletLandscape = isTablet && isLandscape && width >= 768;

    return {
        width,
        height,
        aspect,
        isMobile,
        isTablet,
        isDesktop,
        isCompactLayout: !isDesktop,
        isLandscape,
        isPhoneLandscape,
        isTabletLandscape,
        isTouchDevice,
    };
}

export default function useViewport(): ViewportInfo {
    const [viewport, setViewport] = useState<ViewportInfo>(readViewport);

    useEffect(() => {
        const handleUpdate = () => setViewport(readViewport());
        window.addEventListener("resize", handleUpdate, { passive: true });
        window.addEventListener("orientationchange", handleUpdate, { passive: true });
        return () => {
            window.removeEventListener("resize", handleUpdate);
            window.removeEventListener("orientationchange", handleUpdate);
        };
    }, []);

    return viewport;
}
