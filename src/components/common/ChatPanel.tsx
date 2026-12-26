import { Avatar, Box, IconButton, List, ListItem, Stack, Typography } from "@mui/material";
import { grey } from "@mui/material/colors";
import { FONT_FAMILY, TEXT_COLOR } from "../../constants/style";
import { useContext, useEffect, useRef, useState, type ChangeEvent } from "react";
import { CustomTextField } from "./CustomInput";
import { Close, Person, Send } from "@mui/icons-material";
import { SessionContext } from "../../contexts/SessionContext";
import { SessionMessage } from "../../enums/SessionMessage";
import type { IMessage } from "../../interfaces/IMessage";
import type { IGameState } from "../../interfaces/IGameState";
import FadeScrollArea from "./FadeScrollArea";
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
        <ListItem disableGutters className="py-1.5! min-w-0">
            <Stack className="w-full min-w-0" spacing={0.75}>
                <Stack className="w-full min-w-0 justify-between items-center pl-[42px] pr-0.5" direction={"row"} spacing={1}>
                    <Stack className="min-w-0 flex-1 items-center overflow-hidden" direction={"row"} spacing={0.75}>
                        <Typography className={`min-w-0 truncate text-xs! sm:text-sm! ${FONT_FAMILY} ${TEXT_COLOR}`}>
                            {sender}
                        </Typography>
                        {isHost && (
                            <Typography className={`shrink-0 text-xs! sm:text-sm! ${FONT_FAMILY} text-green-500 font-semibold!`}>
                                (Host)
                            </Typography>
                        )}
                        {isSelf && (
                            <Typography className={`shrink-0 text-xs! sm:text-sm! ${FONT_FAMILY} text-blue-500 font-semibold!`}>
                                (You)
                            </Typography>
                        )}
                    </Stack>
                    <Typography className={`shrink-0 text-[11px]! sm:text-xs! ${FONT_FAMILY} text-zinc-500`}>
                        {dayjs(timestamp).format("HH:mm:ss")}
                    </Typography>
                </Stack>
                <Stack className="w-full min-w-0 items-start" direction={"row"} spacing={1.25}>
                    <Avatar className="size-8! shrink-0 bg-zinc-800! border-2 border-zinc-600">
                        <Person className={`size-4.5! ${TEXT_COLOR}`} />
                    </Avatar>
                    <Box className="min-w-0 flex-1 px-3 py-2 bg-zinc-800 border-2 border-zinc-600 rounded-md">
                        <Typography className={`${FONT_FAMILY} ${TEXT_COLOR} text-xs! sm:text-sm! break-words [overflow-wrap:anywhere]`}>
                            {content}
                        </Typography>
                    </Box>
                </Stack>
            </Stack>
        </ListItem>
    );
}

type ChatPanelProps = {
    embedded?: boolean;
    onClose?: () => void;
};

export default function ChatPanel({ embedded = false, onClose }: ChatPanelProps) {
    const sessionContext = useContext(SessionContext);
    const activeSession = sessionContext?.activeSession ?? null;

    const messageScrollRef = useRef<HTMLDivElement | null>(null);
    const hasAutoScrolledRef = useRef(false);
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
        const scrollContainer = messageScrollRef.current;
        if (!scrollContainer || messages.length === 0) return;

        const behavior: ScrollBehavior = hasAutoScrolledRef.current ? "smooth" : "auto";
        hasAutoScrolledRef.current = true;
        scrollContainer.scrollTo({ top: scrollContainer.scrollHeight, behavior });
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

    const innerContent = (
        <Stack className="size-full min-h-0 min-w-0 items-stretch overflow-x-hidden" spacing={1.5}>
            {(!embedded || onClose) && (
                <Stack className="w-full min-w-0 justify-between items-center px-1" direction={"row"}>
                    <Typography className={`${TEXT_COLOR} ${FONT_FAMILY} font-semibold! text-lg! sm:text-xl!`}>
                        Chat
                    </Typography>
                    {onClose && (
                        <IconButton
                            size="small"
                            aria-label="Close chat"
                            className="bg-zinc-800! outline-2! outline-zinc-600!"
                            onClick={onClose}
                        >
                            <Close className={`size-4! ${TEXT_COLOR}`} />
                        </IconButton>
                    )}
                </Stack>
            )}
            <FadeScrollArea scrollRef={messageScrollRef} fadeSize={28} className="px-1 py-1">
                <List disablePadding className="w-full min-h-full flex flex-col py-1!">
                    {messages.length === 0 ? (
                        <Box className="w-full flex-1 flex items-center justify-center">
                            <Typography className={`${FONT_FAMILY} text-zinc-500 text-xs! sm:text-sm!`}>
                                No messages yet
                            </Typography>
                        </Box>
                    ) : (
                        messages.map((message, index) => (
                            <ChatMessage
                                sender={message.senderName}
                                content={message.content}
                                timestamp={message.timestamp}
                                isHost={hostSessionId === message.senderId}
                                isSelf={activeSession?.sessionId === message.senderId}
                                key={`${message.senderId}-${message.timestamp}-${index}`}
                            />
                        ))
                    )}
                </List>
            </FadeScrollArea>
            <Stack className="w-full min-w-0 justify-between items-center px-1 pt-1 pb-1" direction={"row"} spacing={1.5}>
                <Box className="min-w-0 flex-1">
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
                </Box>
                <IconButton
                    className="size-10! shrink-0 bg-zinc-800! outline-2! outline-zinc-500!"
                    ref={submitButtonRef}
                    onClick={handleMessageSubmit}
                >
                    <Send className={`size-4! ${TEXT_COLOR}`} />
                </IconButton>
            </Stack>
        </Stack>
    );

    if (embedded) {
        return <Box className="size-full min-h-0 min-w-0 flex flex-col overflow-hidden">{innerContent}</Box>;
    }

    return (
        <Box className="w-full md:w-84 lg:w-md h-full p-4 md:p-5 lg:p-10 self-start overflow-hidden">
            <Box
                className="size-full p-4 sm:p-6 rounded-lg bg-zinc-900/75 backdrop-blur-xs outline-3 outline-zinc-800 overflow-hidden"
                sx={{ boxShadow: `10px 10px 0 ${grey[800]}` }}
            >
                {innerContent}
            </Box>
        </Box>
    );
}
