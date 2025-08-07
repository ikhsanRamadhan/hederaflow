/* eslint-disable @typescript-eslint/no-unused-vars */
"use client";
import {
    SendIcon,
    Loader2,
} from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useAutoResizeTextarea } from "@/hooks/use-auto-resize-textarea";

interface AssistantInputProps {
    id?: string;
    placeholder?: string;
    minHeight?: number;
    maxHeight?: number;
    loading?: boolean;
    onSubmit?: (text: string, action?: string) => void;
    className?: string;
};

export function AssistantInput({
    id = "assistant-input",
    placeholder = "How can I help you?",
    minHeight = 100,
    maxHeight = 200,
    loading = false,
    onSubmit,
    className
}: AssistantInputProps) {
    const [ inputValue, setInputValue ] = useState("");
    const [ selectedItem, setSelectedItem ] = useState<string | null>(null);
    const lastLoadingState = useRef(loading);

    // Keep track of the last loading state
    useEffect(() => {
        lastLoadingState.current = loading;
    }, [loading]);

    const { textareaRef, adjustHeight } = useAutoResizeTextarea({
        minHeight,
        maxHeight,
    });

    const handleSubmit = () => {
        // Immediately check loading state to avoid any race conditions
        const isCurrentlyLoading = lastLoadingState.current;
        
        if (inputValue.trim() && !isCurrentlyLoading) {
            onSubmit?.(inputValue, selectedItem ?? undefined);
            setInputValue("");
            setSelectedItem(null);
            adjustHeight(true);
        } else {
            console.log("❌ AssistantInput - Not submitting. Empty input or loading:", 
                        !inputValue.trim() ? "empty input" : "loading");
        }
    };

    // Reset textarea height on window resize
    useEffect(() => {
        const handleResize = () => adjustHeight(true);
        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, [adjustHeight]);

    return (
        <div className={cn("w-full py-4", className)}>
            <div className="relative max-w-4xl w-full mx-auto">
                <div className="relative border border-black/10 dark:border-white/10 focus-within:border-black/20 dark:focus-within:border-white/20 rounded-2xl bg-black/[0.03] dark:bg-white/[0.03]">
                    <div className="flex flex-col">
                        <div
                            className="overflow-y-auto"
                            style={{ maxHeight: `${maxHeight}px` }}
                        >
                            <Textarea
                                ref={textareaRef}
                                id={id}
                                placeholder={placeholder}
                                className={cn(
                                    "max-w-4xl w-full rounded-2xl pr-10 pt-3 pb-3 placeholder:text-black/70 dark:placeholder:text-white/70 border-none focus:ring text-black dark:text-white resize-none text-wrap bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 leading-[1.2]",
                                    `min-h-[${minHeight}px] max-h-[${maxHeight}px]`
                                )}
                                value={inputValue}
                                disabled={loading}
                                onChange={(e) => {
                                    setInputValue(e.target.value);
                                    adjustHeight();
                                }}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter" && !e.shiftKey) {
                                        console.log("⌨️ AssistantInput - Enter key pressed for submission");
                                        e.preventDefault();
                                        handleSubmit();
                                    }
                                }}
                                data-loading={loading ? "true" : "false"}
                            />
                        </div>

                        <div className="h-12 bg-transparent flex items-center">
                            <button
                                type="button"
                                onClick={handleSubmit}
                                disabled={!inputValue.trim() || loading}
                                className={cn(
                                    "absolute right-3 bottom-3 p-2 rounded-full cursor-pointer",
                                    "transition-all duration-200",
                                    inputValue.trim() && !loading
                                        ? "bg-blue-500 text-white hover:bg-blue-600"
                                        : "bg-gray-200 text-gray-400 dark:bg-gray-700 dark:text-gray-500 cursor-not-allowed"
                                )}
                                aria-label={loading ? "Loading" : "Send message"}
                                data-loading={loading ? "true" : "false"}
                            >
                                {loading ? (
                                    <Loader2 className="w-4 h-4 animate-spin text-blue-300" />
                                ) : (
                                    <SendIcon className="w-4 h-4" />
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
