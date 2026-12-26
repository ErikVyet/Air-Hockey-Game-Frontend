import { Box } from "@mui/material";
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref } from "react";

type FadeScrollAreaProps = {
    children: ReactNode;
    className?: string;
    fadeSize?: number;
    scrollRef?: Ref<HTMLDivElement | null>;
};

/**
 * Vertically scrollable container with hidden scrollbars and dynamic CSS mask-image edge fades.
 * Automatically reveals top/bottom fading backdrops only on edges that have scrollable content,
 * blending seamlessly over both 3D canvases and translucent cards.
 */
export default function FadeScrollArea({
    children,
    className = "pl-2 pr-1.5 py-2",
    fadeSize = 36,
    scrollRef,
}: FadeScrollAreaProps) {
    const internalRef = useRef<HTMLDivElement | null>(null);
    const [fadeEdges, setFadeEdges] = useState({ top: false, bottom: false });

    useImperativeHandle<HTMLDivElement | null, HTMLDivElement | null>(scrollRef, () => internalRef.current, []);

    const syncFadeState = useCallback(() => {
        const el = internalRef.current;
        if (!el) return;

        const hasOverflow = el.scrollHeight - el.clientHeight > 2;
        const top = hasOverflow && el.scrollTop > 2;
        const bottom = hasOverflow && el.scrollTop + el.clientHeight < el.scrollHeight - 2;

        setFadeEdges((prev) => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }));
    }, []);

    useEffect(() => {
        const el = internalRef.current;
        if (!el) return;

        const rafId = requestAnimationFrame(syncFadeState);

        const resizeObserver = new ResizeObserver(syncFadeState);
        resizeObserver.observe(el);
        if (el.firstElementChild) {
            resizeObserver.observe(el.firstElementChild);
        }

        window.addEventListener("resize", syncFadeState, { passive: true });
        return () => {
            cancelAnimationFrame(rafId);
            resizeObserver.disconnect();
            window.removeEventListener("resize", syncFadeState);
        };
    }, [syncFadeState]);

    const maskImage = useMemo(() => {
        if (fadeEdges.top && fadeEdges.bottom) {
            return `linear-gradient(to bottom, transparent 0px, black ${fadeSize}px, black calc(100% - ${fadeSize}px), transparent 100%)`;
        }
        if (fadeEdges.top) {
            return `linear-gradient(to bottom, transparent 0px, black ${fadeSize}px, black 100%)`;
        }
        if (fadeEdges.bottom) {
            return `linear-gradient(to bottom, black 0px, black calc(100% - ${fadeSize}px), transparent 100%)`;
        }
        return undefined;
    }, [fadeEdges.bottom, fadeEdges.top, fadeSize]);

    return (
        <Box
            ref={internalRef}
            onScroll={syncFadeState}
            className={`w-full min-h-0 flex-auto overflow-y-auto overflow-x-hidden touch-pan-y no-scrollbar ${className}`}
            style={
                maskImage
                    ? {
                          maskImage,
                          WebkitMaskImage: maskImage,
                      }
                    : undefined
            }
        >
            {children}
        </Box>
    );
}
