import { Avatar, Box, Grid, IconButton, List, ListItem, Stack, Typography } from "@mui/material";
import { grey } from "@mui/material/colors";
import { FONT_FAMILY, TEXT_COLOR } from "../../constants/style";
import { useContext, useEffect, useRef, useState, type ChangeEvent } from "react";
import { CustomTextField } from "./CustomInput";
import { Person, Send } from "@mui/icons-material";
import { SessionContext } from "../../contexts/SessionContext";
import { SessionMessage } from "../../enums/SessionMessage";
import type { IMessage } from "../../interfaces/IMessage";
import type { IGameState } from "../../interfaces/IGameState";
import dayjs from "dayjs";

type ChatMessageProps = {
    sender: string;
    content: string;
    timestamp: number;
    isHost?: boolean;
    isSelf?: boolean;
};

export function ChatMessage({ sender, content, timestamp, isHost = false, isSelf = false }: ChatMessageProps) {
    return (
        <ListItem disableGutters>
            <Grid className="w-full" rowSpacing={1} container>
                <Grid size={1.3}></Grid>
                <Grid className="pl-3 pr-2" size={10.7}>
                    <Stack className="justify-between items-center" direction={"row"}>
                        <Stack className="items-center" direction={"row"} spacing={1}>
                            <Typography className={`max-w-18 text-sm! ${FONT_FAMILY} ${TEXT_COLOR} text-ellipsis overflow-hidden`}>
                                {sender}
                            </Typography>
                            {isHost && (
                                <Typography className={`text-sm! ${FONT_FAMILY} text-green-500 font-semibold!`}>
                                    (Host)
                                </Typography>
                            )}
                            {isSelf && (
                                <Typography className={`text-sm! ${FONT_FAMILY} text-blue-500 font-semibold!`}>
                                    (You)
                                </Typography>
                            )}
                        </Stack>
                        <Typography className={`text-xs! ${FONT_FAMILY} text-zinc-500`}>
                            {dayjs(timestamp).format("HH : mm : ss")}
                        </Typography>
                    </Stack>
                </Grid>
                <Grid size={1.3}>
                    <Avatar className="size-8! bg-zinc-800! border-2 border-zinc-600 place-self-center">
                        <Person className={`size-4.5! ${TEXT_COLOR}`} />
                    </Avatar>
                </Grid>
                <Grid className="pl-3 pr-2" size={10.7}>
                    <Box className="px-3 py-2 size-full bg-zinc-800 outline-2 outline-zinc-600 rounded-md">
                        <Typography className={`${FONT_FAMILY} ${TEXT_COLOR} text-sm! text-ellipsis overflow-hidden break-words`}>
                            {content}
                        </Typography>
                    </Box>
                </Grid>
            </Grid>
        </ListItem>
    );
}

export default function ChatPanel() {
    const sessionContext = useContext(SessionContext);
    const activeSession = sessionContext?.activeSession ?? null;

    const messageListRef = useRef<HTMLUListElement>(null);
    const textFieldRef = useRef<HTMLInputElement>(null);
    const submitButtonRef = useRef<HTMLButtonElement>(null);

    const [content, setContent] = useState("");
    const [messages, setMessages] = useState<IMessage[]>([]);
    const [hostSessionId, setHostSessionId] = useState("");

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            const activeEl = document.activeElement as HTMLElement | null;
            const isTypingInInput =
                activeEl !== null &&
                (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA" || activeEl.isContentEditable);

            if ((event.key === "t" || event.key === "T") && !isTypingInInput && !event.ctrlKey && !event.metaKey && !event.altKey) {
                event.preventDefault();
                textFieldRef.current?.focus();
            } else if (event.key === "Enter" && activeEl === textFieldRef.current) {
                event.preventDefault();
                submitButtonRef.current?.click();
                textFieldRef.current?.blur();
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => {
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, []);

    useEffect(() => {
        const messageList = messageListRef.current;
        if (!messageList) return;
        messageList.scrollTo({ top: messageList.scrollHeight, behavior: "smooth" });
    }, [messages.length]);

    useEffect(() => {
        if (!activeSession) return;

        const handleStateChange = (state: IGameState) => {
            setMessages(state.messages ? [...state.messages] : []);
            setHostSessionId(state.hostSessionId ?? "");
        };

        if (activeSession.state) {
            handleStateChange(activeSession.state);
        }

        activeSession.onStateChange(handleStateChange);
        return () => {
            activeSession.onStateChange.remove(handleStateChange);
        };
    }, [activeSession]);

    if (!sessionContext) return null;

    const handleMessageSubmit = () => {
        const trimmed = content.trim();
        if (trimmed === "") return;

        activeSession?.send(SessionMessage.SEND_MESSAGE, trimmed);
        setContent("");
    };

    const handleContentChange = (event: ChangeEvent<HTMLInputElement>) => {
        setContent(event.currentTarget.value);
    };

    return (
        <Box className="w-md h-full p-10 self-start">
            <Stack
                className="h-full p-6 items-center rounded-lg bg-zinc-900/70 outline-3 outline-zinc-800"
                spacing={1.5}
                sx={{ boxShadow: `10px 10px 0 ${grey[800]}` }}
            >
                <Typography className={`${TEXT_COLOR} ${FONT_FAMILY} font-semibold! text-xl! self-start`}>Chat</Typography>
                <List className="w-full flex-1 rounded-lg overflow-auto scrollbar-thin scrollbar-thumb-zinc-700" ref={messageListRef}>
                    {messages.map((message, index) => (
                        <ChatMessage
                            sender={message.senderName}
                            content={message.content}
                            timestamp={message.timestamp}
                            isHost={hostSessionId === message.senderId}
                            isSelf={activeSession?.sessionId === message.senderId}
                            key={`${message.senderId}-${message.timestamp}-${index}`}
                        />
                    ))}
                </List>
                <Stack className="w-full justify-between items-center" direction={"row"} spacing={3}>
                    <CustomTextField
                        ref={textFieldRef}
                        value={content}
                        type={"text"}
                        color={"zinc"}
                        placeholder={"Enter message..."}
                        limit={50}
                        validation={"none"}
                        disableBoxShadow
                        onChange={handleContentChange}
                    />
                    <IconButton className="bg-zinc-800! outline-2! outline-zinc-500!" ref={submitButtonRef} onClick={handleMessageSubmit}>
                        <Send className={`size-4! ${TEXT_COLOR}`} />
                    </IconButton>
                </Stack>
            </Stack>
        </Box>
    );
}
