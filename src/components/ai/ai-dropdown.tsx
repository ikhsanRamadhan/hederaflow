import { HiDotsHorizontal } from "react-icons/hi";
import { LuPencil } from "react-icons/lu";
import { FaRegTrashAlt } from "react-icons/fa";
import { useState } from "react";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { SessionEditDialog } from "@/components/ui/sessionId-edit-dialog";
import { SessionDeleteDialog } from "@/components/ui/sessionId-delete-dialog";

interface AIDropdownProps {
    sessionId: string;
};

export function AssistantDropdown({ sessionId }: AIDropdownProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [openEditDialog, setOpenEditDialog] = useState(false);
    const [openDeleteDialog, setOpenDeleteDialog] = useState(false);
    
    return (
        <DropdownMenu onOpenChange={setIsOpen}>
            <DropdownMenuTrigger asChild>
                <div className={cn(
                    "ml-auto h-4 w-4 shrink-0 transition-opacity duration-200",
                    isOpen ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                )}>
                    <HiDotsHorizontal />
                </div>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="flex justify-around items-center" align="start">
                <DropdownMenuGroup className="w-full">
                    <DropdownMenuItem onClick={() => setOpenEditDialog(true)} className="flex justify-center items-center cursor-pointer">
                        <LuPencil />
                        Rename
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setOpenDeleteDialog(true)} className="flex justify-center items-center cursor-pointer text-red-600 hover:bg-red-300 focus:bg-red-100 focus:text-red-600 hover:text-red-600">
                        <FaRegTrashAlt className="text-red-600"/>
                        Delete
                    </DropdownMenuItem>
                </DropdownMenuGroup>
            </DropdownMenuContent>
            <SessionEditDialog open={openEditDialog} setOpen={setOpenEditDialog} sessionId={sessionId} />
            <SessionDeleteDialog open={openDeleteDialog} setOpen={setOpenDeleteDialog} sessionId={sessionId} />
        </DropdownMenu>
    )
};