import { blockchainTransactionSyncService } from '@/lib/services/blockchain/transaction-sync-services';
/**
 * Server initialization tasks
 * This runs when the server starts in production mode or when the development server starts
 */
export async function initializeServer(): Promise<void> {
    try {
        console.log('Initializing server...');
        
        await blockchainTransactionSyncService.initialize();
        console.log(`Blockchain transaction sync service initialized`);
        
        // Add other server initialization tasks here
        
        console.log('Server initialization complete');
    } catch (error) {
        console.error('Error initializing server:', error);
        // Don't throw here, as it would prevent the server from starting
        // Instead, log the error and continue
    }
}

// Clean up function to be called when the server shuts down
export function cleanupServer(): void {
    try {
        console.log('Cleaning up server resources...');
        
        // Clean up blockchain transaction sync service
        blockchainTransactionSyncService.cleanup();
        
        // Add other cleanup tasks here
        
        console.log('Server cleanup complete');
    } catch (error) {
        console.error('Error during server cleanup:', error);
    }
} 