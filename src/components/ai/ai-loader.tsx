'use client';
import { Assistant } from './ai';
import { useEffect, useState } from 'react';
import { useWalletStore } from '@/store/wallet-store';
import { useUserStore } from '@/store/user-store';
import { useChatStore } from '@/store/chat-store';

export async function fetchChatSession(userId: string, accountId: string | undefined, setChatSessions: (chatSessions: []) => void) {
    try {
        const response = await fetch(`/api/ai/chat?userID=${userId}`, {
            method: "GET",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Wallet ${accountId}`
            }
        });
        
        if (!response.ok) {
            const errorText = await response.text();
            console.log(`HTTP ${response.status}: ${errorText}`);
            return;
        }
        
        const data = await response.json();
        setChatSessions(data.chat.chatSessions);
    } catch (error) {
        console.error("Error fetching session ID:", error);
    }
};

/**
 * AssistantLoader Component
 * 
 * This component ensures that the Assistant is only rendered
 * after the wallet connection status is stable (connected) AND
 * the initial client-side hydration is complete.
 */
export function AssistantLoader() {
    const { isConnected, accountId } = useWalletStore();
    const { id: userId, } = useUserStore();
    const { setChatSessions } = useChatStore();
    const [ isClientReady, setIsClientReady ] = useState(false);

    // Ensure we only render on the client after initial mount
    useEffect(() => {
        if (userId) fetchChatSession(userId, accountId, setChatSessions);
        setIsClientReady(true);
        console.log("AssistantLoader: Client is ready.");
    }, []);

    // 1. Wait for client to be ready before checking status
    if (!isClientReady) {
        // console.log("AssistantLoader: Client not ready, delaying render check.");
        return null; // Render nothing during SSR/hydration
    }

    // 2. Once client is ready, check connection status
    if (!isConnected) {
        // console.log(`AssistantLoader: Wallet not connected (status: ${status}), delaying Assistant render.`);
        return null; // Render nothing if not connected
    }

    // 3. Client is ready AND wallet is connected
    // console.log("AssistantLoader: Client ready and wallet connected. Rendering Assistant.");
    return <Assistant />;
};