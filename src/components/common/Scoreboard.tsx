import { Box, Stack, Typography } from "@mui/material";
import { useContext, useEffect, useState } from "react";
import { SessionContext } from "../../contexts/SessionContext";
import { FONT_FAMILY, TEXT_COLOR } from "../../constants/style";
import { grey } from "@mui/material/colors";
import type { IGameState } from "../../interfaces/IGameState";

type ScoreboardProps = {
    compact?: boolean;
};

export default function Scoreboard({ compact = false }: ScoreboardProps) {
    const sessionContext = useContext(SessionContext);
    const activeSession = sessionContext?.activeSession ?? null;

    const [redStrikerName, setRedStrikerName] = useState("Red");
    const [blueStrikerName, setBlueStrikerName] = useState("Blue");
    const [redStrikerScore, setRedStrikerScore] = useState(0);
    const [blueStrikerScore, setBlueStrikerScore] = useState(0);
    const [targetScore, setTargetScore] = useState(5);
    const [redConnected, setRedConnected] = useState(true);
    const [blueConnected, setBlueConnected] = useState(true);

    useEffect(() => {
        if (!activeSession) return;

        const updateFromState = (state: IGameState) => {
            setRedStrikerScore(state.redScore ?? 0);
            setBlueStrikerScore(state.blueScore ?? 0);
            setTargetScore(state.maxRounds ?? 5);

            state.players?.forEach((player) => {
                if (player.role !== "player") return;
                if (player.side === "red" || (!player.side && player.isHost)) {
                    setRedStrikerName(player.name);
                    setRedConnected(player.isConnected ?? true);
                } else {
                    setBlueStrikerName(player.name);
                    setBlueConnected(player.isConnected ?? true);
                }
            });
        };

        if (activeSession.state) {
            updateFromState(activeSession.state);
        }

        activeSession.onStateChange(updateFromState);
        return () => {
            activeSession.onStateChange.remove(updateFromState);
        };
    }, [activeSession]);

    if (!sessionContext) return null;

    if (compact) {
        return (
            <Stack
                className="min-w-0 max-w-full overflow-hidden items-center px-2 sm:px-3 py-1.5 rounded-lg bg-zinc-900/85 backdrop-blur-xs outline-2 outline-zinc-700"
                direction={"row"}
                spacing={1}
            >
                <Stack className="min-w-0 items-center" direction="row" spacing={0.5}>
                    <Box className={`size-2 shrink-0 rounded-full ${redConnected ? "bg-red-500" : "bg-amber-400 animate-pulse"}`} />
                    <Typography className={`max-w-11 sm:max-w-24 truncate ${FONT_FAMILY} ${TEXT_COLOR} text-[11px]! sm:text-xs!`}>
                        {redStrikerName}
                    </Typography>
                </Stack>

                <Stack
                    className="shrink-0 h-7 px-2 items-center justify-center bg-zinc-800 outline-1 outline-zinc-600 rounded-md"
                    direction={"row"}
                    spacing={0.5}
                >
                    <Typography className={`${FONT_FAMILY} text-red-400! text-sm! sm:text-base! font-bold! leading-none!`}>
                        {redStrikerScore}
                    </Typography>
                    <Typography className={`${FONT_FAMILY} text-zinc-400 text-sm! sm:text-base! font-bold! leading-none!`}>
                        :
                    </Typography>
                    <Typography className={`${FONT_FAMILY} text-blue-400! text-sm! sm:text-base! font-bold! leading-none!`}>
                        {blueStrikerScore}
                    </Typography>
                </Stack>

                <Stack className="min-w-0 items-center" direction="row" spacing={0.5}>
                    <Typography className={`max-w-11 sm:max-w-24 truncate ${FONT_FAMILY} ${TEXT_COLOR} text-[11px]! sm:text-xs!`}>
                        {blueStrikerName}
                    </Typography>
                    <Box className={`size-2 shrink-0 rounded-full ${blueConnected ? "bg-blue-500" : "bg-amber-400 animate-pulse"}`} />
                </Stack>

                <Typography className={`hidden sm:block shrink-0 ${FONT_FAMILY} text-zinc-400 text-[10px]! uppercase pl-0.5`}>
                    FT{targetScore}
                </Typography>
            </Stack>
        );
    }

    return (
        <Stack className="pb-6 items-center" spacing={1}>
            <Stack className="w-full justify-between items-center" direction={"row"} spacing={3}>
                <Box className="place-content-center place-items-center">
                    <Stack direction="row" spacing={0.75} className="items-center">
                        <Box className={`size-2 rounded-full ${redConnected ? "bg-green-500" : "bg-amber-400 animate-pulse"}`} />
                        <Typography className={`${FONT_FAMILY} ${TEXT_COLOR}`}>{redStrikerName}</Typography>
                    </Stack>
                    <Box className="size-8 place-content-center place-items-center">
                        <Box className="w-1/3 h-1/2 bg-red-500 border-t-2 border-red-800 rounded-t-full" />
                        <Box className="w-full h-1/3 bg-red-500 rounded-xs border-t-2 border-b border-red-800" />
                    </Box>
                </Box>
                <Stack
                    className="flex-1 min-w-28 py-2.5 justify-center items-center bg-zinc-800/90 outline-2 outline-zinc-600 rounded-sm"
                    direction={"row"}
                    sx={{ boxShadow: `0 3px 0 5px ${grey[800]}` }}
                >
                    <Box className="flex-1 place-content-center place-items-center">
                        <Typography className={`${FONT_FAMILY} ${TEXT_COLOR} text-xl!`}>{redStrikerScore}</Typography>
                    </Box>
                    <Typography className={`${FONT_FAMILY} ${TEXT_COLOR}`}>:</Typography>
                    <Box className="flex-1 place-content-center place-items-center">
                        <Typography className={`${FONT_FAMILY} ${TEXT_COLOR} text-xl!`}>{blueStrikerScore}</Typography>
                    </Box>
                </Stack>
                <Box className="place-content-center place-items-center">
                    <Stack direction="row" spacing={0.75} className="items-center">
                        <Typography className={`${FONT_FAMILY} ${TEXT_COLOR}`}>{blueStrikerName}</Typography>
                        <Box className={`size-2 rounded-full ${blueConnected ? "bg-green-500" : "bg-amber-400 animate-pulse"}`} />
                    </Stack>
                    <Box className="size-8 place-content-center place-items-center">
                        <Box className="w-1/3 h-1/2 bg-blue-500 border-t-2 border-blue-800 rounded-t-full" />
                        <Box className="w-full h-1/3 bg-blue-500 rounded-xs border-t-2 border-b border-blue-800" />
                    </Box>
                </Box>
            </Stack>
            <Typography className={`${FONT_FAMILY} text-zinc-400 text-xs! uppercase tracking-wider`}>
                First to {targetScore}
            </Typography>
        </Stack>
    );
}
