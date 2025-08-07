import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/ui/app-sidebar";

export default function SidebarWrapper({ children }: { children: React.ReactNode }) {
    return (
        <SidebarProvider>
            <div className="flex h-full w-full">
                <AppSidebar />
                <main className="flex-1 flex flex-col overflow-hidden">
                    <div className="flex-1 overflow-auto">
                        {children}
                    </div>
                </main>
            </div>
        </SidebarProvider>
    )
};