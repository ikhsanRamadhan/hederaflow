import { create } from "zustand";
import { persist } from "zustand/middleware";

interface ChatState {
    sessionId: string | undefined;
    setSessionId: (sessionId: string | undefined) => void;
    chatSessions: any[];
    setChatSessions: (chatSessions: []) => void;
    hasHydrated: boolean;
    setHasHydrated: (hydrated: boolean) => void;
    reset: () => void;
};

const initialState = {
    sessionId: undefined,
    chatSessions: [],
    hasHydrated: false,
};

export const useChatStore = create<ChatState>()(
    persist(
        (set) => ({
            ...initialState,
            setSessionId: (sessionId: string | undefined) => set({ sessionId }),
            setChatSessions: (chatSessions: []) => set({ chatSessions: chatSessions }),
            setHasHydrated: (v) => set({ hasHydrated: v }),
            reset: () => set(initialState),
        }),
        {
            name: "chat-storage",
            onRehydrateStorage: () => (state) => {
                state?.setHasHydrated(true);
            },
        }
    )
);
