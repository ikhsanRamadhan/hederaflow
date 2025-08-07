'use client';
import { useRef, useEffect } from 'react';
import {
    Loader2,
} from 'lucide-react';
import { useAssistant } from './use-ai';
import { AssistantInput } from './ai-input';
import { AssistantMessage } from './ai-message';
import {
    Card,
    CardContent,
    CardFooter,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { LoadingDialog } from '@/components/ui/loading-dialog';

interface AssistantPageProps {
    className?: string;
};

export function Assistant({ className }: AssistantPageProps) {
    const {
        messages,
        isLoading,
        error,
        sendMessage,
        openModal,
        setOpenModal,
    } = useAssistant();
    const messagesEndRef = useRef<HTMLDivElement>(null);

    /* --- helper --- */
    const handleSendMessage = async (text: string) => {
        try {
            await sendMessage(text);
        } catch (err) {
            // eslint‑disable-next-line no-console
            console.error('⛔ Error in handleSendMessage:', err);
        }
    };

    /* --- auto‑scroll --- */
    useEffect(() => {
        if (messages.length > 1 && messagesEndRef.current) {
            messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
        }
    }, [messages]);

    return (
        <div className={cn('min-h-screen bg-transparent', className)}>
            <div className="mx-auto px-4 py-8">
                <div className="mx-auto max-w-6xl">
                    <Card className="h-auto flex flex-col shadow-lg">
                        {/* ---------- HEADER ---------- */}
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b p-4 bg-white">
                            <CardTitle className="text-xl font-semibold">HederaFlow Chat Assistant</CardTitle>
                        </CardHeader>

                        {/* ---------- MESSAGES ---------- */}
                        <CardContent className="flex-1 overflow-y-auto p-0">
                            <div className="flex flex-col divide-y divide-black/5 dark:divide-white/5">
                                {messages.map((m: any) => (
                                    <AssistantMessage
                                        key={m.id}
                                        role={m.role}
                                        content={m.content}
                                        actions={m.actions}
                                        timestamp={m.timestamp}
                                    />
                                ))}
                                
                                {isLoading && (
                                    <div className="flex items-center justify-center py-8">
                                        <Loader2 className="h-6 w-6 animate-spin text-blue-500" />
                                        <span className="ml-3 text-sm text-muted-foreground">
                                        Assistant is thinking...
                                        </span>
                                    </div>
                                )}
                                
                                <div ref={messagesEndRef} />
                            </div>
                        </CardContent>

                        {/* ---------- FOOTER / INPUT ---------- */}
                        <CardFooter className="border-t bg-white p-4 dark:bg-gray-800">
                            <div className="w-full">
                                <AssistantInput
                                    onSubmit={handleSendMessage}
                                    loading={isLoading}
                                    placeholder="Type your message here..."
                                    className="w-full"
                                />
                                {error && (
                                    <div className="mt-2 text-sm text-red-500">
                                        {error}
                                    </div>
                                )}
                            </div>
                        </CardFooter>
                    </Card>
                    <LoadingDialog openModal={openModal} setOpenModal={setOpenModal} />
                </div>
            </div>
        </div>
    );
}

export default Assistant;