/* eslint-disable @typescript-eslint/no-unused-vars */
"use client";
import { useState, useEffect, useRef, ReactNode, useCallback } from "react";
import { CreditCard, ExternalLink, FileText, Code, Download } from "lucide-react";
import { useWalletStore } from "@/store/wallet-store";
import { useUserStore } from "@/store/user-store";
import { useChatStore } from "@/store/chat-store";
import { useSidebarStore } from "@/store/sidebar-store";
import { fetchChatSession } from "./ai-loader";
import { 
    AccountId, Client, 
    ContractFunctionParameters, 
    ContractId,
    FileAppendTransaction, 
    FileCreateTransaction, 
    Hbar, PublicKey, 
    ScheduleCreateTransaction, 
    Signer, Status, Timestamp,
    TransactionId, TransactionReceiptQuery, 
    TransferTransaction,
} from "@hashgraph/sdk";
import { toast } from "sonner";
import { useHederaAgentKit } from "@/lib/ai/hedera-agent-kit";
import { hederaMirrorNodeService } from "@/lib/services/blockchain/hedera-mirror-node";
import { getExecutionTime } from "@/lib/services/convert-execution-time";
import { useHashinals } from "../layout/HashinalsProvider";

// ---> Define type for response data
interface AssistantResponseData {
    text: string;
    functionName?: string;
    functionArgs?: {
        // Payment args
        recipient?: string;
        amount?: string;
        description?: string;
        executionTime?: number;
        executionUnit?: "minutes" | "hours" | "days";
        // Smart contract args
        contractName?: string;
        solidityCode?: string;
        constructorArgs?: string[];
        initialMembers?: string[];
        quorumPercentage?: number;
        votingDuration?: number;
        templateType?: "dao" | "token" | "multisig" | "custom";
        customization?: {
            quorumPercentage?: number;
            votingDuration?: number;
            initialMembers?: string[];
        };
        abi?: any[];
        bytecode?: string;
        [key: string]: unknown;
    };
    contractId?: string;
    transactionHash?: string;
    template?: string;
    intent?: string;
    requestId?: string;
}

type MessageRole = "assistant" | "user";

interface MessageAction {
    label: string;
    href?: string;
    onClick?: () => void;
    isPrimary?: boolean;
    icon?: ReactNode;
    iconName?: string;
}

interface MessageForDatabase {
    id: string;
    role: MessageRole;
    content: string;
    hasActions?: number;
    actions?: MessageAction[];
    timestamp: Date;
}

export interface Message {
    id: string;
    role: MessageRole;
    content: string;
    timestamp: Date;
    actions?: MessageAction[];
}

interface AssistantState {
    messages: Message[];
    isLoading: boolean;
    error: string | null;
    sendMessage: (message: string) => Promise<void>;
    startNewChat: () => void;
    currentSessionId: string | undefined;
    openModal: boolean;
    setOpenModal: (open: boolean) => void;
}

// Safety timeout in milliseconds - will force loading to false if it gets stuck
const LOADING_SAFETY_TIMEOUT = 10000;

// Welcome message for reset
const WELCOME_MESSAGE: Message = {
    id: "welcome",
    role: "assistant",
    content: "Hello! I’m your HederaFlow AI Assistant. I can instantly deploy smart contracts, schedule or send HBAR payments, generate payment-request QR codes, and explain any contract you’ve deployed. Need to view, manage, or automate on-chain operations? Just tell me what you want—whether it’s a one-off transfer, a recurring payout, or a deep dive into your contract’s logic—and I’ll handle it securely on Hedera.",
    timestamp: new Date()
};

const generateSessionId = (): string => {
    return Date.now().toString();
};

// Queue system for database operations
class DatabaseQueue {
    private queue: Array<() => Promise<void>> = [];
    private isProcessing = false;
    
    async add(operation: () => Promise<void>): Promise<void> {
        return new Promise((resolve, reject) => {
            this.queue.push(async () => {
                try {
                    await operation();
                    resolve();
                } catch (error) {
                    reject(error);
                }
            });
            
            this.process();
        });
    }
    
    private async process(): Promise<void> {
        if (this.isProcessing || this.queue.length === 0) return;
        
        this.isProcessing = true;
        
        while (this.queue.length > 0) {
            const operation = this.queue.shift();
            if (operation) {
                try {
                    await operation();
                } catch (error) {
                    console.error("Database operation failed:", error);
                }
            }
        }
        
        this.isProcessing = false;
    }
}

export function useAssistant(): AssistantState {
    const { sdk, getClient, getAccountBalance } = useHashinals();
    const { accountId, accountIdObj, isConnected, setAll } = useWalletStore();
    const { id: userId } = useUserStore();
    const { selected, setSelected } = useSidebarStore();
    const { sessionId, setSessionId, setChatSessions } = useChatStore();
    const [openModal, setOpenModal] = useState(false);

    const hederaKit = useHederaAgentKit();
    
    // State for current active session
    const [currentSessionId, setCurrentSessionId] = useState<string | undefined>(sessionId);
    
    // Initialize messages based on sessionId
    const [messages, setMessages] = useState<Message[]>([WELCOME_MESSAGE]);
    const latestResponseDataRef = useRef<AssistantResponseData | null>(null);

    // Track messages with pending actions that shouldn't be overwritten
    const pendingActionsRef = useRef<Set<string>>(new Set());

    // Track if we're currently processing a message with actions
    const isProcessingActionsRef = useRef(false);
    
    // Use a ref to track loading state to avoid React state update issues
    const loadingRef = useRef(false);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    
    // Safety timeout ID
    const safetyTimeoutRef = useRef<number | null>(null);
    
    // Keep track if the component is mounted
    const isMounted = useRef(true);
    
    // Database queue instance
    const dbQueueRef = useRef(new DatabaseQueue());

    useEffect(() => {
        // ---> Standard mount ref setup
        isMounted.current = true;
        return () => {
            isMounted.current = false;
            // Clear any pending safety timeouts
            if (safetyTimeoutRef.current) {
                window.clearTimeout(safetyTimeoutRef.current);
            }
        };
    }, []); // Empty dependency array ensures this runs only on mount/unmount

    // Log loading state changes for debugging
    // useEffect(() => {
    //     console.log(`🔄 Loading state updated in React: ${isLoading}`);
    // }, [isLoading]);

    // Effect for session selection
    useEffect(() => {
        // console.log('Selected:', selected);
        // console.log('Global Session ID: ', sessionId);
        // console.log('Current Session ID: ', currentSessionId);
        
        // If selected is not null and starts with "assistant-"
        if (selected && selected.startsWith('assistant-')) {
            const selectedSessionId = selected.replace('assistant-', '');
            
            // Switch to the selected session
            if (selectedSessionId !== currentSessionId) {
                setCurrentSessionId(selectedSessionId);
                setSessionId(selectedSessionId);
                if (!isProcessingActionsRef.current) {
                    updatedMessagesFromDatabase(selectedSessionId);
                }
            }
        }
    }, [selected, sessionId]);

    // Effect to fetch messages from the database
    useEffect(() => {
        if (currentSessionId) {
            if (!isProcessingActionsRef.current) {
                updatedMessagesFromDatabase(currentSessionId);
            }
        } else {
            setMessages([WELCOME_MESSAGE]);
        }
    }, [currentSessionId]);

    // Debug log messages when they change
    // useEffect(() => {
    //     if (DEBUG_MESSAGES && messages.length > 0) {
    //         console.log(`📋 Current messages (${messages.length}) for session ${currentSessionId}:`, 
    //             messages.map(m => ({
    //                 id: m.id,
    //                 role: m.role,
    //                 content: m.content.substring(0, 30) + '...',
    //                 hasActions: m.actions?.length || 0
    //             }))
    //         );
    //     }
    // }, [messages, currentSessionId]);

    // Function to create a new chat session
    const startNewChat = useCallback(() => {
        const newSessionId = generateSessionId();
        // console.log('🆕 Starting new chat session:', newSessionId);
        
        setCurrentSessionId(newSessionId);
        setSessionId(newSessionId);
        setMessages([WELCOME_MESSAGE]);
        setError(null);

        // Clear pending actions for new chat
        pendingActionsRef.current.clear();
        isProcessingActionsRef.current = false;
        
        // Update sidebar selection
        setSelected('assistant-' + newSessionId);
        
        // Refresh chat sessions list
        if (userId && accountId) {
            fetchChatSession(userId, accountId, setChatSessions);
        }
    }, [userId, accountId, setSessionId, setSelected, setChatSessions]);

    // Function to save messages to database using queue system
    const saveMessagesToDatabase = useCallback(async (messagesToSave?: Message[], messagesToSaveWithActions?: MessageForDatabase[], targetSessionId?: string) => {
        if (!userId || !targetSessionId) return;

        return dbQueueRef.current.add(async () => {
            try {
                // Convert messages to database format
                let dbMessages;
                if (messagesToSave) {
                    dbMessages = messagesToSave.map(msg => ({
                        id: msg.id,
                        role: msg.role,
                        content: msg.content,
                        hasActions: msg.actions?.length || 0,
                        timestamp: msg.timestamp
                    }));
                } else if (messagesToSaveWithActions) {
                    dbMessages = messagesToSaveWithActions.map(msg => ({
                        id: msg.id,
                        role: msg.role,
                        content: msg.content,
                        hasActions: msg.actions?.length || 0,
                        actions: msg.actions,
                        timestamp: msg.timestamp
                    }));
                }

                const response = await fetch("/api/ai/chat", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Wallet ${accountId}`
                    },
                    body: JSON.stringify({
                        userID: userId,
                        sessionId: targetSessionId,
                        messages: dbMessages
                    })
                });

                if (!response.ok) {
                    const errorText = await response.text();
                    console.log(`HTTP ${response.status}: ${errorText}`);
                }
                
                console.log(`✅ Messages saved to database for session ${targetSessionId}`);
            } catch (error) {
                console.error("Error saving messages to database:", error);
                throw error; // Re-throw to be handled by queue
            }
        });
    }, [userId, accountId]);

    const updatedMessagesFromDatabase = useCallback(async (targetSessionId?: string) => {
        const sessionToFetch = targetSessionId || currentSessionId;
        
        if (!userId || !sessionToFetch) {
            setMessages([WELCOME_MESSAGE]);
            return;
        }

        // Skip if processing actions
        if (isProcessingActionsRef.current) {
            return;
        }
        
        try {
            const response = await fetch(`/api/ai/chat?userID=${userId}&sessionID=${sessionToFetch}`, {
                method: "GET",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Wallet ${accountId}`
                }
            });
            
            if (!response.ok) {
                const errorText = await response.text();
                
                // If session not found, reset messages
                if (response.status === 404) {
                    setMessages([WELCOME_MESSAGE]);
                }
                return;
            }
            
            const dbMessages = await response.json();
            // console.log(`📋 Fetched messages from database for session ${sessionToFetch}:`, dbMessages?.chat?.chatSessions[0]?.messages);
            
            const messagesToSet = dbMessages?.chat?.chatSessions[0]?.messages.map((msg: any) => ({
                id: msg.id,
                role: msg.role,
                content: msg.content,
                actions: msg.hasActions > 0 ? msg.actions : undefined,
                timestamp: msg.timestamp
            }))

            setMessages(messagesToSet || [WELCOME_MESSAGE]);
        } catch (error) {
            console.error("Error fetching messages from database:", error);
            setMessages([WELCOME_MESSAGE]);
        }
    }, [userId, accountId, currentSessionId]);

    // Function to update loading state that ensures both ref and state are in sync
    const updateLoadingState = useCallback((loading: boolean) => {
        // Update the ref immediately
        loadingRef.current = loading;
        
        // Update React state
        setIsLoading(loading);
        
        // If turning on loading, set a safety timeout
        if (loading) {
            // Clear any existing timeout
            if (safetyTimeoutRef.current) {
                window.clearTimeout(safetyTimeoutRef.current);
            }
            
            // Set new safety timeout
            safetyTimeoutRef.current = window.setTimeout(() => {
                if (loadingRef.current) {
                    updateLoadingState(false);
                }
            }, LOADING_SAFETY_TIMEOUT);
        } else {
            // Clear timeout when turning off loading
            if (safetyTimeoutRef.current) {
                window.clearTimeout(safetyTimeoutRef.current);
                safetyTimeoutRef.current = null;
            }
        }
    }, []);

    // Helper function to create an action button for request links
    const createRequestViewAction = useCallback((requestId: string) => {
        if (!requestId) {
            console.log("Attempted to create request view action with empty requestId");
            return null;
        }
        
        const href = `/request/${requestId}`;
        
        const action: MessageAction = {
            label: "View Request",
            href,
            isPrimary: true,
            icon: <FileText className="w-4 h-4" />
        };
        
        return action;
    }, []);

    // Extracted function to handle payment execution - NOW READS FROM REF
    const executePayment = useCallback(async () => {
        const targetSessionId = currentSessionId;
        
        // ---> Read data from the ref
        const responseData = latestResponseDataRef.current;

        setOpenModal(true);
        
        if (!responseData || !responseData.functionArgs) {
            console.error("❌ executePayment: No response data or functionArgs found in ref.");
            setError("Could not retrieve payment details. Please try again.");
            // Add an error message to the chat
            setMessages(prev => [
                ...prev,
                {
                    id: Date.now().toString(),
                    role: "assistant",
                    content: "I couldn't retrieve the payment details needed to proceed. Please try asking again.",
                    timestamp: new Date()
                }
            ]);
            return;
        }
        
        // ---> Extract args from ref data
        const { recipient, amount, description } = responseData.functionArgs;

        try {
            // Only proceed if we have recipient and amount
            if (!recipient || !amount) {
                console.error("❌ executePayment: No recipient or amount found in ref.");
                setError("Could not retrieve payment details. Please try again.");
                // Add an error message to the chat
                setMessages(prev => [
                    ...prev,
                    {
                        id: Date.now().toString(),
                        role: "assistant",
                        content: "I couldn't retrieve the payment details needed to proceed. Please try asking again.",
                        timestamp: new Date()
                    }
                ]);
                return;
            }
            
            const executeResponse = await fetch("/api/ai/execute", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Wallet ${accountId}`
                },
                body: JSON.stringify({
                    action: "send_payment",
                    userId: userId,
                    sender: accountId,
                    recipient,
                    amount,
                    description: description || `Payment to ${recipient}` // Add fallback description
                })
            });
            
            if (!executeResponse.ok) {
                // Attempt to parse error from response body
                let apiErrorMsg = `Execute error: ${executeResponse.status}`;
                try {
                    const errorJson = await executeResponse.json();
                    if (errorJson && errorJson.error) {
                        apiErrorMsg = errorJson.error;
                    }
                } catch (e) {
                    console.error(apiErrorMsg);
                    setError(apiErrorMsg);
                    // Add an error message to the chat
                    setMessages(prev => [
                        ...prev,
                        {
                            id: Date.now().toString(),
                            role: "assistant",
                            content: apiErrorMsg,
                            timestamp: new Date()
                        }
                    ]);
                    return;
                }
            }
            
            const result = await executeResponse.json();
            
            // Trigger wallet signing if transaction data is included
            if (result.transactionData && result.transactionData.needsWalletSignature) {
                try {
                    // Add a pending confirmation message
                    setMessages(prev => [
                        ...prev,
                        {
                            id: Date.now().toString(),
                            role: "assistant",
                            content: `Please confirm the transaction in your wallet to send ${result.transactionData.amount} HBAR.`,
                            timestamp: new Date()
                        }
                    ]);
                    
                    // Get signing permissions
                    try {                        
                        // Execute the actual blockchain transaction
                        // console.log("💸 Initiating blockchain transaction with:", {
                        //     to: result.transactionData.recipientAddress,
                        //     amount: result.transactionData.amount,
                        // });
                        
                        // Validate the account IDs
                        const recipientAccount = recipient;
                        
                        // Check if sender account is connected
                        if (!isConnected || !accountIdObj) {
                            return {
                                success: false,
                                error: 'Sender account is not connected'
                            };
                        }

                        if (!sdk) {
                            return {
                                success: false,
                                error: 'SDK is not initialized'
                            };
                        }
                        
                        const client = Client.forTestnet();
                        const signer = sdk.dAppConnector.getSigner(accountIdObj);

                        if (!signer) {
                            toast.error("Unable to get signer. Please reconnect your wallet.");
                            return;
                        }

                        console.log('Signer:', signer);
                        
                        // Convert amount to Hbar
                        const hbarAmount = Hbar.fromString(amount);
                        
                        // Create the transfer transaction with retry mechanism
                        let frozenTransaction;
                        let retryCount = 0;
                        const maxRetries = 3;
                        
                        while (retryCount < maxRetries) {
                            try {
                                // Add small delay between retries
                                if (retryCount > 0) {
                                    await new Promise(resolve => setTimeout(resolve, 1000 * retryCount));
                                }
                                
                                frozenTransaction = await new TransferTransaction()
                                    .addHbarTransfer(accountIdObj, hbarAmount.negated())
                                    .addHbarTransfer(recipientAccount, hbarAmount)
                                    .setMaxTransactionFee(new Hbar(1))
                                    .freezeWithSigner(signer);
                                
                                break; // Success, exit retry loop
                            } catch (freezeError) {
                                console.error(`❌ Freeze attempt ${retryCount + 1} failed:`, freezeError);
                                retryCount++;
                                
                                if (retryCount >= maxRetries) {
                                    isProcessingActionsRef.current = false;
                                    console.log(`Failed to freeze transaction after ${maxRetries} attempts: ${freezeError}`);
                                    toast.error(`Failed to create transaction after ${maxRetries} attempts: ${freezeError}`);
                                }
                            }
                        }

                        // Execute the transaction using your HashConnect implementation
                        const resultTx = frozenTransaction?.executeWithSigner(signer);

                        console.log('Transaction result: ', resultTx?.toString());

                        // Capture the transaction ID 
                        const txIdStr = (await resultTx)?.transactionId.toString();

                        const receipt = await new TransactionReceiptQuery()
                            .setTransactionId(frozenTransaction?.transactionId as TransactionId)
                            .execute(client);

                        // ---> Log before the check
                        console.log(`➡️ Reached point to check for id. txId: ${!!txIdStr}, result.payment?._id: ${result.payment?._id}`);

                        // ---> Check and record id in DB
                        if (receipt.status.toString() === Status.Success.toString() && result.payment?._id) {
                            try {
                                const requestBody = JSON.stringify({
                                    action: 'send_payment',
                                    paymentId: result.payment._id,
                                    transactionId: txIdStr
                                });

                                const recordIdResponse = await fetch('/api/ai/payments/record-id', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: requestBody,
                                });

                                await getAccountBalance();

                                if (!recordIdResponse.ok) {
                                    let errorBody = '';
                                    try {
                                        errorBody = await recordIdResponse.text();
                                    } catch { /* ignore */ }
                                        console.error(`❌ Failed to record transaction id. Status: ${recordIdResponse.status}, Body: ${errorBody}`);
                                        // Log error but proceed, as UI update is primary
                                } else {
                                    console.log(`✅ Transaction id recorded successfully via API for payment ${result.payment._id}`);
                                }
                            } catch (recordError) {
                                console.error("❌ Error calling /api/payments/record-id:", recordError);
                                // Log error but proceed
                            }
                        } else {
                            console.warn("⚠️ Skipping hash recording API call. Missing data:", {
                                hasTxId: !!txIdStr,
                                hasPaymentId: !!result.payment?._id,
                                paymentIdValue: result.payment?._id
                            });
                        }
                        
                        // Add transaction success message
                        const newActions: MessageAction[] = [];
                        const newActionsForDatabase: MessageAction[] = [];
                        
                        if (txIdStr) {
                            // Build blockchain explorer URL
                            const explorerBaseUrl = 'https://hashscan.io/testnet/transaction/';
                            
                            newActions.push({
                                label: "View Transaction",
                                href: `${explorerBaseUrl}${txIdStr}`,
                                isPrimary: true,
                                icon: <ExternalLink className="w-4 h-4" />
                            });

                            newActionsForDatabase.push({
                                label: "View Transaction",
                                href: `${explorerBaseUrl}${txIdStr}`,
                                isPrimary: true,
                                iconName: "ExternalLink"
                            });
                        }

                        const assistantMessage: Message = {
                            id: Date.now().toString(),
                            role: "assistant",
                            content: `Payment successfully submitted to the blockchain! The transaction is now being processed.`,
                            timestamp: new Date(),
                            actions: newActions
                        };

                        const assistantMessageForDatabase: MessageForDatabase = {
                            id: Date.now().toString(),
                            role: "assistant",
                            content: `Payment successfully submitted to the blockchain! The transaction is now being processed.`,
                            hasActions: 1,
                            actions: newActionsForDatabase,
                            timestamp: new Date(),
                        }
                        
                        // Add success message with transaction link
                        setMessages((prevMessages) => [...prevMessages, assistantMessage]);

                        // Queue the database save operation
                        try {
                            await saveMessagesToDatabase(undefined, [assistantMessageForDatabase], targetSessionId);
                        } catch (error) {
                            console.error("Failed to save user message:", error);
                            // Don't block the flow, just log the error
                        }

                        pendingActionsRef.current.clear();
                        isProcessingActionsRef.current = false;
                        toast.success('Payment successfully submitted to the blockchain! The transaction is now being processed.');
                    } catch (error) {
                        console.error("❌ Error signing transaction:", error);
                        // Add more specific error message to UI
                        const message = error instanceof Error ? error.message : "Could not connect to wallet provider.";
                        toast.error(`Wallet interaction failed: ${message}`);
                    }
                } catch (txError) {
                    console.error("❌ Transaction error:", txError);
                    // Add transaction failure message
                    const message = txError instanceof Error ? txError.message : "Unknown blockchain error.";
                    toast.error(`Transaction failed: ${message}`);
                }
            } else {
                // Handle case where execution API succeeded but no wallet signature needed (e.g., internal transfer?)
                // Add payment success message 
                if (isMounted.current) {
                    const newActions: MessageAction[] = [];
                    const newActionsForDatabase: MessageAction[] = [];
                    
                    if (result.transactionHash) {
                        const explorerUrl = `https://hashscan.io/testnet/transaction/${result.transactionHash}`
                        
                        newActions.push({
                            label: "View Transaction",
                            href: explorerUrl,
                            isPrimary: true,
                            icon: <ExternalLink className="w-4 h-4" />
                        });

                        newActionsForDatabase.push({
                            label: "View Transaction",
                            href: explorerUrl,
                            isPrimary: true,
                            iconName: "ExternalLink"
                        });
                    }

                    const assistantMessage: Message = {
                        id: Date.now().toString(),
                        role: "user",
                        content: `Payment prepared successfully!`,
                        timestamp: new Date(),
                        actions: newActions.length > 0 ? newActions : undefined
                    };

                    const assistantMessageForDatabase: MessageForDatabase = {
                        id: Date.now().toString(),
                        role: "user",
                        content: `Payment prepared successfully!`,
                        hasActions: newActions.length > 0 ? 1 : 0,
                        actions: newActionsForDatabase,
                        timestamp: new Date(),
                    }
                    
                    setMessages(prev => [...prev, assistantMessage]);

                    // Queue the database save operation
                    try {
                        await saveMessagesToDatabase(undefined, [assistantMessageForDatabase], targetSessionId);
                    } catch (error) {
                        console.error("Failed to save user message:", error);
                        // Don't block the flow, just log the error
                    }
                }
            }
        } catch (error) {
            console.error("Payment execution error catch block:", error);
            const errorMsg = error instanceof Error ? error.message : "Failed to execute payment";
            setError(errorMsg);

            const assistantMessage: Message = {
                id: Date.now().toString(),
                role: "assistant",
                content: `I'm sorry, but there was an error processing your payment: ${errorMsg}`,
                timestamp: new Date()
            }
            
            // Add error message
            if (isMounted.current) {
                setMessages(prev => [...prev, assistantMessage]);

                // Queue the database save operation
                try {
                    await saveMessagesToDatabase([assistantMessage], undefined, targetSessionId);
                } catch (error) {
                    console.error("Failed to save user message:", error);
                    // Don't block the flow, just log the error
                }
            }
        } finally {
            setOpenModal(false);
        }
    }, [accountId, userId, setError, setMessages, isMounted, latestResponseDataRef, saveMessagesToDatabase, currentSessionId]);

    const executeScheduledPayment = useCallback(async () => {
        const targetSessionId = currentSessionId;
        
        // ---> Read data from the ref
        const responseData = latestResponseDataRef.current;

        setOpenModal(true);
        
        if (!responseData || !responseData.functionArgs) {
            console.error("❌ executeScheduledPayment: No response data or functionArgs found in ref.");
            setError("Could not retrieve payment details. Please try again.");
            // Add an error message to the chat
            setMessages(prev => [
                ...prev,
                {
                    id: Date.now().toString(),
                    role: "assistant",
                    content: "I couldn't retrieve the payment details needed to proceed. Please try asking again.",
                    timestamp: new Date()
                }
            ]);
            return;
        }
        
        // ---> Extract args from ref data
        const { recipient, amount, description, executionTime, executionUnit } = responseData.functionArgs;

        // Convert executionTime to Date object and Seconds
        const { date, seconds } = getExecutionTime(executionTime!, executionUnit!);

        try {
            // Only proceed if we have recipient and amount
            if (!recipient || !amount) {
                console.error("❌ executeScheduledPayment: No recipient or amount found in ref.");
                setError("Could not retrieve payment details. Please try again.");
                // Add an error message to the chat
                setMessages(prev => [
                    ...prev,
                    {
                        id: Date.now().toString(),
                        role: "assistant",
                        content: "I couldn't retrieve the payment details needed to proceed. Please try asking again.",
                        timestamp: new Date()
                    }
                ]);
                return;
            }
            
            const executeResponse = await fetch("/api/ai/execute", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Wallet ${accountId}`
                },
                body: JSON.stringify({
                    action: "send_scheduled_payment",
                    userId: userId,
                    sender: accountId,
                    recipient,
                    amount,
                    description: description || `Scheduled Payment to ${recipient}`, // Add fallback description
                    executionTime: date,
                })
            });
            
            if (!executeResponse.ok) {
                // Attempt to parse error from response body
                let apiErrorMsg = `Execute error: ${executeResponse.status}`;
                try {
                    const errorJson = await executeResponse.json();
                    if (errorJson && errorJson.error) {
                        apiErrorMsg = errorJson.error;
                    }
                } catch (e) {
                    console.error(apiErrorMsg);
                    setError(apiErrorMsg);
                    // Add an error message to the chat
                    setMessages(prev => [
                        ...prev,
                        {
                            id: Date.now().toString(),
                            role: "assistant",
                            content: apiErrorMsg,
                            timestamp: new Date()
                        }
                    ]);
                    return;
                }
            }
            
            const result = await executeResponse.json();
            
            // Trigger wallet signing if transaction data is included
            if (result.transactionData && result.transactionData.needsWalletSignature) {
                try {
                    // Add a pending confirmation message
                    setMessages(prev => [
                        ...prev,
                        {
                            id: Date.now().toString(),
                            role: "assistant",
                            content: `Please confirm the transaction in your wallet to schedule a payment to ${recipient} for ${result.transactionData.amount} HBAR.`,
                            timestamp: new Date()
                        }
                    ]);
                    
                    // Get signing permissions
                    try {                        
                        // Execute the actual blockchain transaction
                        // console.log("💸 Initiating blockchain transaction with:", {
                        //     to: result.transactionData.recipientAddress,
                        //     amount: result.transactionData.amount,
                        // });
                        
                        // Validate the account IDs
                        const recipientAccount = recipient;
                        
                        // Check if sender account is connected
                        if (!isConnected || !accountIdObj) {
                            return {
                                success: false,
                                error: 'Sender account is not connected.'
                            };
                        }

                        if (!sdk) {
                            return {
                                success: false,
                                error: 'SDK is not initialized.'
                            };
                        }
                        
                        const client = Client.forTestnet();
                        const signer = sdk.dAppConnector.getSigner(accountIdObj);
                        const expirationTime = Timestamp.fromDate(date);

                        if (!signer) {
                            toast.error("Unable to get signer. Please reconnect your wallet.");
                            return;
                        }
                        
                        // Convert amount to Hbar
                        const hbarAmount = Hbar.fromString(amount);
                        
                        // Create the transfer transaction with retry mechanism
                        let scheduledTransaction;
                        let retryCount = 0;
                        const maxRetries = 3;

                        const transaction = new TransferTransaction()
                            .addHbarTransfer(accountIdObj, hbarAmount.negated())
                            .addHbarTransfer(recipientAccount, hbarAmount)
                            .setMaxTransactionFee(new Hbar(1));
                        
                        while (retryCount < maxRetries) {
                            try {
                                // Add small delay between retries
                                if (retryCount > 0) {
                                    await new Promise(resolve => setTimeout(resolve, 1000 * retryCount));
                                }

                                // Freeze the transaction
                                scheduledTransaction = await new ScheduleCreateTransaction()
                                    .setScheduledTransaction(transaction)
                                    .setExpirationTime(expirationTime)
                                    .setWaitForExpiry(true)
                                    .freezeWithSigner(signer);
                                
                                break; // Success, exit retry loop
                            } catch (error) {
                                console.error(`❌ Creating scheduled transaction attempt ${retryCount + 1} failed:`, error);
                                retryCount++;
                                
                                if (retryCount >= maxRetries) {
                                    isProcessingActionsRef.current = false;
                                    console.log(`Failed to create scheduled transaction after ${maxRetries} attempts: ${error}`);
                                    toast.error(`Failed to create scheduled transaction after ${maxRetries} attempts: ${error}`);
                                }
                            }
                        }

                        // Execute the transaction using your HashConnect implementation
                        const resultTx = await scheduledTransaction?.executeWithSigner(
                            signer
                        );

                        // Capture the transaction ID 
                        const txIdStr = resultTx?.transactionId.toString();

                        const receipt = await new TransactionReceiptQuery()
                            .setTransactionId(scheduledTransaction?.transactionId as TransactionId)
                            .execute(client);

                        // ---> Log before the check
                        console.log(`➡️ Reached point to check for id. txId: ${!!txIdStr}, result.payment?._id: ${result.payment?._id}`);

                        // ---> Check and record id in DB
                        if (receipt.status.toString() === Status.Success.toString() && result.payment?._id) {
                            try {
                                const requestBody = JSON.stringify({
                                    action: 'send_scheduled_payment',
                                    paymentId: result.payment._id,
                                    transactionId: txIdStr
                                });

                                const recordIdResponse = await fetch('/api/ai/payments/record-id', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: requestBody,
                                });

                                await getAccountBalance();

                                if (!recordIdResponse.ok) {
                                    let errorBody = '';
                                    try {
                                        errorBody = await recordIdResponse.text();
                                    } catch { /* ignore */ }
                                        console.error(`❌ Failed to record transaction id. Status: ${recordIdResponse.status}, Body: ${errorBody}`);
                                        // Log error but proceed, as UI update is primary
                                } else {
                                    console.log(`✅ Transaction id recorded successfully via API for scheduled payment ${result.payment._id}`);
                                }
                            } catch (recordError) {
                                console.error("❌ Error calling /api/payments/record-id:", recordError);
                                // Log error but proceed
                            }
                        } else {
                            console.warn("⚠️ Skipping hash recording API call. Missing data:", {
                                hasTxId: !!txIdStr,
                                hasPaymentId: !!result.payment?._id,
                                paymentIdValue: result.payment?._id
                            });
                        }
                        
                        // Add transaction success message
                        const newActions: MessageAction[] = [];
                        const newActionsForDatabase: MessageAction[] = [];
                        
                        if (txIdStr) {
                            // Build blockchain explorer URL
                            const explorerBaseUrl = 'https://hashscan.io/testnet/transaction/';
                            
                            newActions.push({
                                label: "View Transaction",
                                href: `${explorerBaseUrl}${txIdStr}`,
                                isPrimary: true,
                                icon: <ExternalLink className="w-4 h-4" />
                            });

                            newActionsForDatabase.push({
                                label: "View Transaction",
                                href: `${explorerBaseUrl}${txIdStr}`,
                                isPrimary: true,
                                iconName: "ExternalLink"
                            });
                        }

                        const assistantMessage: Message = {
                            id: Date.now().toString(),
                            role: "assistant",
                            content: `Scheduled payment successfully submitted to the blockchain! The transaction is now being processed.`,
                            timestamp: new Date(),
                            actions: newActions
                        };

                        const assistantMessageForDatabase: MessageForDatabase = {
                            id: Date.now().toString(),
                            role: "assistant",
                            content: `Scheduled payment successfully submitted to the blockchain! The transaction is now being processed.`,
                            hasActions: 1,
                            actions: newActionsForDatabase,
                            timestamp: new Date(),
                        }
                        
                        // Add success message with transaction link
                        setMessages((prevMessages) => [...prevMessages, assistantMessage]);

                        // Queue the database save operation
                        try {
                            await saveMessagesToDatabase(undefined, [assistantMessageForDatabase], targetSessionId);
                        } catch (error) {
                            console.error("Failed to save user message:", error);
                            // Don't block the flow, just log the error
                        }

                        pendingActionsRef.current.clear();
                        isProcessingActionsRef.current = false;
                        toast.success('Scheduled payment successfully submitted to the blockchain! The transaction is now being processed.');
                    } catch (error) {
                        console.error("❌ Error signing transaction:", error);
                        // Add more specific error message to UI
                        const message = error instanceof Error ? error.message : "Could not connect to wallet provider.";
                        toast.error(`Wallet interaction failed: ${message}`);
                    }
                } catch (txError) {
                    console.error("❌ Transaction error:", txError);
                    // Add transaction failure message
                    const message = txError instanceof Error ? txError.message : "Unknown blockchain error.";
                    toast.error(`Transaction failed: ${message}`);
                }
            } else {
                // Handle case where execution API succeeded but no wallet signature needed (e.g., internal transfer?)
                // Add payment success message 
                if (isMounted.current) {
                    const newActions: MessageAction[] = [];
                    const newActionsForDatabase: MessageAction[] = [];
                    
                    if (result.transactionHash) {
                        const explorerUrl = `https://hashscan.io/testnet/transaction/${result.transactionHash}`
                        
                        newActions.push({
                            label: "View Transaction",
                            href: explorerUrl,
                            isPrimary: true,
                            icon: <ExternalLink className="w-4 h-4" />
                        });

                        newActionsForDatabase.push({
                            label: "View Transaction",
                            href: explorerUrl,
                            isPrimary: true,
                            iconName: "ExternalLink"
                        });
                    }

                    const assistantMessage: Message = {
                        id: Date.now().toString(),
                        role: "user",
                        content: `Scheduled payment prepared successfully!`,
                        timestamp: new Date(),
                        actions: newActions.length > 0 ? newActions : undefined
                    };

                    const assistantMessageForDatabase: MessageForDatabase = {
                        id: Date.now().toString(),
                        role: "user",
                        content: `Scheduled payment prepared successfully!`,
                        hasActions: newActions.length > 0 ? 1 : 0,
                        actions: newActionsForDatabase,
                        timestamp: new Date(),
                    }
                    
                    setMessages(prev => [...prev, assistantMessage]);

                    // Queue the database save operation
                    try {
                        await saveMessagesToDatabase(undefined, [assistantMessageForDatabase], targetSessionId);
                    } catch (error) {
                        console.error("Failed to save user message:", error);
                        // Don't block the flow, just log the error
                    }
                }
            }
        } catch (error) {
            console.error("Scheduled payment execution error catch block:", error);
            const errorMsg = error instanceof Error ? error.message : "Failed to execute scheduled payment";
            setError(errorMsg);

            const assistantMessage: Message = {
                id: Date.now().toString(),
                role: "assistant",
                content: `I'm sorry, but there was an error processing your scheduled payment: ${errorMsg}`,
                timestamp: new Date()
            }
            
            // Add error message
            if (isMounted.current) {
                setMessages(prev => [...prev, assistantMessage]);

                // Queue the database save operation
                try {
                    await saveMessagesToDatabase([assistantMessage], undefined, targetSessionId);
                } catch (error) {
                    console.error("Failed to save user message:", error);
                    // Don't block the flow, just log the error
                }
            }
        } finally {
            setOpenModal(false);
        }
    }, [accountId, userId, setError, setMessages, isMounted, latestResponseDataRef, saveMessagesToDatabase, currentSessionId, getExecutionTime]);

    // Deploy smart contract
    const deploySmartContract = useCallback(async () => {
        const targetSessionId = currentSessionId;
        
        // Read data from the ref
        const responseData = latestResponseDataRef.current;

        setOpenModal(true);
        
        if (!responseData || !responseData.functionArgs) {
            console.error("❌ deploySmartContract: No response data or functionArgs found in ref.");
            setError("Could not retrieve smart contract deployment details. Please try again.");
            setMessages(prev => [
                ...prev,
                {
                    id: Date.now().toString(),
                    role: "assistant",
                    content: "I couldn't retrieve the smart contract deployment details needed to proceed. Please try asking again.",
                    timestamp: new Date()
                }
            ]);
            return;
        }
        
        // Extract args from ref data
        const { contractName, solidityCode, constructorArgs, quorumPercentage, votingDuration } = responseData.functionArgs;

        // Compile and deploy smart contract
        try {
            // console.log("Compiling and Deploying smart contract with args from ref:", { 
            //     contractName, 
            //     solidityCode: solidityCode?.substring(0, 100) + "...",
            //     constructorArgs,
            //     quorumPercentage, 
            //     votingDuration 
            // });
            
            // Only proceed if we have contract name and solidity code
            if (!contractName || !solidityCode) {
                toast.error("Could not retrieve smart contract deployment details. Please try again.");

                // Clear pending actions
                pendingActionsRef.current.clear();
                isProcessingActionsRef.current = false;
                
                const assistantMessage: Message = {
                    id: Date.now().toString(),
                    role: "assistant",
                    content: "I couldn't retrieve the smart contract deployment details needed to proceed. Please ensure you provide the contract name and Solidity code.",
                    timestamp: new Date()
                };
                
                setMessages(prev => [...prev, assistantMessage]);
                
                try {
                    await saveMessagesToDatabase([assistantMessage], undefined, targetSessionId);
                } catch (error) {
                    console.error("Failed to save error message:", error);
                }
                
                return;
            }

            const compileResponse = await fetch("/api/ai/smartcontract/compile", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Wallet ${accountId}`
                },
                body: JSON.stringify({
                    sourceCode: solidityCode
                })
            });

            if (!compileResponse.ok) {
                toast.error("Failed to compile smart contract. Please try again.");

                // Clear pending actions
                pendingActionsRef.current.clear();
                isProcessingActionsRef.current = false;
                
                const assistantMessage: Message = {
                    id: Date.now().toString(),
                    role: "assistant",
                    content: "I encountered an error while compiling your smart contract. Please check your Solidity code and try again.",
                    timestamp: new Date()
                };
                
                setMessages(prev => [...prev, assistantMessage]);
                
                try {
                    await saveMessagesToDatabase([assistantMessage], undefined, targetSessionId);
                } catch (error) {
                    console.error("Failed to save error message:", error);
                }
                
                return;
            }

            const compileData = await compileResponse.json();
            const { abi, bytecode } = compileData;

            // Prepare the constructor parameters
            const constructorParameters = new ContractFunctionParameters();

            // Add other constructor parameters if provided
            if (constructorArgs && Array.isArray(constructorArgs)) {
                constructorArgs.forEach(param => {
                    if (typeof param === 'string') {
                        constructorParameters.addString(param);
                    } else if (typeof param === 'number') {
                        constructorParameters.addUint256(param);
                    } else if (typeof param === 'boolean') {
                        constructorParameters.addBool(param);
                    } else {
                        throw new Error("Unsupported constructor parameter type");
                    }
                });
            }

            // Create the contract
            const contractId = ContractId.fromString(accountId as string);

            let contractResult;

            try {
                const client = await getClient();

                const fileCreateTx = new FileCreateTransaction()
                    .setKeys([client.operatorPublicKey as PublicKey])
                    .setContents("") // Empty content
                    .setMaxTransactionFee(new Hbar(2));

                const fileCreateSubmit = await fileCreateTx.execute(client);
                const fileCreateRx = await fileCreateSubmit.getReceipt(client);
                const bytecodeFileId = fileCreateRx.fileId!;

                if (!bytecodeFileId) {
                    toast.error("Failed to deploy smart contract. Please try again.");
                    setError("Failed to deploy smart contract. Please try again.");

                    // Send message to user
                    const assistantMessage: Message = {
                        id: Date.now().toString(),
                        role: "assistant",
                        content: `I'm sorry, but there was an error deploying your smart contract. Please check your contract details and try again.`,
                        timestamp: new Date()
                    };
                    
                    setMessages(prev => [...prev, assistantMessage]);
                    
                    // Save error message to database
                    try {
                        
                        await saveMessagesToDatabase([assistantMessage], undefined, targetSessionId);
                    } catch (saveError) {
                        console.error("Failed to save error message:", saveError);
                    }
                    
                    return; // Exit function after proper cleanup
                }

                const MAX_CHUNK_SIZE = 4096; // 4 KB
                for (let i = 0; i < bytecode.length; i += MAX_CHUNK_SIZE) {
                    const chunk = bytecode.slice(i, i + MAX_CHUNK_SIZE);
                    const appendTx = new FileAppendTransaction()
                        .setFileId(bytecodeFileId)
                        .setContents(chunk)
                        .setMaxTransactionFee(new Hbar(2))
                        .setTransactionMemo(`append chunk ${i / MAX_CHUNK_SIZE}`);

                    const appendSubmit = await appendTx.execute(client);
                    await appendSubmit.getReceipt(client);
                    console.log(`📦 Uploaded chunk ${i / MAX_CHUNK_SIZE + 1}`);
                }

                const kit = await hederaKit;

                contractResult = await kit
                    .scs()
                    .createContract({
                        bytecodeFileId: bytecodeFileId,
                        gas: 5_000_000,
                        constructorParameters: constructorParameters,
                        contractId: contractId,
                        functionName: 'constructor',
                    })
                    .execute();
            } catch (error) {
                console.error("Error deploying smart contract:", error);
                
                // Proper error handling dengan cleanup
                const errorMsg = error instanceof Error ? error.message : "Failed to deploy smart contract";
                
                // Cleanup state
                pendingActionsRef.current.clear();
                isProcessingActionsRef.current = false;
                
                // Show error to user
                toast.error(`Smart contract deployment failed: ${errorMsg}`);
                setError(errorMsg);
                
                // Send message to user
                const assistantMessage: Message = {
                    id: Date.now().toString(),
                    role: "assistant",
                    content: `I'm sorry, but there was an error deploying your smart contract: ${errorMsg}. Please check your contract details and try again.`,
                    timestamp: new Date()
                };
                
                setMessages(prev => [...prev, assistantMessage]);
                
                // Save error message to database
                try {
                    await saveMessagesToDatabase([assistantMessage], undefined, targetSessionId);
                } catch (saveError) {
                    console.error("Failed to save error message:", saveError);
                }
                
                return; // Exit function after proper cleanup
            }

            if (!contractResult.success) {
                console.error("Smart contract deployment failed:", contractResult.error);
                toast.error("Smart contract deployment failed. Please try again.");

                // Clear pending actions
                pendingActionsRef.current.clear();
                isProcessingActionsRef.current = false;

                // Send message to user
                const assistantMessage: Message = {
                    id: Date.now().toString(),
                    role: "assistant",
                    content: "I'm sorry, but there was an error deploying your smart contract. Please check your contract details and try again. here is the error message: \n" + contractResult.error,
                    timestamp: new Date()
                };
                
                setMessages(prev => [...prev, assistantMessage]);
                
                // Save error message to database
                try {
                    await saveMessagesToDatabase([assistantMessage], undefined, targetSessionId);
                } catch (saveError) {
                    console.error("Failed to save error message:", saveError);
                }
                
                return;
            }

            const { transactionId, receipt } = contractResult;

            const evmContractAddress = receipt?.contractId?.toEvmAddress();

            let newContractId;
            let retryCount = 0;
            const maxCount = 20;

            while (!newContractId && retryCount < maxCount) {
                try {
                    // Add small delay between retries
                    if (retryCount >= 0) {
                        await new Promise(resolve => setTimeout(resolve, 3000));
                    }
                    
                    newContractId = await hederaMirrorNodeService.fetchContractIdFromEvm(evmContractAddress as string);
                    break;
                } catch (error) {
                    console.log("Error fetching contract ID from EVM:", error);
                    retryCount++;
                }
            }
            
            if (!contractResult) {
                const apiErrorMsg = 'Failed to deploy smart contract. Please try again.';
                toast.error(apiErrorMsg);
                
                // Clear pending actions
                pendingActionsRef.current.clear();
                isProcessingActionsRef.current = false;
                
                const assistantMessage: Message = {
                    id: Date.now().toString(),
                    role: "assistant",
                    content: `I'm sorry, but there was an error deploying your smart contract: ${apiErrorMsg}`,
                    timestamp: new Date()
                };
                
                setMessages(prev => [...prev, assistantMessage]);
                
                try {
                    await saveMessagesToDatabase([assistantMessage], undefined, targetSessionId);
                } catch (error) {
                    console.error("Failed to save error message:", error);
                }
                
                return;
            }
            
            // Create success message with contract details
            const newActions: MessageAction[] = [];
            const newActionsForDatabase: MessageAction[] = [];
            
            if (newContractId) {
                // Save contract to database
                const saveContractResponse = await fetch("/api/ai/smartcontract", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Wallet ${accountId}`
                    },
                    body: JSON.stringify({
                        name: contractName,
                        contractId: newContractId,
                        creatorId: userId,
                        abi,
                        bytecode
                    })
                })

                if (!saveContractResponse.ok) {
                    toast.error("Failed to save contract to database");
                    
                    // Clear pending actions
                    pendingActionsRef.current.clear();
                    isProcessingActionsRef.current = false;
                    
                    const assistantMessage: Message = {
                        id: Date.now().toString(),
                        role: "assistant",
                        content: `Your smart contract "${contractName}" was deployed successfully, but I couldn't save it to the database. Contract ID: ${newContractId}`,
                        timestamp: new Date()
                    };
                    
                    setMessages(prev => [...prev, assistantMessage]);
                    
                    try {
                        await saveMessagesToDatabase([assistantMessage], undefined, targetSessionId);
                    } catch (error) {
                        console.error("Failed to save error message:", error);
                    }
                    
                    return;
                }

                const resultSaveContractResponse = await saveContractResponse.json();

                // Build contract explorer URL
                const explorerBaseUrl = 'https://hashscan.io/testnet/contract/';
                
                newActions.push({
                    label: "View Contract",
                    href: `${explorerBaseUrl}${newContractId}`,
                    isPrimary: true,
                    icon: <Code className="w-4 h-4" />
                });

                newActionsForDatabase.push({
                    label: "View Contract",
                    href: `${explorerBaseUrl}${newContractId}`,
                    isPrimary: true,
                    iconName: "Code"
                });
            }

            if (transactionId) {
                const txExplorerUrl = `https://hashscan.io/testnet/transaction/${transactionId}`;
                
                newActions.push({
                    label: "View Transaction",
                    href: txExplorerUrl,
                    isPrimary: false,
                    icon: <ExternalLink className="w-4 h-4" />
                });

                newActionsForDatabase.push({
                    label: "View Transaction",
                    href: txExplorerUrl,
                    isPrimary: false,
                    iconName: "ExternalLink"
                });
            }

            const assistantMessage: Message = {
                id: Date.now().toString(),
                role: "assistant",
                content: `Smart contract "${contractName}" has been successfully deployed!${newContractId ? ` Contract ID: ${newContractId}` : ''}`,
                timestamp: new Date(),
                actions: newActions
            };

            const assistantMessageForDatabase: MessageForDatabase = {
                id: Date.now().toString(),
                role: "assistant",
                content: `Smart contract "${contractName}" has been successfully deployed!${newContractId ? ` Contract ID: ${newContractId}` : ''}`,
                hasActions: newActions.length,
                actions: newActionsForDatabase,
                timestamp: new Date(),
            };
            
            setMessages((prevMessages) => [...prevMessages, assistantMessage]);

            try {
                await saveMessagesToDatabase(undefined, [assistantMessageForDatabase], targetSessionId);
            } catch (error) {
                console.error("Failed to save smart contract deployment message:", error);
            }

            // Cleanup setelah berhasil
            pendingActionsRef.current.clear();
            isProcessingActionsRef.current = false;
            toast.success(`Smart contract "${contractName}" deployed successfully!`);
            
        } catch (error) {
            console.error("❌ Smart contract deployment error:", error);
            const errorMsg = error instanceof Error ? error.message : "Failed to deploy smart contract";
            setError(errorMsg);

            // Cleanup pada catch block utama
            pendingActionsRef.current.clear();
            isProcessingActionsRef.current = false;

            const assistantMessage: Message = {
                id: Date.now().toString(),
                role: "assistant",
                content: `I'm sorry, but there was an error deploying your smart contract: ${errorMsg}`,
                timestamp: new Date()
            };
            
            if (isMounted.current) {
                setMessages(prev => [...prev, assistantMessage]);

                try {
                    await saveMessagesToDatabase([assistantMessage], undefined, targetSessionId);
                } catch (saveError) {
                    console.error("Failed to save error message:", saveError);
                }
            }
            
            toast.error(`Smart contract deployment failed: ${errorMsg}`);
        } finally {
            setOpenModal(false);
        }
    }, [accountId, userId, setError, setMessages, isMounted, latestResponseDataRef, saveMessagesToDatabase, currentSessionId]);

    // Function to show the template
    const showTemplate = useCallback(async () => {
        const responseData = latestResponseDataRef.current;
        
        if (!responseData || !responseData.template) {
            console.error("❌ showTemplate: No template found in ref.");
            return;
        }
        
        // Create a downloadable template file
        const blob = new Blob([responseData.template], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        
        const templateType = responseData.functionArgs?.templateType || "dao";
        const filename = `${templateType}_template.sol`;
        
        const newActions: MessageAction[] = [];
        const newActionsForDatabase: MessageAction[] = [];
        
        // Add download action
        newActions.push({
            label: "Download Template",
            onClick: () => {
                const a = document.createElement('a');
                a.href = url;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
            },
            isPrimary: true,
            icon: <Download className="w-4 h-4" />
        });
    
        newActionsForDatabase.push({
            label: "Download Template",
            isPrimary: true,
            iconName: "Download"
        });
        
        const targetSessionId = currentSessionId;
        
        const assistantMessage: Message = {
            id: Date.now().toString(),
            role: "assistant",
            content: `Here's your ${templateType.toUpperCase()} template. You can download it and customize it further, or ask me to deploy it directly.\n ${responseData.template}`,
            timestamp: new Date(),
            actions: newActions
        };
    
        const assistantMessageForDatabase: MessageForDatabase = {
            id: Date.now().toString(),
            role: "assistant",
            content: `Here's your ${templateType.toUpperCase()} template. You can download it and customize it further, or ask me to deploy it directly.`,
            hasActions: 1,
            actions: newActionsForDatabase,
            timestamp: new Date(),
        };
        
        setMessages(prev => [...prev, assistantMessage]);
        
        try {
            await saveMessagesToDatabase(undefined, [assistantMessageForDatabase], targetSessionId);
        } catch (error) {
            console.error("Failed to save template message:", error);
        }
        
        pendingActionsRef.current.clear();
        isProcessingActionsRef.current = false;
    }, [latestResponseDataRef, currentSessionId, setMessages, saveMessagesToDatabase]);

    /**
     * HederaFlow‑flavoured sendMessage helper.
     */
    const sendMessage = useCallback(async (message: string) => {
        // PRE‑FLIGHT CHECKS
        if (!isConnected) {
            setError("Please connect your wallet to interact with HederaFlow");
            return;
        }
        if (!message.trim()) return;

        // Jika belum ada session, buat session baru
        let targetSessionId = currentSessionId;
        if (!targetSessionId) {
            targetSessionId = generateSessionId();
            setCurrentSessionId(targetSessionId);
            setSessionId(targetSessionId);
            setSelected('assistant-' + targetSessionId);
        }
    
        updateLoadingState(true);
        setError(null);
    
        // OPTIMISTICALLY PUSH USER MESSAGE
        const userMessage: Message = {
            id: `user_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            role: "user",
            content: message,
            timestamp: new Date()
        };

        setMessages(prev => [...prev, userMessage]);
        
        // Queue the database save operation
        try {
            await saveMessagesToDatabase([userMessage], undefined, targetSessionId);
        } catch (error) {
            console.error("Failed to save user message:", error);
            // Don't block the flow, just log the error
        }
    
        try {
            // CALL THE HederaFlow AGENT ENDPOINT
            const response = await fetch("/api/ai", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Wallet ${accountId}`
                },
                body: JSON.stringify({ 
                    message,
                    userId,
                })
            });
    
            if (!response.ok) {
                const { error } = await response.json().catch(() => ({}));
                throw new Error(error || `API error: ${response.status}`);
            }
    
            const data = await response.json(); // ← { text, functionName, functionArgs, intent, ... }

            // ---> STORE THE RAW RESPONSE DATA IN THE REF
            latestResponseDataRef.current = data;
            
            // HANDLE ACTIONS
            const actions: MessageAction[] = [];
            const actionsToSaveToDatabase: MessageAction[] = [];

            // HANDLE SEND PAYMENT - Improved detection with comprehensive checks
            if (
                // Check various ways the function name might be represented
                (data.functionName && (
                    data.functionName === "send_payment" ||
                    String(data.functionName).trim().toLowerCase() === "send_payment" ||
                    String(data.functionName).trim().toLowerCase().includes("send_payment") && data.intent === "pay"
                ))
            ) {
                console.log("💸 Adding send_payment action buttons");
                
                const paymentAction = {
                    label: "Confirm Payment",
                    isPrimary: true,
                    icon: <CreditCard className="w-4 h-4" />,
                    onClick: () => {
                        // ---> SIMPLIFIED: Just call executePayment which reads from ref
                        console.log("🅿️ Confirm Payment button onClick triggered. Calling executePayment (ref version)...");
                        executePayment();
                    }
                };
                
                actions.push(paymentAction);
            }

            // HANDLE SCHEDULED PAYEMENT
            else if (data.functionName === "send_scheduled_payment" || data.intent === "scheduled_pay") {
                console.log("💸 Adding send_scheduled_payment action buttons");
                
                const paymentAction = {
                    label: "Confirm Scheduled Payment",
                    isPrimary: true,
                    icon: <CreditCard className="w-4 h-4" />,
                    onClick: () => {
                        // ---> SIMPLIFIED: Just call executeScheduledPayment which reads from ref
                        console.log("🅿️ Confirm Payment button onClick triggered. Calling executeScheduledPayment (ref version)...");
                        executeScheduledPayment();
                    }
                };
                
                actions.push(paymentAction);
            }

            // HANDLE CREATE PAYMENT REQUEST - Improved detection with comprehensive checks
            else if (data.functionName === "create_payment_request" || (data.requestId && data.intent === "request")) {
                console.log("📝 Adding payment request action button");

                if (data.requestId) {
                    console.log("📋 Request ID detected:", data.requestId);
                    
                    // Add the action for the request view
                    const requestAction = createRequestViewAction(data.requestId);
                    console.log("Created request action:", requestAction);
                    if (requestAction) {
                        actions.push(requestAction);
                        actionsToSaveToDatabase.push({
                            label: requestAction.label,
                            href: requestAction.href,
                            isPrimary: requestAction.isPrimary,
                        });
                        console.log("Actions array after push:", actions);
                        console.log("ActionsToSaveToDatabase array after push:", actionsToSaveToDatabase);
                    }
                } else {
                    console.log("⚠️ No requestId found in response");
                }
            }

            // HANDLE DEPLOY SMART CONTRACT
            else if (
                data.functionName === "deploy_dao" ||
                data.functionName === "deploy_custom" ||
                (data.intent === "deploy" && data.functionArgs)
            ) {
                console.log("📋 Adding deploy smart contract action button");
                
                const deployAction = {
                    label: "Deploy Contract",
                    isPrimary: true,
                    icon: <Code className="w-4 h-4" />,
                    onClick: () => {
                        console.log("🚀 Deploy Contract button onClick triggered. Calling deploySmartContract...");
                        deploySmartContract();
                    }
                };
                
                actions.push(deployAction);
            }

            // HANDLE GET TEMPLATE
            else if (
                data.functionName === "get_template" ||
                (data.intent === "template" && data.template)
            ) {
                console.log("📋 Return template in message");
                
                // Just return the templat direclty to the user
                data.text = data.text + '\n' + data.template;
            }

            // HANDLE EXPLAIN SMART CONTRACT
            else if (
                data.functionName === "explain_contract" ||
                (data.intent === "explain_contract" && data.functionArgs)
            ) {
                console.log("📋 Adding explain smart contract");

                // Just return the explanation direclty to the user
                data.text = data.text + '\n' + data.explanationTextSmartContract;
            }
    
            // PUSH ASSISTANT MESSAGE
            const assistantMessage: Message = {
                id: `assistant_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                role: "assistant",
                content: data.text ?? "I'm not sure how to respond to that.",
                timestamp: new Date(),
                actions: actions.length > 0 ? actions : undefined
            };

            if (assistantMessage.actions && assistantMessage.actions.length > 0) {
                pendingActionsRef.current.add(assistantMessage.id);
                isProcessingActionsRef.current = true;
                console.log(`🔒 Message ${assistantMessage.id} marked as having pending actions`);
            }
    
            // PUSH ASSISTANT MESSAGE TO STATE FIRST
            setMessages(prev => [...prev, assistantMessage]);

            // Queue the database save operation
            try {
                if (actionsToSaveToDatabase.length > 0) {
                    const assistantMessageForDatabase: MessageForDatabase = {
                        id: `assistant_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                        role: "assistant",
                        content: data.text ?? "I'm not sure how to respond to that.",
                        hasActions: actionsToSaveToDatabase.length,
                        actions: actionsToSaveToDatabase,
                        timestamp: new Date(),
                    }
                    await saveMessagesToDatabase(undefined, [assistantMessageForDatabase], targetSessionId);
                } else if (actionsToSaveToDatabase.length === 0) {
                    await saveMessagesToDatabase([assistantMessage], undefined, targetSessionId);
                }
                
                // If there are no actions, update the database
                if (!assistantMessage.actions || assistantMessage.actions.length === 0) {
                    await updatedMessagesFromDatabase(targetSessionId);
                } else {
                    console.log(`⏸️ Skipping database update for message with actions: ${assistantMessage.id}`);
                }
                
                await fetchChatSession(userId, accountId, setChatSessions);
                
                // Update selection to current session
                setSelected('assistant-' + targetSessionId);

                updateLoadingState(false);
            } catch (error) {
                console.error("Failed to save assistant message:", error);
                // Don't block the flow, just log the error
            }
        } catch (err) {
            updateLoadingState(false);
            if (isMounted.current) {
                setError(err instanceof Error ? err.message : "Unknown error");
                setMessages(prev => [
                    ...prev,
                    {
                        id: `error_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                        role: "assistant",
                        content:
                            "Sorry, something went wrong while communicating with HederaFlow. Please try again later.",
                        timestamp: new Date()
                    }
                ]);
            }
        }
    }, [
        isConnected, 
        accountId, 
        currentSessionId, 
        updateLoadingState, 
        isMounted, 
        setError, 
        saveMessagesToDatabase, 
        setSessionId, 
        setSelected, 
        userId, 
        setChatSessions,
        createRequestViewAction,
        executePayment,
        deploySmartContract,
        showTemplate,
    ]);

    // Return the current loading state from the ref instead of state for immediate response
    return {
        messages,
        isLoading: loadingRef.current, // Use the ref value directly for more responsive UI
        error,
        sendMessage,
        startNewChat,
        currentSessionId,
        openModal,
        setOpenModal
    };
}