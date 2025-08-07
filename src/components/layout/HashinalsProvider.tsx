'use client';
import { AccountId, Client, LedgerId, Status, TransactionReceipt } from '@hashgraph/sdk';
import { useWalletStore } from '@/store/wallet-store';
import { HashinalsWalletConnectSDK } from '@hashgraphonline/hashinal-wc';
import { BrowserHCSClient, HCS11Client } from '@hashgraphonline/standards-sdk';
import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { toast } from 'sonner';
import { useUserStore } from '@/store/user-store';
import { useSidebarStore } from '@/store/sidebar-store';
import { useChatStore } from '@/store/chat-store';

interface HashinalsContextType {
    sdk: HashinalsWalletConnectSDK | null;
    connect: () => Promise<void>;
    disconnect: () => Promise<void>;
    getAccountBalance: () => Promise<void>;
    transferHBAR: (toAccountId: string, amount: number) => Promise<TransactionReceipt | undefined>;
    executeTransaction: (transaction: any) => Promise<{ result?: TransactionReceipt; error?: string; } | undefined>;
    getClient: () => Promise<Client>;
    connectAgent: () => Promise<string | undefined>;
    sendMessage: (message: string) => Promise<false | { status: boolean; topicId: string; } | undefined>;
    getMessages: (topicId: string) => Promise<Message[]>;
    setAccountMemo: () => Promise<boolean>;
    checkUserProfile: () => Promise<boolean>;
}

export interface HcsRawMessage {
    sequence_number: number;
    consensus_timestamp?: string;
    operator_id?: string;
    payer?: string;
    data?: string | { [key: string]: any };
    m?: string;
    op?: string;
}

export interface Message {
    id: number;
    timestamp?: string;
    senderAccount: string;
    content: {
        text: string;
        [key: string]: any;
    };
    isFromUser: boolean;
    isLargeContent: boolean;
    memo?: string;
    raw: HcsRawMessage;
}

const HashinalsContext = createContext<HashinalsContextType>({} as HashinalsContextType);

export const projectId = process.env.NEXT_PUBLIC_PROJECT_ID || "";
const ACCOUNT_ID = process.env.NEXT_PUBLIC_HEDERA_ACCOUNT_ID || "";
const PRIVATE_KEY = process.env.NEXT_PUBLIC_HEDERA_PRIVATE_KEY || "";
const env = process.env.NEXT_PUBLIC_HEDERA_NETWORK || "testnet";

export const appMetadata = {
    name: "HederaFlow",
    description: "Seamless Smart Contracts & HBAR Payments, All in One Flow",
    url: "https://hederaflow-i33h.vercel.app/",
    icons: ["https://upload.wikimedia.org/wikipedia/commons/9/99/Sample_User_Icon.png"],
};


export function HashinalsProvider({ children }: { children: ReactNode }) {
    const { accountId, accountIdObj, setAll } = useWalletStore();
    const [sdk, setSdk] = useState<HashinalsWalletConnectSDK | null>(null);
    const [client, setClient] = useState<BrowserHCSClient | null>(null);

    const network = LedgerId.fromString(env);

    const initSDK = async () => {
        const instance = HashinalsWalletConnectSDK.getInstance();
        setSdk(instance);

        try {
            const existingAccount = await instance.initAccount(
                projectId,
                appMetadata
            );

            if (!existingAccount) {
                setAll({
                    accountId: undefined,
                    accountIdObj: null,
                    balance: '0',
                    isConnected: false
                })

                return;
            } else {
                const clientInstance = new BrowserHCSClient({
                    network: 'testnet',
                    hwc: instance,
                });

                setAll({
                    accountId: existingAccount.accountId,
                    accountIdObj: AccountId.fromString(existingAccount.accountId),
                    balance: existingAccount.balance,
                    isConnected: true,
                })

                clientInstance.clearCache();
                setClient(clientInstance);
            }
        } catch (error) {
            console.error('Failed to init wallet:', error);
            toast.error('Failed to init wallet');
        }
    };

    useEffect(() => {
        initSDK();
    }, []);

    // Connect Wallet
    const connect = async () => {
        await initSDK();
        if (!sdk) return;

        try {
            const { accountId, balance } = await sdk.connectWallet(projectId, appMetadata, network);


            // Create HCS client
            const client = new BrowserHCSClient({
                network: 'testnet',
                hwc: sdk,
            });

            setAll({
                accountId: accountId,
                accountIdObj: AccountId.fromString(accountId),
                balance: balance,
                isConnected: true,
                client: client
            });
        } catch (error) {
            console.error('Failed to connect wallet:', error);
            toast.error('Failed to connect wallet');
        }
    };

    // Disconnect Wallet
    const disconnect = async () => {
        await initSDK();
        if (!sdk) return;

        try {
            await sdk.disconnectWallet();
            setAll({
                accountId: undefined,
                accountIdObj: null,
                balance: '0',
                isConnected: false,
                client: null
            });

            const response = await fetch('/api/users/logout', {
                method: 'POST',
                credentials: 'include',
            });

            if (!response.ok) {
                throw new Error('Failed to logout');
            }

            useUserStore.getState().reset();
            useSidebarStore.getState().reset();
            useChatStore.getState().reset();
            ["user-storage", "sidebar-storage", "chat-storage"].forEach((key) =>
                localStorage.removeItem(key)
            );
        } catch (error) {
            console.error('Failed to disconnect wallet:', error);
            toast.error('Failed to disconnect wallet');
        }
    };

    // Get Account Balance
    const getAccountBalance = async () => {
        await initSDK();
        if (!sdk) return;

        try {
            const balance = await sdk.getAccountBalance();
            setAll({ balance });
        } catch (error) {
            console.error('Failed to get account balance:', error);
            toast.error('Failed to get account balance');
        }
    };

    // Transfer HBAR
    const transferHBAR = async (toAccountId: string, amount: number): Promise<TransactionReceipt | undefined> => {
        await initSDK();
        if (!sdk || !accountId) return;

        try {
            const result = await sdk.transferHbar(accountId, toAccountId, amount);

            await getAccountBalance();
            return result;
        } catch (error) {
            console.error('Failed to transfer HBAR:', error);
            toast.error('Failed to transfer HBAR');
            return undefined;
        }
    };

    // Execute Transaction
    const executeTransaction = async (transaction: any) => {
        if (!sdk) return;
        return sdk.executeTransactionWithErrorHandling(transaction, true);
    };

    const getClient = async (): Promise<Client> => {
        const client = Client.forTestnet();
        client.setOperator(ACCOUNT_ID, PRIVATE_KEY);
        return client;
    };

    // Set Account Memo
    const setAccountMemo = async (): Promise<boolean> => {
        await initSDK();
        if (!sdk || !accountIdObj) return false;
        const signer = sdk.dAppConnector.getSigner(accountIdObj);

        if (!signer) return false;

        const clientInstance = new HCS11Client({
            network: 'testnet',
            auth: {
                operatorId: accountId!,
                privateKey: PRIVATE_KEY
            }
        })

        if (!clientInstance) return false;   

        try {
            const personalProfile = clientInstance.createPersonalProfile(
                'nashki',
                {
                    inboundTopicId: '0.0.6410351',
                    outboundTopicId: '0.0.6410379'
                }
            )

            // Inscribe the profile with progress tracking
            const result = await clientInstance.inscribeProfile(personalProfile, {
                waitForConfirmation: true,
                progressCallback: (progressData) => {
                  // progressData includes:
                  // - stage: 'pending', 'processing', 'completed', or 'failed'
                  // - message: Human-readable status description
                  // - progressPercent: 0-100 completion percentage
                  // - details: Additional information (e.g., error messages)
                    
                    console.log(
                    `Inscribing: ${progressData.stage} - ${progressData.message} (${progressData.progressPercent}%)`
                    );
                },
            });

            console.log('Profile inscribed: ', result.error);
            if (!result.success) {
                toast.error('Failed to inscribe profile');
                return false;
            }

            const updateResult = await clientInstance.updateAccountMemoWithProfile(
                clientInstance.getOperatorId(), // Account to update
                result.profileTopicId // Profile topic ID
            );

            if (!updateResult.success) {
                throw new Error('Failed to set account memo');
            }
            console.log('Account memo set successfully: ', updateResult.result);
            toast.success('Account memo set successfully');
            return true;
        } catch (error) {
            console.error('Failed to set account memo:', error);
            toast.error('Failed to set account memo');
            return false;
        }
    };

    // Check user profile
    const checkUserProfile = async (): Promise<boolean> => {
        await initSDK();
        if (!sdk || !accountId || !accountIdObj) return false;
        const signer = sdk.dAppConnector.getSigner(accountIdObj);

        if (!signer) return false;

        const clientInstance = new HCS11Client({
            network: 'testnet',
            auth: {
                operatorId: accountId!,
                privateKey: PRIVATE_KEY
            }
        })

        if (!clientInstance) return false;

        try {
            const result = await clientInstance.fetchProfileByAccountId(accountId);

            if (!result.success) {
                throw new Error('Failed to check user profile');
            }

            console.log('Profile:', result.profile);

            return result.success;
        } catch (error) {
            console.error('Failed to check user profile:', error);
            toast.error('Failed to check user profile');
            return false;
        }
    }

    // Find Agent
    const findAgent = async () => {
        await initSDK();

        if (!client) return;
    
        try {
            const result = await fetch('/api/ai/agent', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
            });

            if (!result.ok) {
                throw new Error('Failed to find agent');
            }

            const data = await result.json();
    
            const agent = data.agent;

            console.log(`Found agent: ${agent.metadata.display_name}`);
            return agent;
        } catch (error) {
            console.error('Failed to find agent:', error);
            toast.error('Failed to find agent');
        }
    };

    // Monitor agent's outbound topic for connection confirmation
    const waitForConnectionConfirmation = async (
        outboundTopicId: string,
        timeoutSeconds = 3
    ) => {
        await initSDK();

        if (!client || !accountId) return;
        // Starting timestamp for new messages only
        const startTime = new Date();
        const endTime = new Date(startTime.getTime() + timeoutSeconds * 1000);
    
        // Poll until we find a connection confirmation or timeout
        while (new Date() < endTime) {
            try {
                // Get messages from agent's outbound topic
                const response = await client.getMessages(outboundTopicId);
        
                if (!response || !response.messages.length) {
                    console.log('No messages found, waiting...');
                    await new Promise((resolve) => setTimeout(resolve, 2000)); // Wait 2 seconds between polls
                    continue;
                }
        
                // Filter for connection confirmations for our account
                const confirmations = response.messages.filter(
                    (msg) =>
                        msg.op === 'connection_created' &&
                        msg.connected_account_id === accountId &&
                        new Date(msg.consensus_timestamp ? msg.consensus_timestamp : 0) > startTime
                );
        
                if (confirmations.length > 0) {
                    // Found a confirmation - get connection topic ID
                    const confirmation = confirmations[0];
                    return confirmation.connection_topic_id;
                }
        
                // No confirmation yet, wait before next poll
                await new Promise((resolve) => setTimeout(resolve, 2000));
            } catch (error) {
                console.error('Error polling for confirmation:', error);
                await new Promise((resolve) => setTimeout(resolve, 5000)); // Longer delay on error
            }
        }
    
        toast.error('Timed out waiting for connection confirmation');
    }

    // Connect to AI Agent
    const connectAgent = async (): Promise<string | undefined> => {
        await initSDK();
        const agent = await findAgent();
        if (!client || !agent || !accountIdObj) return;

        console.log('Connecting to AI agent with topic ID: ', agent.inboundTopicId);

        try {
            // Send connection request
            await client.submitConnectionRequest(
                agent.inboundTopicId,
                'Quick start connection request'
            );

            // Get connection request ID
            const connectionTopicId = await waitForConnectionConfirmation(agent.outboundTopicId);

            if (!connectionTopicId) {
                console.log('Failed to connect to agent');
                toast.error('Failed to connect to agent');
                return agent.inboundTopicId;
            }

            console.log('Connected to AI agent with topic ID: ', connectionTopicId);

            return connectionTopicId;
        } catch (error) {
            console.error('Failed to connect to agent:', error);
            toast.error('Failed to connect to agent: ' + error);
            return undefined;
        }
    };

    // Send message
    const sendMessage = async (message: string) => {
        await initSDK();
        const topicId = await connectAgent();
        if (!client || !accountIdObj || !topicId) return;

        console.log('Sending message...');

        try {
            // Send message
            const result = await client.sendMessage(
                topicId,
                JSON.stringify({ text: message })
            );

            console.log('Message sent successfully: ', result);

            if (result.status !== Status.Success) {
                console.error('Message send failed');
                toast.error('Message send failed');
                return false;
            }

            return { status: true, topicId: topicId };
        } catch (error) {
            console.error('Failed to send message:', error);
            toast.error('Failed to send message');
        }
    };

    // Get Messages
    const getMessages = async (topicId: string): Promise<Message[]> => {
        await initSDK();
        if (!client || !accountId) return [];

        console.log('Getting messages...');
        
        try {
            const result = await client.getMessages(topicId);
        
            if (!result || !result.messages.length) {
                console.error('No messages found');
                toast.error('No messages found');
                return [];
            }
        
            const formattedMessages = await Promise.all(
                result.messages.map(async (message: HcsRawMessage): Promise<Message | null> => {
                    if (message.op !== 'message' || !message.data) return null;
            
                    let content: { text: string; [key: string]: any } = { text: '' };
                    const isLargeContent = false;
            
                    if (typeof message.data === 'string' && message.data.startsWith('hcs://')) {
                        // Fetch hcs content
                        try {
                            const messageContent = await client.getMessageContent(message.data);
                            const decoded = typeof messageContent === 'string'
                                ? messageContent
                                : new TextDecoder().decode(messageContent);
                            message.data = decoded;
                        } catch {
                            message.data = '{"text":"[Content unavailable]"}';
                        }
                    }
                    
                    if (typeof message.data === 'string') {
                            try {
                                const parsed = JSON.parse(message.data);
                                content = {
                                    text: typeof parsed.text === 'string' ? parsed.text : String(message.data),
                                    ...parsed,
                                };
                            } catch {
                                content = { text: String(message.data) };
                            }
                    } else {
                        content = {
                            text: typeof message.data?.text === 'string' ? message.data.text : '[No text]',
                            ...message.data,
                        };
                    }
            
                    if (typeof content === 'string') {
                        try {
                            content = JSON.parse(content);
                        } catch {
                            content = { text: String(content) };
                        }
                    }
            
                    const operatorParts = message.operator_id?.split('@') || [];
                    const senderAccount = operatorParts[1] || message.payer || '';
            
                    return {
                        id: message.sequence_number,
                        timestamp: message.consensus_timestamp,
                        senderAccount,
                        content,
                        isFromUser: senderAccount === accountId,
                        isLargeContent,
                        memo: message.m,
                        raw: message,
                    };
                })
            );
        
            return formattedMessages
                .filter((msg): msg is Message => !!msg && !!msg.timestamp)
                .sort((a, b) =>
                    (a.timestamp ? new Date(a.timestamp).getTime() : 0) -
                    (b.timestamp ? new Date(b.timestamp).getTime() : 0)
                );
        } catch (error) {
            console.error('Failed to get messages:', error);
            toast.error('Failed to get messages');
            return [];
        }
    };

    return (
        <HashinalsContext.Provider
            value={{
                sdk,
                connect,
                disconnect,
                getAccountBalance,
                transferHBAR,
                executeTransaction,
                getClient,
                connectAgent,
                sendMessage,
                getMessages,
                setAccountMemo,
                checkUserProfile,
            }}
        >
            {children}
        </HashinalsContext.Provider>
    )
}

export const useHashinals = () => useContext(HashinalsContext);
