'use client';
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { useUserStore } from "@/store/user-store";
import { useWalletStore } from "@/store/wallet-store";
import { useChatStore } from "@/store/chat-store";
import { useSidebarStore } from "@/store/sidebar-store";
import { formatTimestampToDateID } from '@/components/ai/ai-button';
import { fetchChatSession } from "@/components/ai/ai-loader";

interface SessionDeleteProps {
    sessionId: string;
    open: boolean;
    setOpen: (open: boolean) => void;
};

export function SessionDeleteDialog( { sessionId, open, setOpen }: SessionDeleteProps ) {
    const { id: userId } = useUserStore();
    const { accountId } = useWalletStore();
    const { setChatSessions } = useChatStore();
    const { setSelected } = useSidebarStore();
    const [isLoading, setIsLoading] = useState(false);

    const handleDelete = async () => {
        try {
            setIsLoading(true);
            const response = await fetch("/api/ai/chat", {
                method: "DELETE",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Wallet ${accountId}`
                },
                body: JSON.stringify({
                    userID: userId,
                    sessionId: sessionId,
                })
            });

            if (!response.ok) {
                const errorText = await response.text();
                toast.error(`${response.status}: ${errorText}`);
                setIsLoading(false);
                return;
            }
            
            console.log(`✅ Chat session ${sessionId} deleted`);

            await fetchChatSession(userId, accountId, setChatSessions);
            setSelected('assistant-');
            toast.success(`Successfully Deleted ${formatTimestampToDateID(sessionId)}`);
            setIsLoading(false);
            setOpen(false);
        } catch (error) {
            console.error('Error during logout:', error);
            toast.error(`Failed to delete ${formatTimestampToDateID(sessionId)}`);
        }
    };

    return (
        <>
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader className="flex">
                    <DialogTitle className="text-center">Delete Chat Session</DialogTitle>
                </DialogHeader>

                <DialogDescription className="text-center mt-4 font-medium text-md">
                    Are you sure you want to delete {formatTimestampToDateID(sessionId)}?
                </DialogDescription>

                <DialogFooter className="sm:justify-center gap-4">
                    <Button className="bg-red-500 cursor-pointer" onClick={() => handleDelete()} disabled={isLoading}>
                        Delete
                    </Button>
                    <Button className="cursor-pointer" variant="outline" onClick={() => setOpen(false)}>
                        Cancel
                    </Button>
                </DialogFooter>

            </DialogContent>
        </Dialog>
        </>
    );
};
