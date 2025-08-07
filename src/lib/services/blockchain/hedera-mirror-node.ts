function formatEntityId(id: string): string {
    const [prefix, rest] = id.split('@');
    if (!rest) return id;

    const [seconds, nanos] = rest.split('.');
    return `${prefix}-${seconds}-${nanos}`;
};

const MIRROR_NODE = 'https://testnet.mirrornode.hedera.com/api/v1';

export class HederaMirrorNodeService {
    async getTransactionStatus(transactionId: string) {
        try {
            const formattedTxId = formatEntityId(transactionId);
            const response = await fetch(`${MIRROR_NODE}/transactions/${formattedTxId}`);
            const data = await response.json();
            const result = data.transactions[0].result;
            return result;
        } catch (error) {
            console.log('Error fetching transaction:', error);
            throw error;
        }
    }

    async getScheduledTransactionStatus(transactionId: string) {
        try {
            const formattedTxId = formatEntityId(transactionId);
            const response = await fetch(`${MIRROR_NODE}/transactions/${formattedTxId}`);
            const data = await response.json();
            const result = data.transactions[1].result;
            return result;
        } catch (error) {
            console.log('Error fetching scheduled transaction:', error);
            throw error;
        }
    }

    async fetchAccountIdFromEvm(evmAddress: string): Promise<string | null> {
        const res = await fetch(`${MIRROR_NODE}/accounts/${evmAddress}`);
        if (!res.ok) {
            const errorText = await res.text();
            console.log("Mirror Node Error:", res.status, errorText);
        }
        const data = await res.json();
        return data.account ?? null;
    }

    async fetchContractIdFromEvm(evmAddress: string): Promise<string | null> {
        try {
            const res = await fetch(`${MIRROR_NODE}/contracts/${evmAddress}`);
            if (!res.ok) {
                const errorText = await res.text();
                console.error("Mirror Node Error:", res.status, errorText);
                return null;
            }
            const data = await res.json();
            return data.contract_id ?? null;
        } catch (error) {
            console.error("Error fetching contract ID:", error);
            return null;
        }
    }

    async fetchEvmAddressFromAccountId(accountId: string): Promise<string | null> {
        const res = await fetch(`${MIRROR_NODE}/accounts/${accountId}`);
        if (!res.ok) {
            const errorText = await res.text();
            console.error("Mirror Node Error:", res.status, errorText);
        }
        const data = await res.json();
        return data.evm_address ?? null;
    }
};

export const hederaMirrorNodeService = new HederaMirrorNodeService();