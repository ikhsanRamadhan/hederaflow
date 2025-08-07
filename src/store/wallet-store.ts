import { AccountId } from "@hashgraph/sdk";
import { create } from "zustand";
import { BrowserHCSClient } from '@hashgraphonline/standards-sdk';

interface WalletState {
    accountId: string | undefined;
    accountIdObj: AccountId | null;
    balance: string;
    isConnected: boolean;
    client: BrowserHCSClient | null;
    setAll: (payload: Partial<WalletState>) => void;
};

export const useWalletStore = create<WalletState>((set) => ({
    accountId: undefined,
    accountIdObj: null,
    balance: '0',
    isConnected: false,
    client: null,
    setAll: (payload) => set((state) => ({ ...state, ...payload })),
}));
