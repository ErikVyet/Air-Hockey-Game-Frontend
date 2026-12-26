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
import FadeScrollArea from "../common/FadeScrollArea";

type SpectatorControlPanelProps = {
    embedded?: boolean;
};

export default function SpectatorControlPanel({ embedded = false }: SpectatorControlPanelProps) {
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

    const panelBody = (
        <Stack className="w-full min-h-0 min-w-0 flex-auto overflow-hidden" spacing={1.5}>
            <Typography className={`shrink-0 pl-1.5 ${TEXT_COLOR} ${FONT_FAMILY} font-semibold! text-base! sm:text-xl! self-start`}>
                Spectators ({spectators.length}/{maxSpectators})
            </Typography>
            <FadeScrollArea fadeSize={28} className="pl-1.5 pr-2.5 py-1.5">
                <List className="w-full p-2.5! sm:p-3! mb-2! rounded-lg outline-3 outline-zinc-500" sx={{ boxShadow: `6px 6px 0 ${grey[700]}` }}>
                    {spectators.map((spectator) => (
                        <ListItem
                            className="min-h-14 sm:min-h-15 pr-2.5 sm:pr-3 mb-2.5 sm:mb-3 gap-2 justify-between! bg-zinc-800/80 rounded-md overflow-hidden"
                            key={spectator.sessionId}
                            disablePadding
                            disableGutters
                        >
                            <Stack className="min-w-0 flex-1 self-stretch items-center" direction={"row"} spacing={1.25}>
                                <Box className="w-3.5 sm:w-5 self-stretch shrink-0 bg-green-500" />
                                <Typography className={`min-w-0 truncate ${FONT_FAMILY} ${TEXT_COLOR} text-xs! sm:text-base!`}>
                                    {spectator.name}
                                </Typography>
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
                                    className={`shrink-0 min-h-9! px-2.5! py-1! ${FONT_FAMILY} ${TEXT_COLOR} text-xs! bg-red-500! outline-2! outline-red-800!`}
                                    variant={"contained"}
                                    sx={{ boxShadow: `-3px 3px 0 ${red[400]}` }}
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
                            className={`min-h-14 sm:min-h-15 pr-2.5 sm:pr-3! justify-between! bg-zinc-800/80 rounded-md overflow-hidden ${index < emptySlots - 1 && "mb-2.5 sm:mb-3"}`}
                            key={index}
                            disablePadding
                            disableGutters
                        >
                            <Stack className="self-stretch items-center" direction={"row"} spacing={1.25}>
                                <Box className="w-3.5 sm:w-5 self-stretch shrink-0 bg-zinc-500" />
                                <Typography className={`${FONT_FAMILY} ${TEXT_COLOR} text-xs! sm:text-base!`}>
                                    Waiting for spectator...
                                </Typography>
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
                    {!isHost && spectators.length === 0 && emptySlots === 0 && (
                        <ListItem className="min-h-14 justify-center!" disablePadding>
                            <Typography className={`${FONT_FAMILY} text-zinc-400 text-xs! sm:text-sm!`}>
                                Spectator slots are disabled
                            </Typography>
                        </ListItem>
                    )}
                    {isHost && maxSpectators < 4 && (
                        <ListItem
                            className={`min-h-14 ${maxSpectators > 0 && "mt-2.5"} justify-center! rounded-md overflow-hidden`}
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
            </FadeScrollArea>
        </Stack>
    );

    return (
        <>
            {embedded ? (
                <Box className="size-full min-h-0 flex flex-col overflow-hidden">{panelBody}</Box>
            ) : (
                <Box className="w-full md:w-84 lg:w-md max-h-full flex flex-col p-4 md:p-5 lg:p-10 self-start overflow-hidden">
                    <Box
                        className="w-full min-h-0 flex flex-col p-4 sm:p-5 rounded-lg bg-zinc-900/75 backdrop-blur-xs outline-3 outline-zinc-800 overflow-hidden"
                        sx={{ boxShadow: `10px 10px 0 ${grey[800]}` }}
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
