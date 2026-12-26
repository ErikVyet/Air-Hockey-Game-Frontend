import { Box, Button, Chip, Stack, Typography } from "@mui/material";
import { useContext, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { IGameResult } from "../interfaces/IGameResult";
import { SessionContext } from "../contexts/SessionContext";
import { SettingContext } from "../contexts/SettingContext";
import { blue, grey } from "@mui/material/colors";
import { FONT_FAMILY, TEXT_COLOR } from "../constants/style";
import { motion } from "motion/react";
import { soundEngine } from "../utils/sound";
import useViewport from "../hooks/useViewport";

export default function ResultView() {
    const sessionContext = useContext(SessionContext);
    const settingContext = useContext(SettingContext);
    const viewport = useViewport();

    const navigate = useNavigate();
    const { state } = useLocation();

    const [animationInterval, setAnimationInterval] = useState(0);

    const result = useMemo(() => state as IGameResult | null, [state]);

    const setActiveSession = sessionContext?.setActiveSession;
    const masterVolume = settingContext?.masterVolume ?? 100;

    useEffect(() => {
        setActiveSession?.(null);
        if (!state) {
            navigate("/", { replace: true });
            return;
        }
        soundEngine.playMatchEnd(masterVolume);
    }, [masterVolume, navigate, setActiveSession, state]);

    useEffect(() => {
        const interval = setInterval(() => {
            setAnimationInterval((prev) => prev + 1);
        }, 1000);

        return () => {
            clearInterval(interval);
        };
    }, []);

    if (!sessionContext) return null;

    const winnerSide =
        result?.winnerSide ||
        (result && result.redScore !== result.blueScore
            ? result.redScore > result.blueScore
                ? "red"
                : "blue"
            : "");

    const winnerName =
        winnerSide === "red"
            ? result?.redName
            : winnerSide === "blue"
              ? result?.blueName
              : "";

    const reasonText =
        result?.reason === "forfeit"
            ? `${result.forfeitedBy || "Opponent"} left the match (Forfeit)`
            : result?.reason === "disconnect_timeout"
              ? `${result.forfeitedBy || "Opponent"} timed out after disconnecting`
              : "";

    const handleReturnToMainMenu = () => {
        navigate("/", { replace: true, state: null });
    };

    return (
        <Box
            className="w-full h-dvh flex items-center justify-center pl-7 pr-6 py-6 sm:p-8 overflow-hidden"
            style={{
                paddingTop: "calc(1.5rem + env(safe-area-inset-top, 0px))",
                paddingBottom: "calc(1.5rem + env(safe-area-inset-bottom, 0px))",
            }}
        >
            <Stack
                className="w-full max-w-sm max-h-[88dvh] overflow-y-auto overflow-x-hidden p-6 sm:p-10 min-h-96 sm:min-h-[520px] justify-between items-center bg-zinc-900/85 backdrop-blur-xs outline-3 outline-zinc-800 rounded-xl"
                spacing={viewport.isPhoneLandscape ? 2.5 : 4}
                sx={{ boxShadow: `-10px 10px 0 ${grey[800]}` }}
            >
                <Stack className="w-full justify-center" spacing={viewport.isMobile ? 4 : 6} direction={"row"}>
                    <Stack className="min-w-0 flex-1 justify-center items-center" spacing={1.5}>
                        <Stack className="w-full justify-center items-center" spacing={1}>
                            <Typography className={`max-w-full truncate ${FONT_FAMILY} ${TEXT_COLOR} text-sm! sm:text-base!`}>
                                {result?.redName}
                            </Typography>
                            <Box className="size-8 place-content-center place-items-center">
                                <Box className="w-1/3 h-1/2 bg-red-500 border-t-2 border-red-800 rounded-t-full" />
                                <Box className="w-full h-1/3 bg-red-500 rounded-xs border-t-2 border-b border-red-800" />
                            </Box>
                        </Stack>
                        <Typography className={`${FONT_FAMILY} ${TEXT_COLOR} text-2xl! sm:text-3xl! font-semibold!`}>
                            {result?.redScore}
                        </Typography>
                    </Stack>
                    <Stack className="min-w-0 flex-1 justify-center items-center" spacing={1.5}>
                        <Stack className="w-full justify-center items-center" spacing={1}>
                            <Typography className={`max-w-full truncate ${FONT_FAMILY} ${TEXT_COLOR} text-sm! sm:text-base!`}>
                                {result?.blueName}
                            </Typography>
                            <Box className="size-8 place-content-center place-items-center">
                                <Box className="w-1/3 h-1/2 bg-blue-500 border-t-2 border-blue-800 rounded-t-full" />
                                <Box className="w-full h-1/3 bg-blue-500 rounded-xs border-t-2 border-b border-blue-800" />
                            </Box>
                        </Stack>
                        <Typography className={`${FONT_FAMILY} ${TEXT_COLOR} text-2xl! sm:text-3xl! font-semibold!`}>
                            {result?.blueScore}
                        </Typography>
                    </Stack>
                </Stack>

                <Stack className="items-center text-center" spacing={1.5}>
                    <Box
                        component={motion.div}
                        initial={{ scale: 1 }}
                        animate={{ scale: animationInterval % 2 === 0 ? 1 : 1.12 }}
                        transition={{ ease: "linear", duration: 1 }}
                    >
                        {!winnerName ? (
                            <Typography className={`${FONT_FAMILY} ${TEXT_COLOR} text-2xl! sm:text-3xl!`}>Draw!</Typography>
                        ) : (
                            <Stack className="justify-center items-center" spacing={0.75}>
                                <Typography className={`${FONT_FAMILY} text-amber-400 text-xl! sm:text-2xl! uppercase`}>
                                    Winner
                                </Typography>
                                <Typography
                                    className={`${FONT_FAMILY} ${winnerSide === "red" ? "text-red-400" : "text-blue-400"} text-2xl! sm:text-3xl! font-bold! break-all`}
                                >
                                    {winnerName}!
                                </Typography>
                            </Stack>
                        )}
                    </Box>
                    {reasonText && (
                        <Chip
                            label={reasonText}
                            size="small"
                            className={`${FONT_FAMILY} max-w-full bg-amber-500/15! text-amber-300! border border-amber-500/40`}
                            sx={{ "& .MuiChip-label": { whiteSpace: "normal", textAlign: "center", py: 0.5 } }}
                        />
                    )}
                </Stack>

                <Button
                    className={`min-h-12! ${FONT_FAMILY} ${TEXT_COLOR} bg-blue-500! outline-2! outline-blue-600!`}
                    sx={{ boxShadow: `-5px 5px 0 ${blue[800]}` }}
                    fullWidth
                    disableRipple
                    onClick={handleReturnToMainMenu}
                >
                    Main Menu
                </Button>
            </Stack>
        </Box>
    );
}
