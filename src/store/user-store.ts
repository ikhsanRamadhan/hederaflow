import { create } from "zustand";
import { persist } from "zustand/middleware";
import { encryptId, decryptId } from "@/lib/crypto";

interface UserState {
    id: string;
    setId: (id: string) => void;
    hasHydrated: boolean;
    setHasHydrated: (hydrated: boolean) => void;
    reset: () => void;
}

const initialState = {
    id: "",
    hasHydrated: false,
};

export const useUserStore = create<UserState>()(
    persist(
        (set) => ({
            ...initialState,
            setId: (id) => set({ id }),
            setHasHydrated: (v) => set({ hasHydrated: v }),
            reset: () => set(initialState),
        }),
        {
            name: "user-storage",
            // Transform data sebelum disimpan ke localStorage
            storage: {
                getItem: (name) => {
                    const str = localStorage.getItem(name);
                    if (!str) return null;
                    
                    try {
                        const parsed = JSON.parse(str);
                        // Dekripsi id saat membaca dari localStorage
                        if (parsed.state && parsed.state.id) {
                            parsed.state.id = decryptId(parsed.state.id);
                        }
                        return parsed;
                    } catch (error) {
                        console.error('Error parsing stored data:', error);
                        return null;
                    }
                },
                setItem: (name, value) => {
                    try {
                        // Clone value untuk menghindari mutasi original state
                        const clonedValue = JSON.parse(JSON.stringify(value));
                        
                        // Enkripsi id sebelum menyimpan ke localStorage
                        if (clonedValue.state && clonedValue.state.id) {
                            clonedValue.state.id = encryptId(clonedValue.state.id);
                        }
                        
                        localStorage.setItem(name, JSON.stringify(clonedValue));
                    } catch (error) {
                        console.error('Error storing data:', error);
                    }
                },
                removeItem: (name) => localStorage.removeItem(name),
            },
            onRehydrateStorage: () => (state) => {
                state?.setHasHydrated(true);
            },
        }
    )
);