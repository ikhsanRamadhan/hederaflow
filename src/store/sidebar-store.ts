import { create } from "zustand";
import { persist } from "zustand/middleware";

interface SidebarState {
    selected: string | undefined;
    setSelected: (selected: string | undefined) => void;
    defaultValue: string | undefined;
    setDefaultValue: (defaultValue: string | undefined) => void;
    reset: () => void;
};

const initialState = {
    selected: undefined,
    defaultValue: undefined
};

export const useSidebarStore = create<SidebarState>()(
    persist(
        (set) => ({
            ...initialState,
            setSelected: (selected: string | undefined) => set({ selected }),
            setDefaultValue: (defaultValue: string | undefined) => set({ defaultValue }),
            reset: () => set(initialState),
        }),
        {
            name: "sidebar-storage",
        }
    )
);