'use client';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { RefreshCw } from "lucide-react";

interface LoadingDialogProps {
    openModal: boolean;
    setOpenModal: (openModal: boolean) => void;
};

export function LoadingDialog( { openModal, setOpenModal }: LoadingDialogProps ) {

    return (
        <>
        <Dialog open={openModal} onOpenChange={setOpenModal}>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader className="flex">
                    <DialogTitle className="text-center">Please Wait...</DialogTitle>
                </DialogHeader>

                <DialogDescription className="flex justify-center py-6">
                    <RefreshCw className="h-8 w-8 animate-spin text-gray-600" />
                </DialogDescription>
            </DialogContent>
        </Dialog>
        </>
    );
};
