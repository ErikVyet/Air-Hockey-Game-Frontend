import { Box, Button, Stack, Typography } from "@mui/material";
import { FONT_FAMILY, TEXT_COLOR } from "../../constants/style";
import { grey } from "@mui/material/colors";
import { motion } from "motion/react";
import { useContext, type SyntheticEvent } from "react";
import { SettingContext } from "../../contexts/SettingContext";
import { MenuContext } from "../../contexts/MenuContext";
import { MenuAction } from "../../enums/MenuAction";
import { CustomSlider, CustomSwitch } from "../common/CustomInput";
import FadeScrollArea from "../common/FadeScrollArea";
import { soundEngine } from "../../utils/sound";
import useViewport from "../../hooks/useViewport";
import { clampVRHeightOffset } from "../../utils/vr";

export default function Setting() {
    const settingContext = useContext(SettingContext);
    const menuContext = useContext(MenuContext);
    const viewport = useViewport();

    if (!settingContext || !menuContext) return null;

    const {
        masterVolume,
        setMasterVolume,
        fps,
        setFps,
        fullScreen,
        setFullScreen,
        touchOffset,
        setTouchOffset,
        vrHand,
        setVrHand,
        vrHeightOffset,
        setVrHeightOffset,
    } = settingContext;
    const { setMenuAction } = menuContext;

    const handleMasterVolumeChange = (_event: Event, value: number | number[], _activeThumb: number) =>
        setMasterVolume(value as number);
    const handleMasterVolumeChangeCommitted = (_event: SyntheticEvent | Event, value: number | number[]) => {
        const numeric = value as number;
        localStorage.setItem("master-volume", numeric.toString());
        soundEngine.playCollision("striker", 0.65, numeric);
    };
    const handleFpsChange = (_event: Event, value: number | number[], _activeThumb: number) =>
        setFps(value as number);
    const handleFpsChangeCommitted = (_event: SyntheticEvent | Event, value: number | number[]) =>
        localStorage.setItem("fps", value.toString());
    const handleFullScreenChange = () => setFullScreen((prev) => !prev);
    const handleTouchOffsetChange = () => {
        setTouchOffset((prev) => {
            const next = !prev;
            localStorage.setItem("touch-offset", String(next));
            return next;
        });
    };
    const handleVrHandChange = () => {
        setVrHand((prev) => {
            const next = prev === "right" ? "left" : "right";
            localStorage.setItem("vr-hand", next);
            return next;
        });
    };
    const handleVrHeightChange = (_event: Event, value: number | number[], _activeThumb: number) => {
        const meters = clampVRHeightOffset((value as number) / 100);
        setVrHeightOffset(meters);
    };
    const handleVrHeightCommitted = (_event: SyntheticEvent | Event, value: number | number[]) => {
        const meters = clampVRHeightOffset((value as number) / 100);
        localStorage.setItem("vr-height-offset", String(meters));
    };
    const handleBackClick = () => setMenuAction(MenuAction.ORIGINAL);

    return (
        <Box className="w-full h-dvh flex items-center justify-center lg:justify-start pl-7 pr-6 py-6 sm:p-8 lg:py-10 lg:px-12 overflow-hidden">
            <Stack
                className="w-full max-w-md lg:w-sm lg:max-w-none max-h-[88dvh] lg:max-h-[calc(100dvh-5rem)] pl-5 pr-4 py-5 sm:p-7 lg:p-0 bg-zinc-900/80 backdrop-blur-xs outline-3 outline-zinc-800 rounded-xl lg:bg-transparent lg:backdrop-blur-none lg:outline-none lg:rounded-none overflow-hidden"
                spacing={viewport.isCompactLayout ? 2 : 3}
                sx={{ boxShadow: viewport.isCompactLayout ? `-8px 8px 0 ${grey[800]}` : "none" }}
                component={motion.div}
                initial={{ opacity: 0, x: -40 }}
                whileInView={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.3 }}
            >
                {/* Fixed Header */}
                <Typography className={`shrink-0 pl-2 ${FONT_FAMILY} ${TEXT_COLOR} text-2xl! sm:text-3xl! uppercase`}>
                    Setting
                </Typography>

                {/* Scrollable Middle Area (hidden scrollbar + dynamic top/bottom fade) */}
                <FadeScrollArea fadeSize={36}>
                    <Stack className="w-full justify-center items-center pb-3" spacing={viewport.isCompactLayout ? 2.5 : 3}>
                        <CustomSlider
                            value={masterVolume}
                            range={[0, 100]}
                            color={"yellow"}
                            label={"Master Volume"}
                            onChange={handleMasterVolumeChange}
                            onChangeCommitted={handleMasterVolumeChangeCommitted}
                        />
                        <CustomSlider
                            value={fps}
                            range={[30, 120]}
                            color={"yellow"}
                            label={"Input Sync (Hz)"}
                            onChange={handleFpsChange}
                            onChangeCommitted={handleFpsChangeCommitted}
                        />
                        <CustomSlider
                            value={Math.round(vrHeightOffset * 100)}
                            range={[-25, 25]}
                            color={"yellow"}
                            label={"VR Table Height (cm)"}
                            onChange={handleVrHeightChange}
                            onChangeCommitted={handleVrHeightCommitted}
                        />
                        <CustomSwitch
                            checked={vrHand === "right"}
                            onText="Right"
                            offText="Left"
                            color={"yellow"}
                            label={"VR Hand"}
                            onChange={handleVrHandChange}
                        />
                        <CustomSwitch checked={touchOffset} color={"yellow"} label={"Touch Offset"} onChange={handleTouchOffsetChange} />
                        <CustomSwitch checked={fullScreen} color={"yellow"} label={"Fullscreen"} onChange={handleFullScreenChange} />
                    </Stack>
                </FadeScrollArea>

                {/* Fixed Footer Action */}
                <Box className="shrink-0 pl-2 pb-1.5 pt-0.5">
                    <Button
                        className="w-fit! px-7! sm:px-8! py-2! min-h-11 font-orbitron! text-base! sm:text-lg! bg-zinc-900! outline-3! outline-zinc-600! whitespace-nowrap!"
                        variant={"contained"}
                        sx={{ boxShadow: `-6px 6px 0 ${grey[700]}` }}
                        disableRipple
                        onClick={handleBackClick}
                    >
                        Back
                    </Button>
                </Box>
            </Stack>
        </Box>
    );
}
