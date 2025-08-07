'use client';
import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { ArrowUp } from 'lucide-react';

import { PageWrapper } from '@/components/layout/PageWrapper';
import SidebarWrapper from '@/components/layout/SidebarWrapper';
import Header from '@/components/layout/Header';
import { AssistantLoader } from '@/components/ai/ai-loader';
import { useSidebarStore } from '@/store/sidebar-store';
import Payments from '@/components/transactions/payments';
import Scheduled from '@/components/transactions/scheduled';
import Requests from '@/components/transactions/requests';
import SmartContract from '@/components/smart-contract/smart-contract';

export default function DashboardPage() {
    return (
        <PageWrapper>
            <div className="flex flex-col min-h-screen bg-background">
                {/* Header - Fixed di atas */}
                <Header transparent />
                
                {/* Content Area dengan Sidebar */}
                <div className="flex-1 flex overflow-hidden">
                    <SidebarWrapper>
                        <DashboardContent />
                    </SidebarWrapper>
                </div>
            </div>
        </PageWrapper>
    );
};

const ROUTE_MAP = {
    assistant: AssistantLoader,
    'payment-send-payments': Payments,
    'payment-scheduled-payments': Scheduled,
    'payment-payment-requests': Requests,
    'contract': SmartContract
} as const;

function DashboardContent() {
    const { selected, setSelected } = useSidebarStore();
    const [showScrollTop, setShowScrollTop] = useState(false);

    function pageMapDisplay() {
        if (!selected) return <AssistantLoader />;
        
        // Normalize the selected value for better matching
        const normalizedSelected = selected.toLowerCase().replace(/\s+/g, '-');
        
        // Find the matching route
        const routeKey = Object.keys(ROUTE_MAP).find(key => 
            normalizedSelected.startsWith(key)
        );
        
        if (routeKey) {
            const Component = ROUTE_MAP[routeKey as keyof typeof ROUTE_MAP];
            return <Component />;
        }
        
        // Optional: Return a fallback component
        return <AssistantLoader />;
    }

    // Scroll detection
    useEffect(() => {
        const handleScroll = () => {
            const scrollTop = window.scrollY;
            const windowHeight = window.innerHeight;
            const documentHeight = document.documentElement.scrollHeight;
    
            // Show the button when the user has scrolled 40% of the page
            if (scrollTop > (documentHeight - windowHeight) * 0.4) {
                setShowScrollTop(true);
            } else {
                setShowScrollTop(false);
            }
        };
    
        window.addEventListener("scroll", handleScroll);
        return () => window.removeEventListener("scroll", handleScroll);
    }, []);    

    useEffect(() => {
        if (!selected) {
            setSelected('assistant-');
        }
    },[]);

    const scrollToTop = () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    return (
        <div className='flex flex-col h-full'>
            <main className="flex-1 p-6 motion-translate-y-in-[5px] motion-opacity-in-[0%] motion-duration-[0.5s] overflow-auto">
                {pageMapDisplay()}
            </main>

            
            {/* Scroll to Top Button */}
            <div
                className={`
                    fixed bottom-6 right-6 z-50 
                    transition-opacity duration-300 transform
                    ${showScrollTop ? 'opacity-100' : 'opacity-0 pointer-events-none'}
                `}
            >
                <button
                    onClick={scrollToTop}
                    className="bg-black text-white p-3 rounded-full shadow-lg hover:bg-gray-800 transition cursor-pointer"
                    aria-label="Scroll to top"
                >
                    <ArrowUp className="w-5 h-5" />
                </button>
            </div>

            <footer className="border-t py-6 bg-[#fafafa] px-4 sm:px-6 lg:px-8">
                <div className="w-full max-w-screen-4xl mx-auto">
                    <div className="flex flex-col md:flex-row justify-between items-center">
                        <div className="flex items-center gap-2 mb-4 md:mb-0">
                        <Image src="/hedera-hbar-logo.png" alt="Phaigo Logo" width={32} height={32} />

                        <span className="logo-text text-gray-800 text-lg">HederaFlow</span>
                        </div>
                        
                        <div className="flex items-center space-x-4 text-muted-foreground text-sm">
                        <span>&copy; {new Date().getFullYear()} HederaFlow</span>
                        <span>- Powered by <a href="https://www.hedera.com" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">HEDERA</a></span>
                        </div>
                    </div>
                </div>
            </footer>
        </div>
    );
}