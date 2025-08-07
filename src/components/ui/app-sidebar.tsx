/* eslint-disable @typescript-eslint/no-unused-vars */
"use client";
import {
    Sidebar,
    SidebarContent,
    SidebarGroup,
} from "@/components/ui/sidebar";
import AssistantButton from "@/components/ai/ai-button";
import TxButton from "@/components/transactions/tx-button";
import ScButton from "@/components/smart-contract/sc-button";

export function AppSidebar() {

    return (
        <Sidebar variant="sidebar" collapsible='none' className="h-full">
            <SidebarContent className="flex-1 overflow-auto mt-2">
                <SidebarGroup>
                    {/* Assistant items */}
                    <AssistantButton />
                </SidebarGroup>
                <SidebarGroup>
                    {/* Payment items */}
                    <TxButton />
                </SidebarGroup>
                <SidebarGroup>
                    {/* Smart Contract items */}
                    <ScButton />
                </SidebarGroup>
            </SidebarContent>
        </Sidebar>
    )
};