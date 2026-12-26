import { Box, Button, Stack, Typography } from "@mui/material";
import { FONT_FAMILY, TEXT_COLOR } from "../constants/style";
import { blue, green, grey, purple, yellow } from "@mui/material/colors";
import { useContext } from "react";
import { MenuContext } from "../contexts/MenuContext";
import { MenuAction } from "../enums/MenuAction";
import { motion } from "motion/react";
import Hosting from "../components/menu_view/Hosting";
import { MENU_ACTION_BUTTON_ANIMATION_DELAY } from "../constants/props";
import Setting from "../components/menu_view/Setting";
import Joining from "../components/menu_view/Joining";
import useViewport from "../hooks/useViewport";
import { useNavigate } from "react-router-dom";

export default function MenuView() {
    const menuContext = useContext(MenuContext);
    const viewport = useViewport();
    const navigate = useNavigate();

    if (!menuContext) return null;
    const { menuAction, setMenuAction } = menuContext;

    const handleHostingClick = () => setMenuAction(MenuAction.HOSTING);
    const handleJoiningClick = () => setMenuAction(MenuAction.JOINING);
    const handlePracticeClick = () => navigate("/practice");
    const handleSettingClick = () => setMenuAction(MenuAction.OTHER);

    const menuActionButtons = [
        { label: "Host", background: "bg-blue-500!", shadow: blue[300], action: handleHostingClick },
        { label: "Join", background: "bg-green-500!", shadow: green[300], action: handleJoiningClick },
        { label: "Practice", background: "bg-purple-600!", shadow: purple[300], action: handlePracticeClick },
        { label: "Setting", background: "bg-yellow-500!", shadow: yellow[300], action: handleSettingClick },
    ];

    if (menuAction === MenuAction.HOSTING) return <Hosting />;
    if (menuAction === MenuAction.JOINING) return <Joining />;
    if (menuAction === MenuAction.OTHER) return <Setting />;

    return (
        <Box className="w-full h-dvh flex items-center justify-center lg:justify-start pl-7 pr-6 py-6 sm:p-8 lg:p-0 overflow-y-auto overflow-x-hidden">
            <Stack
                className="w-full max-w-xs sm:max-w-sm lg:w-sm lg:h-dvh px-6 py-8 sm:p-10 lg:p-12 justify-center items-center bg-zinc-900/80 backdrop-blur-xs outline-3 outline-zinc-800 rounded-xl lg:bg-transparent lg:backdrop-blur-none lg:outline-none lg:rounded-none"
                spacing={viewport.isPhoneLandscape ? 3 : viewport.isCompactLayout ? 5 : 10}
                sx={{
                    boxShadow: viewport.isCompactLayout ? `-8px 8px 0 ${grey[800]}` : "none",
                }}
            >
                <Typography className={`${FONT_FAMILY} ${TEXT_COLOR} text-3xl! sm:text-4xl! text-center`}>
                    Air Hockey
                </Typography>
                <Stack className="w-full sm:w-auto" spacing={viewport.isPhoneLandscape ? 2 : 3}>
                    {menuActionButtons.map((button, index) => (
                        <Button
                            className={`w-full sm:min-w-60 px-6! sm:px-9! py-2.5! min-h-12 font-orbitron! text-lg! sm:text-2xl! whitespace-nowrap ${button.background}`}
                            variant={"contained"}
                            sx={{ boxShadow: `-6px 6px 0 ${button.shadow}` }}
                            key={index}
                            component={motion.button}
                            initial={{ opacity: 0, x: -20 }}
                            whileInView={{ opacity: 1, x: 0 }}
                            transition={{ duration: 0.3, delay: MENU_ACTION_BUTTON_ANIMATION_DELAY * 0.65 * index }}
                            disableRipple
                            onClick={button.action}
                        >
                            {button.label}
                        </Button>
                    ))}
                </Stack>
            </Stack>
        </Box>
    );
}
