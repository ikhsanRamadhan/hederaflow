import { AccountBalanceQuery, AccountId, LedgerId, Transaction, Client, } from "@hashgraph/sdk";
import { HashConnect } from "hashconnect";

const env = process.env.HEDERA_NETWORK || "testnet";
const appMetadata = {
    name: "HederaFlow",
    description: "Seamless Smart Contracts & HBAR Payments, All in One Flow",
    icons: ["https://upload.wikimedia.org/wikipedia/commons/9/99/Sample_User_Icon.png"],
    url: "https://hederaflow-i33h.vercel.app/",
};

const projectId = process.env.NEXT_PUBLIC_PROJECT_ID || "";
const ACCOUNT_ID = process.env.NEXT_PUBLIC_HEDERA_ACCOUNT_ID || "";
const PRIVATE_KEY = process.env.NEXT_PUBLIC_HEDERA_PRIVATE_KEY || "";

const client = Client.forTestnet();

export const hc = new HashConnect(
    LedgerId.fromString(env),
    projectId,
    appMetadata,
    true,
);

export const getConnectedAccountIds = () => {
    return hc.connectedAccountIds;
};

let hcInitialized = false;

export const checkNetworkHealth = async () => {
    try {
        // Test with a simple query
        const query = new AccountBalanceQuery()
            .setAccountId(AccountId.fromString("0.0.2")); // Treasury account
        
        const balance = await query.execute(client);
        console.log("Network is healthy, treasury balance:", balance.hbars.toString());
        return true;
    } catch (error) {
        console.error("Network health check failed:", error);
        return false;
    }
};

export const hcInitPromise = (async () => {
    if (!hcInitialized) {
        hcInitialized = true;
        try {
            await hc.init();
            console.log("HashConnect initialized successfully");
            
            // Test network connectivity
            const isHealthy = await checkNetworkHealth();
            if (!isHealthy) {
                console.warn("Network connectivity issues detected");
            }
        } catch (error) {
            console.error("HashConnect initialization failed:", error);
            throw error;
        }
    }
})();

export const getAccountBalance = async (accountId: AccountId) => {
    await hcInitPromise;

    const query = new AccountBalanceQuery()
        .setAccountId(accountId);
    
    const accountBalance = await query.execute(client);

    return accountBalance;
};

export const signTransaction = async (
    accountIdForSigning: AccountId,
    trans: Transaction
) => {
    await hcInitPromise;

    const accountIds = getConnectedAccountIds();

    if (!accountIds) {
        throw new Error("No connected accounts");
    }

    const isAccountIdForSigningPaired = accountIds.some(
        (id) => id.toString() === accountIdForSigning.toString()
    );

    if (!isAccountIdForSigningPaired) {
        throw new Error(`Account ${accountIdForSigning} is not paired`);
    }

    const result = await hc.signTransaction(accountIdForSigning as any, trans as any);
    return result;
};

export const executeTransaction = async (
    accountIdForSigning: AccountId,
    trans: Transaction
) => {
    await hcInitPromise;

    const accountIds = getConnectedAccountIds();

    if (!accountIds) {
        throw new Error("No connected accounts");
    }

    const isAccountIdForSigningPaired = accountIds.some(
        (id) => id.toString() === accountIdForSigning.toString()
    );
    if (!isAccountIdForSigningPaired) {
        throw new Error(`Account ${accountIdForSigning} is not paired`);
    }

    const result = await hc.sendTransaction(accountIdForSigning as any, trans as any);
    return result;
};

export const signMessages = async (
    accountIdForSigning: AccountId,
    message: string
) => {
    await hcInitPromise;

    const accountIds = getConnectedAccountIds();

    if (!accountIds) {
        throw new Error("No connected accounts");
    }

    const isAccountIdForSigningPaired = accountIds.some(
        (id) => id.toString() === accountIdForSigning.toString()
    );

    if (!isAccountIdForSigningPaired) {
        throw new Error(`Account ${accountIdForSigning} is not paired`);
    }

    const result = await hc.signMessages(accountIdForSigning as any, message);
    return result;
};

export const getClient = async (): Promise<Client> => {
    const client = Client.forTestnet();
    client.setOperator(ACCOUNT_ID, PRIVATE_KEY);
    return client;
};
