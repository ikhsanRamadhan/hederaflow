/* eslint-disable @typescript-eslint/no-unused-vars */
import { Payment, ScheduledPayment } from "@/app/(models)/payment";
import { hederaMirrorNodeService } from "./hedera-mirror-node";
import { paymentService } from "../payment-service";
import { singleton } from "@/lib/singleton";

export class BlockchainTransactionSyncService {
    private syncInterval: NodeJS.Timeout | null = null;
    public isInitialized = false;
    private transferListeners: Record<string, () => void> = {};

    // Initialize the transaction sync service
    public async initialize(): Promise<void> {
        if (this.isInitialized) {
            console.log('Blockchain sync service already initialized');
            return;
        }

        try {
            console.log('Initializing blockchain sync service...');

            // Start periodic full sync (catch any missed events)
            this.startPeriodicSync(30);

            this.isInitialized = true;
            console.log('Blockchain sync service initialized');
        } catch (error) {
            console.error('Error initializing blockchain sync service:', error);
        }
    }

    /**
     * Detects and fixes stale pending transactions
     * Identifies transactions that have been pending for too long and resolves them
     * @param hoursOld Number of hours after which a pending transaction is considered stale
     * @returns Number of stale transactions processed
     */
    public async detectAndFixStaleTransactions(hoursOld = 2): Promise<number> {
        try {
            console.log(`Checking for stale pending transactions older than ${hoursOld} hours`);

            // Calculate cutoff time
            const cutoffTime = new Date();
            cutoffTime.setHours(cutoffTime.getHours() - hoursOld);

            // Find payments that have been pending for too long
            const stalePayments = await Payment.find({ status: 'PENDING', createdAt: { $lt: cutoffTime } });

            if (stalePayments.length === 0) {
                console.log('No stale pending transactions found');
                return 0;
            }

            console.log(`Found ${stalePayments.length} stale pending transactions`);
            
            let resolvedCount = 0;

            for (const payment of stalePayments) {
                try {
                    // Safely access sender and recipient usernames with null checks
                    const senderUsername = payment.senderId?.username;
                    const recipientUsername = payment.recipientId?.username;

                    console.log(`Attempting to resolve stale payment with ID ${payment._id} from ${senderUsername} to ${recipientUsername}`);

                    // If there is no transactionId, skip this payment
                    if (!payment.transactionId) {
                        console.log(`Transaction ID not found for payment with ID ${payment._id}`);
                        await paymentService.failPayment(payment._id.toString());
                        resolvedCount++;
                        continue;
                    }

                    // Check if the transaction exists on the blockchain
                    try {
                        const status = await hederaMirrorNodeService.getTransactionStatus(payment.transactionId);

                        if (status === 'SUCCESS') {
                            console.log(`Transaction with ID ${payment.transactionId} found on the blockchain`);
                            await paymentService.confirmPayment(payment._id.toString(), payment.transactionId);
                            resolvedCount++;
                        } else if (status === 'FAILED') {
                            console.log(`Transaction with ID ${payment.transactionId} failed on the blockchain`);
                            await paymentService.failPayment(payment._id.toString());
                            resolvedCount++;
                        } else {
                            console.log(`Transaction with ID ${payment.transactionId} is still pending on the blockchain`);
                            resolvedCount++;
                        }  
                    } catch (error) {
                        console.log(`Transaction with ID ${payment.transactionId} not found on the blockchain`);
                        resolvedCount++;
                    }
                } catch (updateError) {
                    console.error(`Failed to update error info for payment ${payment.id}:`, updateError);
                }
            }

            console.log(`Fixed ${resolvedCount} stale pending transactions`);
            return resolvedCount;
        } catch (error) {
            console.error('Error detecting and fixing stale transactions:', error);
            return 0;
        }
    }

    /**
     * Start the periodic sync service
     * This will sync payments with the blockchain every 30 seconds
     */
    startPeriodicSync(intervalSeconds = 30): void {
        const interval = intervalSeconds;

        // Clear any existing interval first
        this.stopPeriodicSync();

        // Set up a new interval for periodic syncing
        this.syncInterval = setInterval(() => {
            // First check pending payments
            this.syncPendingPayments()
            .catch((error: Error) => console.error('Error in periodic payment sync:', error));

            // Then check expired requests
            this.syncExpiredRequests()
            .catch((error: Error) => console.error('Error in periodic request sync:', error));
        }, interval * 1000);
        
        console.log(`Blockchain sync service will run every ${interval} seconds`);
    }

    /**
     * Stop the periodic sync service
     */
    stopPeriodicSync(): void {
        if (this.syncInterval) {
            clearInterval(this.syncInterval);
            this.syncInterval = null;
        }
        
        // Clean up any event listeners
        for (const key in this.transferListeners) {
            try {
                this.transferListeners[key]();
            } catch (error) {
                console.error(`Error cleaning up listener ${key}:`, error);
            }
        }
        this.transferListeners = {};
    }

    /**
     * Sync pending payments with the blockchain
     */
    private async syncPendingPayments(): Promise<void> {
        try {
            await this.performFullSync();
            await this.performFullScheduledPaymentSync();
        } catch (error) {
            console.error('Error syncing pending payments:', error);
        }
    }

    /**
     * Sync expired requests
     */
    private async syncExpiredRequests(): Promise<void> {
        try {
            await this.performFullExpiredRequestSync();
        } catch (error) {
            console.error('Error syncing expired requests:', error);
        }
    }

    /**
     * Perform a full sync of recent transactions
     * This catches any events that might have been missed
     */
    private async performFullSync(): Promise<void> {
        try {
            console.log(`Performing full sync...`);

            // Get all pending payments
            const pendingPayments = await Payment.find({ status: 'PENDING' });

            // If there are no pending payments, exit
            if (pendingPayments.length === 0) {
                console.log('No pending payments found');
                return;
            }

            console.log(`Found ${pendingPayments.length} pending payments to check`);

            // For each pending payment, check if it has been confirmed on-chain
            for (const payment of pendingPayments) {
                // If there is no transactionId, skip this payment
                if (!payment.transactionId) {
                    console.log(`Transaction ID not found for payment with ID ${payment._id}`);
                    await paymentService.failPayment(payment._id.toString());
                    continue;
                }

                try {
                    // Get the transaction status
                    const status = await hederaMirrorNodeService.getTransactionStatus(payment.transactionId);

                    // If the transaction is confirmed, update the payment status
                    if (status === 'SUCCESS') {
                        console.log(`Transaction with ID ${payment.transactionId} found on the blockchain`);
                        await paymentService.confirmPayment(payment._id.toString(), payment.transactionId);
                    } else if (status === 'FAILED') {
                        console.log(`Transaction with ID ${payment.transactionId} failed on the blockchain`);
                        await paymentService.failPayment(payment._id.toString());
                    }
                } catch (error) {
                    console.error(`Error checking transaction status for payment ${payment.id}:`, error);
                }
            }
        } catch (error) {
            console.error('Error performing full sync:', error);
        }
    }

    /**
     * Perform a full scheduled payment sync
     */
    private async performFullScheduledPaymentSync(): Promise<void> {
        try {
            console.log(`Performing full scheduled payment sync...`);
            
            // Process PENDING payments
            await this.processPendingPayments();
            
            // Process SCHEDULED payments
            await this.processScheduledPayments();
            
        } catch (error) {
            console.error('Error performing full scheduled payment sync:', error);
        }
    }
    
    /**
     * Process PENDING scheduled payments
     */
    private async processPendingPayments(): Promise<void> {
        const scheduledPayments = await ScheduledPayment.find({ status: 'PENDING' });
        
        if (scheduledPayments.length === 0) {
            console.log('No PENDING scheduled payments found');
            return;
        }
    
        console.log(`Found ${scheduledPayments.length} PENDING scheduled payments to check`);
    
        for (const scheduledPayment of scheduledPayments) {
            await this.processIndividualPayment(scheduledPayment, 'PENDING');
        }
    }
    
    /**
     * Process SCHEDULED scheduled payments
     */
    private async processScheduledPayments(): Promise<void> {
        const scheduleds = await ScheduledPayment.find({ status: 'SCHEDULED' });
        
        if (scheduleds.length === 0) {
            console.log('No SCHEDULED scheduled payments found');
            return;
        }
    
        console.log(`Found ${scheduleds.length} SCHEDULED scheduled payments to check`);
    
        for (const scheduled of scheduleds) {
            const now = new Date();
            if (now > scheduled.executionTime) {
                await this.processIndividualPayment(scheduled, 'SCHEDULED');
            }
        }
    }
    
    /**
     * Process an individual scheduled payment
     */
    private async processIndividualPayment(payment: any, paymentType: 'PENDING' | 'SCHEDULED'): Promise<void> {
        if (!payment.transactionId) {
            console.log(`Transaction ID not found for scheduled payment with ID ${payment._id}`);
            await paymentService.failScheduledPayment(payment._id.toString());
            return;
        }
    
        try {
            const getStatusMethod = paymentType === 'SCHEDULED' 
                ? 'getScheduledTransactionStatus' 
                : 'getTransactionStatus';
                
            const status = await hederaMirrorNodeService[getStatusMethod](payment.transactionId);
            
            if (status === 'SUCCESS') {
                console.log(`Scheduled payment with ID ${payment.transactionId} found on the blockchain`);
                
                if (paymentType === 'SCHEDULED') {
                    await paymentService.confirmScheduledPayment(payment._id.toString(), payment.transactionId);
                } else {
                    await paymentService.updateStatusScheduledPayment(payment._id.toString());
                }
            } else if (status === 'FAILED') {
                console.log(`Scheduled payment with ID ${payment.transactionId} failed on the blockchain`);
                await paymentService.failScheduledPayment(payment._id.toString());
            } else {
                console.log(`Scheduled payment with ID ${payment.transactionId} is still pending execution`);
            }
        } catch (error) {
            console.error(`Error checking transaction status for scheduled payment ${payment._id}:`, error);
        }
    }
    
    /**
     * Perform a full sync of expired requests
     */
    private async performFullExpiredRequestSync(): Promise<void> {
        try {
            console.log(`Performing full expired request sync...`);
            const resolvedCount = await paymentService.updateExpiredRequests();
            console.log(`Fixed ${resolvedCount} expired requests`);
        } catch (error) {
            console.error('Error performing full expired request sync:', error);
        }
    }

    /**
     * Stop all blockchain monitoring and sync tasks
     */
    public cleanup(): void {
        // Clean up all transfer listeners
        Object.values(this.transferListeners).forEach(cleanup => {
            try {
                cleanup();
            } catch (error) {
                console.error('Error cleaning up transfer listener:', error);
            }
        });
        
        // Clear the transfer listeners
        this.transferListeners = {};
        
        // Clean up sync interval
        if (this.syncInterval) {
            clearInterval(this.syncInterval);
            this.syncInterval = null;
        }
        
        this.isInitialized = false;
        console.log('Blockchain sync service cleaned up');
    }
};

// Export singleton instance
export const blockchainTransactionSyncService = singleton(BlockchainTransactionSyncService);