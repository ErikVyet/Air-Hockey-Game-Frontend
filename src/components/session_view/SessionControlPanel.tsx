import { Box, Button, IconButton, List, ListItem, Stack, Tooltip, Typography } from "@mui/material";
import { useContext, useEffect, useState, type ChangeEvent, type SyntheticEvent } from "react";
import { SessionContext } from "../../contexts/SessionContext";
import { green, grey, red } from "@mui/material/colors";
import { CustomSlider, CustomTextField } from "../common/CustomInput";
import { FONT_FAMILY, TEXT_COLOR } from "../../constants/style";
import type { IPlayer } from "../../interfaces/IPlayer";
import type { IGameState } from "../../interfaces/IGameState";
import { EditOutlined, SwapHoriz } from "@mui/icons-material";
import { MenuContext } from "../../contexts/MenuContext";
import { SessionViewport } from "../../enums/SessionViewport";
import { useNavigate } from "react-router-dom";
import { MenuAction } from "../../enums/MenuAction";
import { SessionMessage } from "../../enums/SessionMessage";
import { motion } from "motion/react";
import CustomDialogWithTextField from "../common/CustomDialogWithTextField";
import FadeScrollArea from "../common/FadeScrollArea";

type SessionControlPanelProps = {
    embedded?: boolean;
};

export default function SessionControlPanel({ embedded = false }: SessionControlPanelProps) {
    const sessionContext = useContext(SessionContext);
    const menuContext = useContext(MenuContext);

    const activeSession = sessionContext?.activeSession ?? null;
    const setActiveSession = sessionContext?.setActiveSession;
    const sessionViewport = menuContext?.sessionViewport ?? SessionViewport.NONE;
    const setSessionViewport = menuContext?.setSessionViewport;
    const setMenuAction = menuContext?.setMenuAction;

    const navigate = useNavigate();

    const [sessionName, setSessionName] = useState(activeSession?.state?.sessionName ?? "");
    const [hostSessionId, setHostSessionId] = useState(activeSession?.state?.hostSessionId ?? "");
    const [maxRounds, setMaxRounds] = useState(activeSession?.state?.maxRounds ?? 5);
    const [players, setPlayers] = useState<IPlayer[]>([]);
    const [isReady, setIsReady] = useState(false);
    const [newName, setNewName] = useState("");
    const [openNameDialog, setOpenNameDialog] = useState(false);

    useEffect(() => {
        if (!activeSession) return;

        const syncFromState = (state: IGameState) => {
            setSessionName(state.sessionName ?? "");
            setHostSessionId(state.hostSessionId ?? "");
            setMaxRounds(state.maxRounds ?? 5);

            const currentPlayers: IPlayer[] = [];
            state.players?.forEach((player) => {
                if (player.role === "player") {
                    currentPlayers.push({
                        sessionId: player.sessionId,
                        name: player.name,
                        role: player.role,
                        side: player.side,
                        isHost: player.isHost,
                        isReady: player.isReady,
                        isConnected: player.isConnected,
                    });
                }
                if (player.sessionId === activeSession.sessionId) {
                    setIsReady(player.isReady);
                }
            });

            currentPlayers.sort((a, b) => (a.isHost === b.isHost ? 0 : a.isHost ? -1 : 1));
            setPlayers(currentPlayers);
        };

        if (activeSession.state) {
            syncFromState(activeSession.state);
        }

        const handleLeave = () => {
            setSessionViewport?.(SessionViewport.NONE);
            setMenuAction?.(MenuAction.ORIGINAL);
            setActiveSession?.(null);
            navigate("/", { replace: true });
        };

        activeSession.onStateChange(syncFromState);
        activeSession.onLeave(handleLeave);

        return () => {
            activeSession.onStateChange.remove(syncFromState);
            activeSession.onLeave.remove(handleLeave);
        };
    }, [activeSession, navigate, setActiveSession, setMenuAction, setSessionViewport]);

    if (!sessionContext || !menuContext) return null;

    const isHost = Boolean(activeSession && activeSession.sessionId === hostSessionId);

    const handleOpenNameDialog = () => {
        setNewName("");
        setOpenNameDialog(true);
    };
    const handleCloseNameDialog = () => {
        setOpenNameDialog(false);
    };
    const handleMaxRoundsChange = (_event: Event, value: number | number[], _activeThumb: number) => {
        setMaxRounds(value as number);
    };
    const handlePlayerNameChange = (event: ChangeEvent<HTMLInputElement>) => {
        setNewName(event.currentTarget.value);
    };
    const handleUpdatePlayerName = () => {
        activeSession?.send(SessionMessage.UPDATE_PLAYER_NAME, newName.trim());
        handleCloseNameDialog();
    };
    const handleMaxRoundsChangeCommitted = (_event: SyntheticEvent | Event, value: number | number[]) => {
        activeSession?.send(SessionMessage.UPDATE_MAX_ROUNDS, value as number);
    };
    const handleKickPlayer = (targetSessionId: string) => {
        activeSession?.send(SessionMessage.KICK_PLAYER, targetSessionId);
    };
    const handleLeaveClick = () => {
        activeSession?.leave(true).catch(() => {});
        setSessionViewport?.(SessionViewport.NONE);
        setMenuAction?.(MenuAction.ORIGINAL);
        setActiveSession?.(null);
        navigate("/", { replace: true });
    };
    const handleReadyChange = () => {
        activeSession?.send(SessionMessage.UPDATE_PLAYER_READY_STATE);
    };
    const handleChangeToPlayer = () => {
        activeSession?.send(SessionMessage.UPDATE_PLAYER_ROLE, "player");
    };
    const handleStartGame = () => {
        activeSession?.send(SessionMessage.START_GAME);
    };

    const panelBody = (
        <Stack className="size-full min-h-0 min-w-0 justify-between overflow-hidden" spacing={2}>
            <FadeScrollArea fadeSize={32} className="pl-2.5 pr-1.5 py-1.5">
                <Stack className="w-full min-w-0 pb-2" spacing={embedded ? 2.5 : 3}>
                    <CustomTextField value={sessionName} color={"zinc"} type={"text"} label={"Session Name"} readOnly onChange={() => {}} />
                    <Stack className="w-full justify-center items-center gap-2.5">
                        <Typography className={`${FONT_FAMILY} ${TEXT_COLOR} text-base! sm:text-xl! font-semibold! self-start`}>
                            Players
                        </Typography>
                        <List className="w-full p-2.5! sm:p-3! rounded-lg outline-3 outline-zinc-500" sx={{ boxShadow: `-6px 6px 0 ${grey[700]}` }}>
                            {players.map((player, index) => (
                                <ListItem
                                    className={`min-h-14 sm:min-h-15 pr-2.5 sm:pr-3 gap-2 ${(index < players.length - 1 || players.length < 2) && "mb-2.5! sm:mb-3!"} justify-between! bg-zinc-800/80 rounded-md overflow-hidden`}
                                    key={player.sessionId}
                                    disablePadding
                                    disableGutters
                                >
                                    <Stack className="min-w-0 flex-1 self-stretch items-center" direction={"row"} spacing={1.25}>
                                        <Box className={`w-3.5 sm:w-5 self-stretch shrink-0 ${player.isReady ? "bg-green-500" : "bg-red-500"}`} />
                                        <Typography className={`min-w-0 truncate ${FONT_FAMILY} ${TEXT_COLOR} text-xs! sm:text-base!`}>
                                            {player.name}
                                        </Typography>
                                        {activeSession?.sessionId === player.sessionId && (
                                            <Tooltip title={"Change your name"} placement={"top"} arrow>
                                                <IconButton size={"small"} disableRipple onClick={handleOpenNameDialog}>
                                                    <EditOutlined className={`size-4! ${TEXT_COLOR}`} />
                                                </IconButton>
                                            </Tooltip>
                                        )}
                                        {player.isHost && (
                                            <Typography className={`shrink-0 ${FONT_FAMILY} text-xs! sm:text-sm! font-semibold! text-green-500!`}>
                                                (Host)
                                            </Typography>
                                        )}
                                        {!player.isHost && player.isReady && (
                                            <Typography className={`shrink-0 ${FONT_FAMILY} text-xs! sm:text-sm! font-semibold! text-green-500!`}>
                                                Ready
                                            </Typography>
                                        )}
                                    </Stack>
                                    {isHost && !player.isHost && (
                                        <Button
                                            className={`shrink-0 min-h-9! px-2.5! py-1! ${FONT_FAMILY} ${TEXT_COLOR} text-xs! bg-red-500! outline-2! outline-red-800!`}
                                            variant={"contained"}
                                            sx={{ boxShadow: `-3px 3px 0 ${red[400]}` }}
                                            disableRipple
                                            onClick={() => handleKickPlayer(player.sessionId)}
                                        >
                                            Kick
                                        </Button>
                                    )}
                                </ListItem>
                            ))}
                            {players.length < 2 && (
                                <ListItem className="min-h-14 sm:min-h-15 pr-2.5 sm:pr-3! justify-between! bg-zinc-800/80 rounded-md overflow-hidden" disablePadding disableGutters>
                                    <Stack className="self-stretch items-center" direction={"row"} spacing={1.25}>
                                        <Box className="w-3.5 sm:w-5 self-stretch shrink-0 bg-zinc-500" />
                                        <Typography className={`${FONT_FAMILY} ${TEXT_COLOR} text-xs! sm:text-base!`}>
                                            Waiting for player...
                                        </Typography>
                                    </Stack>
                                    {sessionViewport === SessionViewport.SPECTATOR && (
                                        <Tooltip title={"Change to player"} placement={"right"}>
                                            <IconButton className="bg-zinc-900! outline-2! outline-zinc-500!" size={"small"} onClick={handleChangeToPlayer}>
                                                <SwapHoriz className={`size-5! ${TEXT_COLOR}`} />
                                            </IconButton>
                                        </Tooltip>
                                    )}
                                </ListItem>
                            )}
                        </List>
                    </Stack>
                    <CustomSlider
                        value={maxRounds}
                        range={[3, 10]}
                        color={"zinc"}
                        label={"Target Score (First to)"}
                        readOnly={!isHost}
                        onChange={handleMaxRoundsChange}
                        onChangeCommitted={handleMaxRoundsChangeCommitted}
                    />
                </Stack>
            </FadeScrollArea>
            <Stack className="shrink-0 w-full justify-between pl-2.5 pr-1.5 pt-1 pb-2" direction={"row"} spacing={2}>
                {activeSession &&
                    sessionViewport !== SessionViewport.SPECTATOR &&
                    (isHost ? (
                        <Button
                            className={`flex-1 min-w-0! min-h-11! px-2! sm:px-4! whitespace-nowrap ${FONT_FAMILY} ${TEXT_COLOR} text-xs! sm:text-sm! bg-green-500! outline-2! outline-green-600!`}
                            variant={"contained"}
                            sx={{ boxShadow: `-5px 5px 0 ${green[500]}` }}
                            disableRipple
                            onClick={handleStartGame}
                        >
                            Start Game
                        </Button>
                    ) : (
                        <Button
                            className={`flex-1 min-w-0! min-h-11! px-2! sm:px-4! whitespace-nowrap ${FONT_FAMILY} ${TEXT_COLOR} text-xs! sm:text-sm! outline-2! ${isReady ? "bg-red-500! outline-red-800!" : "bg-green-500! outline-green-600!"}`}
                            variant={"contained"}
                            sx={{ boxShadow: `-5px 5px 0 ${isReady ? red[500] : green[500]}` }}
                            disableRipple
                            onClick={handleReadyChange}
                        >
                            {isReady ? "Not Ready" : "Ready"}
                        </Button>
                    ))}
                <Button
                    className={`flex-1 min-w-0! min-h-11! px-2! sm:px-4! whitespace-nowrap ${FONT_FAMILY} ${TEXT_COLOR} text-xs! sm:text-sm! bg-zinc-800! outline-2! outline-zinc-600!`}
                    variant={"contained"}
                    sx={{ boxShadow: `-5px 5px 0 ${grey[700]}` }}
                    disableRipple
                    onClick={handleLeaveClick}
                >
                    Leave
                </Button>
            </Stack>
        </Stack>
    );

    return (
        <>
            {embedded ? (
                <Box className="size-full min-h-0 overflow-hidden">{panelBody}</Box>
            ) : (
                <Box className="w-full md:w-md lg:w-lg h-full p-4 md:p-5 lg:p-10 overflow-hidden">
                    <Box
                        className="size-full p-4 sm:p-5 rounded-lg bg-zinc-900/75 backdrop-blur-xs outline-3 outline-zinc-800 overflow-hidden"
                        sx={{ boxShadow: `-10px 10px 0 ${grey[800]}` }}
                        component={motion.div}
                        initial={{ opacity: 0, x: -40 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.45 }}
                    >
                        {panelBody}
                    </Box>
                </Box>
            )}
            <CustomDialogWithTextField
                open={openNameDialog}
                title={"New Name"}
                placeholder={"Enter new name"}
                limit={8}
                textFieldValue={newName}
                textFieldOnChange={handlePlayerNameChange}
                positiveLabel={"Save"}
                negativeLabel={"Cancel"}
                positiveAction={handleUpdatePlayerName}
                negativeAction={handleCloseNameDialog}
            />
        </>
    );
}
