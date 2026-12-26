import { Box, Button, IconButton, List, ListItem, Stack, Tooltip, Typography } from "@mui/material";
import { grey, red } from "@mui/material/colors";
import { useContext, useEffect, useState, type ChangeEvent } from "react";
import { SessionContext } from "../../contexts/SessionContext";
import type { IPlayer } from "../../interfaces/IPlayer";
import type { IGameState } from "../../interfaces/IGameState";
import { FONT_FAMILY, TEXT_COLOR } from "../../constants/style";
import { SessionMessage } from "../../enums/SessionMessage";
import { MenuContext } from "../../contexts/MenuContext";
import { SessionViewport } from "../../enums/SessionViewport";
import { Add, EditOutlined, Remove, SwapHoriz } from "@mui/icons-material";
import CustomDialogWithTextField from "../common/CustomDialogWithTextField";

export default function SpectatorControlPanel() {
    const sessionContext = useContext(SessionContext);
    const menuContext = useContext(MenuContext);

    const activeSession = sessionContext?.activeSession ?? null;
    const sessionViewport = menuContext?.sessionViewport ?? SessionViewport.NONE;

    const [spectators, setSpectators] = useState<IPlayer[]>([]);
    const [maxSpectators, setMaxSpectators] = useState(0);
    const [hostSessionId, setHostSessionId] = useState("");
    const [newName, setNewName] = useState("");
    const [openNameDialog, setOpenNameDialog] = useState(false);

    useEffect(() => {
        if (!activeSession) return;

        const syncFromState = (state: IGameState) => {
            const currentSpectators: IPlayer[] = [];
            state.players?.forEach((player) => {
                if (player.role === "spectator") {
                    currentSpectators.push({
                        sessionId: player.sessionId,
                        name: player.name,
                        role: player.role,
                        side: player.side,
                        isHost: player.isHost,
                        isReady: player.isReady,
                        isConnected: player.isConnected,
                    });
                }
            });
            setSpectators(currentSpectators);
            setMaxSpectators(state.maxSpectators ?? 0);
            setHostSessionId(state.hostSessionId ?? "");
        };

        if (activeSession.state) {
            syncFromState(activeSession.state);
        }

        activeSession.onStateChange(syncFromState);
        return () => {
            activeSession.onStateChange.remove(syncFromState);
        };
    }, [activeSession]);

    if (!sessionContext || !menuContext) return null;

    const isHost = Boolean(activeSession && activeSession.sessionId === hostSessionId);
    const emptySlots = Math.max(0, maxSpectators - spectators.length);

    const handleOpenNameDialog = () => {
        setNewName("");
        setOpenNameDialog(true);
    };
    const handleCloseNameDialog = () => {
        setOpenNameDialog(false);
    };
    const handlePlayerNameChange = (event: ChangeEvent<HTMLInputElement>) => {
        setNewName(event.currentTarget.value);
    };
    const handleUpdatePlayerName = () => {
        activeSession?.send(SessionMessage.UPDATE_PLAYER_NAME, newName.trim());
        handleCloseNameDialog();
    };
    const handleUpdateMaxSpectators = (cmd: "+" | "-") => {
        activeSession?.send(SessionMessage.UPDATE_MAX_SPECTATORS, cmd);
    };
    const handleChangeToSpectator = () => {
        activeSession?.send(SessionMessage.UPDATE_PLAYER_ROLE, "spectator");
    };
    const handleKickSpectator = (targetSessionId: string) => {
        activeSession?.send(SessionMessage.KICK_PLAYER, targetSessionId);
    };

    return (
        <>
            <Box className="w-md p-10 self-start">
                <Stack
                    className="size-full p-6 items-center rounded-lg bg-zinc-900/70 outline-3 outline-zinc-800"
                    spacing={1.5}
                    sx={{ boxShadow: `10px 10px 0 ${grey[800]}` }}
                >
                    <Typography className={`${TEXT_COLOR} ${FONT_FAMILY} font-semibold! text-xl! self-start`}>
                        Spectators ({spectators.length}/{maxSpectators})
                    </Typography>
                    <List className="w-full p-3! rounded-lg outline-3 outline-zinc-500" sx={{ boxShadow: `8px 8px 0 ${grey[700]}` }}>
                        {spectators.map((spectator) => (
                            <ListItem
                                className="h-15 pr-3 mb-3 justify-between! bg-zinc-800/80 rounded-md overflow-hidden"
                                key={spectator.sessionId}
                                disablePadding
                                disableGutters
                            >
                                <Stack className="h-full items-center" direction={"row"} spacing={1.5}>
                                    <Box className="w-5 h-full bg-green-500" />
                                    <Typography className={`${FONT_FAMILY} ${TEXT_COLOR}`}>{spectator.name}</Typography>
                                    {activeSession?.sessionId === spectator.sessionId && (
                                        <Tooltip title={"Change your name"} placement={"top"} arrow>
                                            <IconButton size={"small"} disableRipple onClick={handleOpenNameDialog}>
                                                <EditOutlined className={`size-4! ${TEXT_COLOR}`} />
                                            </IconButton>
                                        </Tooltip>
                                    )}
                                </Stack>
                                {isHost && (
                                    <Button
                                        className={`px-2! py-1! ${FONT_FAMILY} ${TEXT_COLOR} bg-red-500! outline-2! outline-red-800!`}
                                        variant={"contained"}
                                        sx={{ boxShadow: `-4px 4px 0 ${red[400]}` }}
                                        disableRipple
                                        onClick={() => handleKickSpectator(spectator.sessionId)}
                                    >
                                        Kick
                                    </Button>
                                )}
                            </ListItem>
                        ))}
                        {Array.from({ length: emptySlots }).map((_, index) => (
                            <ListItem
                                className={`h-15 pr-3! justify-between! bg-zinc-800/80 rounded-md overflow-hidden ${index < emptySlots - 1 && "mb-3"}`}
                                key={index}
                                disablePadding
                                disableGutters
                            >
                                <Stack className="h-full items-center" direction={"row"} spacing={1.5}>
                                    <Box className="w-5 h-full bg-zinc-500" />
                                    <Typography className={`${FONT_FAMILY} ${TEXT_COLOR}`}>Waiting for spectator...</Typography>
                                </Stack>
                                {isHost && (
                                    <Tooltip title={"Decrease max spectators"} placement={"right"}>
                                        <IconButton
                                            className="bg-zinc-900! outline-2! outline-zinc-500!"
                                            size={"small"}
                                            onClick={() => handleUpdateMaxSpectators("-")}
                                        >
                                            <Remove className={`size-5! ${TEXT_COLOR}`} />
                                        </IconButton>
                                    </Tooltip>
                                )}
                                {!isHost && sessionViewport === SessionViewport.PLAYER_2 && (
                                    <Tooltip title={"Change to spectator"} placement={"right"}>
                                        <IconButton
                                            className="bg-zinc-900! outline-2! outline-zinc-500!"
                                            size={"small"}
                                            onClick={handleChangeToSpectator}
                                        >
                                            <SwapHoriz className={`size-5! ${TEXT_COLOR}`} />
                                        </IconButton>
                                    </Tooltip>
                                )}
                            </ListItem>
                        ))}
                        {isHost && maxSpectators < 4 && (
                            <ListItem
                                className={`h-15 pr-3! ${maxSpectators > 0 && "mt-3"} justify-center! rounded-md overflow-hidden`}
                                disablePadding
                                disableGutters
                            >
                                <Tooltip title={"Add another spectator slot"}>
                                    <IconButton
                                        className="bg-zinc-900! outline-2! outline-zinc-500!"
                                        size={"small"}
                                        onClick={() => handleUpdateMaxSpectators("+")}
                                    >
                                        <Add className={`size-5! ${TEXT_COLOR}`} />
                                    </IconButton>
                                </Tooltip>
                            </ListItem>
                        )}
                    </List>
                </Stack>
            </Box>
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
