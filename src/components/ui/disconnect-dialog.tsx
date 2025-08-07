/* eslint-disable @typescript-eslint/no-unused-vars */
'use client';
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
import { useRouter } from "next/navigation";
import { useHashinals } from "../layout/HashinalsProvider";

interface DisconnectButtonProps {
    isConnected: boolean;
    open: boolean;
    setOpen: (open: boolean) => void;
};

export function DisconnectButton( { isConnected, open, setOpen }: DisconnectButtonProps ) {
    const router = useRouter();
    const { disconnect } = useHashinals();

    const handleLogOut = async () => {
        try {
            await disconnect();

            toast.success('Successfully Logged Out');
            setOpen(false);
            router.push('/');
        } catch (error) {
            console.error('Error during logout:', error);
            toast.error('Error disconnecting wallet');
        }
    };

    return (
        <>
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader className="flex">
                    <DialogTitle className="text-center">Disconnect Wallet</DialogTitle>
                </DialogHeader>

                <DialogDescription className="text-center mt-4 font-medium text-md">
                    Are you sure you want to log out?
                </DialogDescription>

                <DialogFooter className="sm:justify-center gap-4">
                    <Button className="cursor-pointer" onClick={() => handleLogOut()}>
                        Log out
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
