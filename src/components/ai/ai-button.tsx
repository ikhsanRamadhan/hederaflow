'use client';
import { Fragment, useEffect, useState } from "react";
import { RiRobot2Line } from "react-icons/ri";
import { ChevronDownIcon } from "lucide-react";
import { RiChatNewLine } from "react-icons/ri";
import {
    Accordion,
    AccordionContent,
    AccordionItem,
    AccordionTrigger,
} from "@/components/ui/accordion";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Button } from "../ui/button";
import { cn } from "@/lib/utils";
import { AssistantDropdown } from "./ai-dropdown";
import { useChatStore } from "@/store/chat-store";
import { useSidebarStore } from "@/store/sidebar-store";
import { useAssistant } from "./use-ai";
import { format } from "date-fns";

function isValidTimestamp(str: string): boolean {
    // Check if it's a numeric string with reasonable timestamp length (10-13 digits)
    const numericRegex = /^\d{10,13}$/;
    if (!numericRegex.test(str)) return false;
    
    // Check if it converts to a valid date
    const timestamp = Number(str);
    const date = new Date(timestamp);
    
    // Check if it's a reasonable date (not in the far past or future)
    const minDate = new Date('2000-01-01').getTime();
    const maxDate = new Date('2099-12-31').getTime();
    
    return !isNaN(date.getTime()) && timestamp >= minDate && timestamp <= maxDate;
};

export function formatTimestampToDateID(timestamp: string | number): string {
    const timestampStr = String(timestamp);
    
    // If it's not a valid timestamp, return as is
    if (!isValidTimestamp(timestampStr)) {
        return timestampStr;
    }
    
    const date = new Date(Number(timestamp));
    
    return format(date, "MMM d, yyyy h:mm a");
};

export default function AssistantButton() {
    const { chatSessions, setSessionId } = useChatStore();
    const { selected, setSelected, defaultValue, setDefaultValue } = useSidebarStore();
    const { startNewChat } = useAssistant();
    const [ sessionIds, setSessionIds ] = useState<string[]>([]);

    useEffect(() => {
        // Extract sessionId from each chat session
        const sessionIds = chatSessions.map((session: any) => session.sessionId);
        // invert array
        sessionIds.reverse();
        setSessionIds(sessionIds);
    }, [chatSessions]);

    return (
        <Accordion type="single" collapsible className="w-auto h-auto" defaultValue={defaultValue}>
            <AccordionItem value="assistant" className="border-none h-auto">
                <AccordionTrigger
                    className={cn(
                        "AccordionTrigger px-4 sm:px-6 lg:px-8 hover:no-underline [&>svg]:hidden cursor-pointer",
                        "bg-primary text-primary-foreground hover:bg-primary/90",
                        "rounded-md shadow transition-colors",
                        "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    )}
                    suppressHydrationWarning
                >
                    <div className="flex items-center justify-center gap-4 w-full">
                        <RiRobot2Line size={16} />
                        <span className="text-md">AI Agent</span>
                        <ChevronDownIcon
                            className="AccordionChevron ml-auto h-4 w-4 shrink-0 transition-transform duration-300"
                            aria-hidden
                        />
                    </div>
                </AccordionTrigger>
                <AccordionContent className="flex flex-col gap-4 text-balance px-2 py-4">
                    <ScrollArea className="h-auto w-full">
                        <div className="p-4">
                            <Button
                                variant='secondary'
                                size='default'
                                className="text-sm w-full cursor-pointer mb-2 sticky top-0"
                                onClick={() => {
                                    startNewChat();
                                    setDefaultValue('assistant');
                                }}
                            >
                                <RiChatNewLine /> New Chat
                            </Button>
                            {sessionIds.map((session) => (
                                <Fragment key={session}>
                                    <Button
                                        className={`w-full cursor-pointer group ${selected?.includes(session) ? 'bg-gray-200' : ''}`}
                                        variant={selected === session ? 'outline' : 'ghost'}
                                        size='default'
                                        onClick={() => {
                                            setSelected('assistant-' + session);
                                            setSessionId(session);
                                            setDefaultValue('assistant');
                                        }}
                                    >
                                        <div className="flex items-center justify-center gap-4 w-full">
                                            <span className="text-md">{formatTimestampToDateID(session)}</span>
                                            <AssistantDropdown sessionId={session} />
                                        </div>
                                    </Button>
                                    <Separator className="my-2" />
                                </Fragment>
                            ))}
                        </div>
                    </ScrollArea>
                </AccordionContent>
            </AccordionItem>
        </Accordion>
    );
};