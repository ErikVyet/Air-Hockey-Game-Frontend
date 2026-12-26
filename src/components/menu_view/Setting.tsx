import { Box, Button, Stack, Typography } from "@mui/material";
import { FONT_FAMILY, TEXT_COLOR } from "../../constants/style";
import { grey } from "@mui/material/colors";
import { motion } from "motion/react";
import { useContext, type SyntheticEvent } from "react";
import { SettingContext } from "../../contexts/SettingContext";
import { MenuContext } from "../../contexts/MenuContext";
import { MenuAction } from "../../enums/MenuAction";
import { CustomSlider, CustomSwitch } from "../common/CustomInput";
import { soundEngine } from "../../utils/sound";
import useViewport from "../../hooks/useViewport";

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
        vrMode,
        setVrMode,
        arMode,
        setArMode,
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
    const handleVrModeChange = () => {
        setVrMode((prev) => {
            const next = !prev;
            if (next) setArMode(false);
            return next;
        });
    };
    const handleArModeChange = () => {
        setArMode((prev) => {
            const next = !prev;
            if (next) setVrMode(false);
            return next;
        });
    };
    const handleBackClick = () => setMenuAction(MenuAction.ORIGINAL);

    return (
        <Box className="w-full h-dvh flex items-center justify-center lg:justify-start pl-7 pr-6 py-6 sm:p-8 lg:p-0 overflow-y-auto overflow-x-hidden">
            <Stack
                className="w-full max-w-md lg:w-sm lg:max-w-none max-h-[88dvh] lg:max-h-none lg:h-dvh overflow-y-auto overflow-x-hidden lg:overflow-visible pl-6 pr-5 py-6 sm:p-8 lg:p-12 justify-start lg:justify-center bg-zinc-900/80 backdrop-blur-xs outline-3 outline-zinc-800 rounded-xl lg:bg-transparent lg:backdrop-blur-none lg:outline-none lg:rounded-none"
                spacing={viewport.isCompactLayout ? 3 : 4}
                sx={{ boxShadow: viewport.isCompactLayout ? `-8px 8px 0 ${grey[800]}` : "none" }}
                component={motion.div}
                initial={{ opacity: 0, x: -40 }}
                whileInView={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.3 }}
            >
                <Typography className={`${FONT_FAMILY} ${TEXT_COLOR} text-2xl! sm:text-3xl! uppercase`}>
                    Setting
                </Typography>
                <Stack className="w-full justify-center items-center" spacing={viewport.isCompactLayout ? 3 : 4}>
                    <Stack className="w-full justify-center items-center" spacing={viewport.isCompactLayout ? 2.5 : 3}>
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
                        <CustomSwitch checked={touchOffset} color={"yellow"} label={"Touch Offset"} onChange={handleTouchOffsetChange} />
                        <CustomSwitch checked={fullScreen} color={"yellow"} label={"Fullscreen"} onChange={handleFullScreenChange} />
                        <CustomSwitch checked={vrMode} color={"yellow"} label={"VR Mode"} onChange={handleVrModeChange} />
                        <CustomSwitch checked={arMode} color={"yellow"} label={"AR Mode"} onChange={handleArModeChange} />
                    </Stack>
                    <Button
                        className="w-fit! px-7! sm:px-8! py-2! min-h-11 font-orbitron! text-base! sm:text-lg! place-self-start bg-zinc-900! outline-3! outline-zinc-600! whitespace-nowrap!"
                        variant={"contained"}
                        sx={{ boxShadow: `-6px 6px 0 ${grey[700]}` }}
                        disableRipple
                        onClick={handleBackClick}
                    >
                        Back
                    </Button>
                </Stack>
            </Stack>
        </Box>
    );
}
