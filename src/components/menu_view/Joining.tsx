import { Box, Button, Stack, Typography } from "@mui/material";
import { FONT_FAMILY, TEXT_COLOR } from "../../constants/style";
import { grey } from "@mui/material/colors";
import { MenuContext } from "../../contexts/MenuContext";
import { useContext } from "react";
import { MenuAction } from "../../enums/MenuAction";
import { motion } from "motion/react";
import { CAMERA_TRANSITION_DURATION } from "../../constants/scene";
import SessionList from "./SessionList";
import useViewport from "../../hooks/useViewport";

export default function Joining() {
    const menuContext = useContext(MenuContext);
    const viewport = useViewport();

    if (!menuContext) return null;
    const { setMenuAction } = menuContext;

    const handleBackClick = () => setMenuAction(MenuAction.ORIGINAL);

    return (
        <Box className="w-full h-dvh flex items-center justify-center lg:justify-start pl-7 pr-6 py-6 sm:p-8 lg:p-0 overflow-y-auto overflow-x-hidden">
            <Stack
                className="w-full max-w-lg lg:w-xl lg:max-w-none max-h-[88dvh] lg:max-h-none lg:h-dvh overflow-y-auto overflow-x-hidden lg:overflow-visible pl-6 pr-5 py-6 sm:p-8 lg:p-12 justify-start lg:justify-center items-start bg-zinc-900/80 backdrop-blur-xs outline-3 outline-zinc-800 rounded-xl lg:bg-transparent lg:backdrop-blur-none lg:outline-none lg:rounded-none"
                spacing={viewport.isCompactLayout ? 3 : 5}
                sx={{ boxShadow: viewport.isCompactLayout ? `-8px 8px 0 ${grey[800]}` : "none" }}
                component={motion.div}
                initial={{ opacity: 0, x: -40 }}
                whileInView={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.45, delay: CAMERA_TRANSITION_DURATION }}
            >
                <Typography className={`${FONT_FAMILY} ${TEXT_COLOR} text-2xl! sm:text-3xl! uppercase`}>
                    Joining
                </Typography>
                <Stack className="w-full justify-center items-center" spacing={viewport.isCompactLayout ? 3 : 4}>
                    <SessionList />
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
