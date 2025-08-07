import { getAccountBalance } from "@/lib/hashconnect";
import { AccountId, HbarUnit } from "@hashgraph/sdk";

interface fetchBalanceProps {
    accountId: string | undefined;
    accountIdObj: AccountId | null;
    isConnected: boolean;
};

export const fetchBalance = async ({ accountId, accountIdObj, isConnected }: fetchBalanceProps) : Promise<number> => {
    if (accountIdObj && accountId && isConnected) {
        const balance = await getAccountBalance(accountIdObj);
        const hbar = balance.hbars; // Hbar instance
        const hbarAmount = Number(hbar.to(HbarUnit.Hbar).toString());
        return hbarAmount;
    }
    
    return 0;
};