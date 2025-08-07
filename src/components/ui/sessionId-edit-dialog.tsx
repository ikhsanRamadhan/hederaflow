'use client';
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    Form,
    FormControl,
    FormDescription,
    FormField,
    FormItem,
    FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { formatTimestampToDateID } from '@/components/ai/ai-button';
import { useWalletStore } from "@/store/wallet-store";
import { useUserStore } from "@/store/user-store";
import { useChatStore } from "@/store/chat-store";
import { fetchChatSession } from "@/components/ai/ai-loader";
import { useSidebarStore } from "@/store/sidebar-store";

interface SessionEditProps {
    open: boolean;
    setOpen: (open: boolean) => void;
    sessionId: string;
};

const FormSchema = z.object({
    chatname: z.string().min(1, {
        message: "Chat session name must be at least 1 characters.",
    })
});

export function SessionEditDialog( { open, setOpen, sessionId }: SessionEditProps ) {
    const { accountId } = useWalletStore();
    const { id: userId } = useUserStore();
    const { setChatSessions } = useChatStore();
    const { setSelected } = useSidebarStore();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [chatnameAvailable, setChatnameAvailable] = useState<boolean | null>(null);
    const [checking, setChecking] = useState(false);
    const form = useForm<z.infer<typeof FormSchema>>({
        resolver: zodResolver(FormSchema),
        defaultValues: {
            chatname: "",
        },
    });

    const chatname = useWatch({ control: form.control, name: "chatname" });

    useEffect(() => {
        if (!chatname || chatname.length < 2) {
            setChatnameAvailable(null);
            return;
        }

        const checkUsername = setTimeout(async () => {
            setChecking(true);
            try {
                const response = await fetch(`/api/ai/chat?userID=${userId}&sessionID=${form.getValues("chatname")}`, {
                    method: "GET",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Wallet ${accountId}`
                    }
                });

                const data = await response.json();
                const available = data.chat && data.chat.chatSessions.length > 0 ? false : true;
                setChatnameAvailable(available);

                if (!available) {
                    form.setError("chatname", {
                        type: "manual",
                        message: "Chat session name cannot be same with existing chat session name.",
                    });
                } else {
                    form.clearErrors("chatname");
                }
            } catch (err) {
                console.error("Error checking username:", err);
                setChatnameAvailable(null);
            } finally {
                setChecking(false);
            }
        }, 500);

        return () => clearTimeout(checkUsername);
    }, [chatname, form]);

    const onSubmit = async (values: z.infer<typeof FormSchema>) => {
        try {
            setIsSubmitting(true);
            const response = await fetch("/api/ai/chat", {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Wallet ${accountId}`
                },
                body: JSON.stringify({
                    userID: userId,
                    sessionId: sessionId,
                    newSessionId: values.chatname
                })
            });

            if (!response.ok) {
                const errorText = await response.text();
                toast.error(`${response.status}: ${errorText}`);
                return;
            }

            await fetchChatSession(userId, accountId, setChatSessions);
            setSelected('assistant-' + values.chatname);
            console.log("✅ Chat session name updated:", values.chatname);
            toast.success('Successfully Updated Chat Session Name');
            form.reset();
            setOpen(false);
        } catch (error) {
            console.error('Error during chat session name update:', error);
            toast.error('Error updating chat session name');
        } finally {
            setIsSubmitting(false);
        }
    };

    const onCancel = () => {
        setOpen(false);
        form.reset();
    };

    return (
        <>
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader className="flex">
                    <DialogTitle className="text-center">Edit Chat Session Name</DialogTitle>
                </DialogHeader>

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                        <FormField
                            control={form.control}
                            name="chatname"
                            render={({ field }) => (
                                <FormItem>
                                    <FormControl>
                                    <Input type="text" placeholder={formatTimestampToDateID(sessionId)} {...field} />
                                    </FormControl>
                                    <FormDescription >
                                        {checking
                                            ? "Checking..."
                                            : chatnameAvailable === true
                                            ? ""
                                            : ""}
                                    </FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <DialogFooter className="sm:justify-center gap-4 pt-4">
                            <Button
                                type="submit"
                                disabled={isSubmitting}
                                className="cursor-pointer"
                            >
                                {isSubmitting ? "Saving..." : "Save"}
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={onCancel}
                                className="cursor-pointer"
                            >
                                Cancel
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
        </>
    );
};