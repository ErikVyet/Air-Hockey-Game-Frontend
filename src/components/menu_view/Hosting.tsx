import { Alert, Box, Button, Snackbar, Stack, Typography } from "@mui/material";
import { FONT_FAMILY, TEXT_COLOR } from "../../constants/style";
import { useContext, useState, type ChangeEvent } from "react";
import { CustomSlider, CustomTextField } from "../common/CustomInput";
import FadeScrollArea from "../common/FadeScrollArea";
import { blue, grey } from "@mui/material/colors";
import { motion } from "motion/react";
import { CAMERA_TRANSITION_DURATION } from "../../constants/scene";
import { MenuContext } from "../../contexts/MenuContext";
import { MenuAction } from "../../enums/MenuAction";
import useClient from "../../hooks/useClient";
import { useNavigate } from "react-router-dom";
import { SNACKBAR_COMMON_PROPS } from "../../constants/props";
import { SessionContext } from "../../contexts/SessionContext";
import useViewport from "../../hooks/useViewport";

export default function Hosting() {
    const sessionContext = useContext(SessionContext);
    const menuContext = useContext(MenuContext);
    const viewport = useViewport();

    const navigate = useNavigate();

    const [sessionName, setSessionName] = useState("");
    const [spectators, setSpectators] = useState(0);
    const [password, setPassword] = useState("");
    const [openAlert, setOpenAlert] = useState(false);
    const [message, setMessage] = useState("");
    const [isCreating, setIsCreating] = useState(false);

    const client = useClient();

    if (!sessionContext || !menuContext) return null;
    const { setActiveSession } = sessionContext;
    const { setMenuAction } = menuContext;

    const handleSessionNameChange = (event: ChangeEvent<HTMLInputElement>) => setSessionName(event.currentTarget.value);
    const handleSpectatorsChange = (_event: Event, value: number | number[], _activeThumb: number) => setSpectators(value as number);
    const handlePasswordChange = (event: ChangeEvent<HTMLInputElement>) => setPassword(event.currentTarget.value);
    const handleStartSessionClick = () => {
        const trimmedName = sessionName.trim();
        if (trimmedName === "") {
            handleOpenAlert("Session name can not be blank");
        } else {
            setIsCreating(true);
            client
                .create("session", {
                    sessionName: trimmedName,
                    password: password === "" ? undefined : password,
                    spectatorCount: spectators,
                })
                .then((session) => {
                    setActiveSession(session);
                    navigate(`/session/${session.reconnectionToken}`);
                })
                .catch(() => {
                    handleOpenAlert("Something went wrong. Unable to create session");
                })
                .finally(() => {
                    setIsCreating(false);
                });
        }
    };
    const handleBackClick = () => setMenuAction(MenuAction.ORIGINAL);
    const handleOpenAlert = (alertMsg: string) => {
        setMessage(alertMsg);
        setOpenAlert(true);
    };
    const handleCloseAlert = () => setOpenAlert(false);

    return (
        <>
            <Box className="w-full h-dvh flex items-center justify-center lg:justify-start pl-7 pr-6 py-6 sm:p-8 lg:py-10 lg:px-12 overflow-hidden">
                <Stack
                    className="w-full max-w-md lg:w-sm lg:max-w-none max-h-[88dvh] lg:max-h-[calc(100dvh-5rem)] pl-5 pr-4 py-5 sm:p-7 lg:p-0 bg-zinc-900/80 backdrop-blur-xs outline-3 outline-zinc-800 rounded-xl lg:bg-transparent lg:backdrop-blur-none lg:outline-none lg:rounded-none overflow-hidden"
                    spacing={viewport.isCompactLayout ? 2 : 3}
                    sx={{ boxShadow: viewport.isCompactLayout ? `-8px 8px 0 ${grey[800]}` : "none" }}
                    component={motion.div}
                    initial={{ opacity: 0, x: -40 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.3, delay: CAMERA_TRANSITION_DURATION }}
                >
                    {/* Fixed Header */}
                    <Typography className={`shrink-0 pl-2 ${FONT_FAMILY} ${TEXT_COLOR} text-2xl! sm:text-3xl! uppercase`}>
                        Hosting
                    </Typography>

                    {/* Scrollable Form Fields */}
                    <FadeScrollArea fadeSize={32}>
                        <Stack className="w-full justify-center items-center pb-3" spacing={viewport.isCompactLayout ? 2.5 : 3}>
                            <CustomTextField type={"text"} color={"blue"} value={sessionName} limit={20} label={"Session Name"} onChange={handleSessionNameChange} />
                            <CustomSlider color={"blue"} range={[0, 4]} value={spectators} label={"Spectators"} onChange={handleSpectatorsChange} />
                            <CustomTextField
                                type={"password"}
                                color={"blue"}
                                value={password}
                                limit={20}
                                label={"Password"}
                                tooltip={"Leave empty if everyone can join"}
                                copiable
                                onChange={handlePasswordChange}
                            />
                        </Stack>
                    </FadeScrollArea>

                    {/* Fixed Footer Actions */}
                    <Stack className="shrink-0 w-full pl-2 pr-1 pb-1.5 pt-0.5 justify-center" spacing={2}>
                        <Button
                            className="px-6! sm:px-10! py-2.5! min-h-12 font-orbitron! text-lg! sm:text-xl! bg-blue-500! whitespace-nowrap!"
                            variant={"contained"}
                            sx={{ boxShadow: `-6px 6px 0 ${blue[300]}` }}
                            loading={isCreating}
                            disableRipple
                            fullWidth
                            onClick={handleStartSessionClick}
                        >
                            Start Session
                        </Button>
                        <Button
                            className="w-fit! px-7! sm:px-8! py-2! min-h-11 font-orbitron! text-base! sm:text-lg! bg-zinc-900! outline-3! outline-zinc-600! whitespace-nowrap!"
                            variant={"contained"}
                            sx={{ boxShadow: `-6px 6px 0 ${grey[700]}` }}
                            disabled={isCreating}
                            disableRipple
                            onClick={handleBackClick}
                        >
                            Back
                        </Button>
                    </Stack>
                </Stack>
            </Box>
            <Snackbar open={openAlert} {...SNACKBAR_COMMON_PROPS} onClose={handleCloseAlert}>
                <Alert severity={"error"} variant={"filled"} onClose={handleCloseAlert}>
                    {message}
                </Alert>
            </Snackbar>
        </>
    );
}
