import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { paymentService } from '@/lib/services/payment-service';
import { ensureServerInitialized } from '@/lib/server-init';

// Schema for send payment action
const sendPaymentSchema = z.object({
    amount: z.string().min(1),
    userId: z.string().min(1),
    recipientAccountId: z.string().min(1),
    requestId: z.string().min(1),
    notes: z.string().min(1),
    transactionId: z.string().min(1),
});

// POST handler for executing AI assistant actions for sending payments
export async function POST(request: NextRequest) {
    try {
        // Ensure server services are initialized
        await ensureServerInitialized();

        // Parse and validate request body
        const body = await request.json();
        const validationResult = sendPaymentSchema.safeParse(body);
        
        if (!validationResult.success) {
            console.error('Validation error /payments:', validationResult.error.issues);
            return NextResponse.json({ 
                error: 'Invalid request', 
                details: validationResult.error.issues 
            }, { status: 400 });
        }
        
        const { amount, userId, recipientAccountId, requestId, notes, transactionId } = body;
        
        // Get wallet address from authorization header
        const authHeader = request.headers.get('Authorization');
        if (!authHeader || !authHeader.startsWith('Wallet ')) {
            console.error("API /payments: Missing or invalid Authorization header:", authHeader);
            return NextResponse.json({ error: 'Authorization required' }, { status: 401 });
        }

        const accountID = authHeader.replace('Wallet ', '');
        console.log("Account ID:", accountID);

        // Add requiredConfirmation flag to ensure the client triggers wallet UI
        const shouldRequireConfirmation = true;
        
        // Create the payment in wallet
        const result = await paymentService.createPayment({
            amount,
            notes,
            userId,
            senderAccountId: accountID,
            recipient: recipientAccountId,
            transactionId,
            requestId
        });
        
        if (!result.success) {
            console.error('API /payments: Failed to create payment:', result.error);
            return NextResponse.json({ 
                error: result.error || 'Failed to create payment', 
            }, { status: 400 });
        }
        
        // Return the created payment record along with recipient info for blockchain transaction
        return NextResponse.json({ 
            payment: result.payment,
            recipientAccountId: recipientAccountId,
            requiredConfirmation: shouldRequireConfirmation,
            message: 'Payment initialized. Please complete the blockchain transaction.'
        });
    } catch (error) {
        console.error('API /payments: Error executing AI assistant action for sending payment:', error);
        return NextResponse.json(
            { error: 'Failed to execute action', details: error instanceof Error ? error.message : 'Unknown error' }, 
            { status: 500 }
        );
    }
};

// GET handler for getting all payments
export async function GET(request: NextRequest) {
    try {
        // Ensure server services are initialized
        await ensureServerInitialized();

        const userID = request.nextUrl.searchParams.get('userID');

        if (!userID) {
            console.error('API /payments: Missing userID parameter');
            return NextResponse.json({ error: 'Missing userID parameter' }, { status: 400 });
        }

        // Get wallet address from authorization header
        const authHeader = request.headers.get('Authorization');
        if (!authHeader || !authHeader.startsWith('Wallet ')) {
            console.error("Missing or invalid Authorization header:", authHeader);
            return NextResponse.json({ error: 'Authorization required' }, {
                status: 401,
                headers: {
                    'Access-Control-Allow-Origin': '*',
                    'Access-Control-Allow-Methods': 'GET, OPTIONS',
                    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
                }
            });
        }

        const payments = await paymentService.getAllPayments(userID);

        if (!payments) {
            console.error('API /payments: Failed to get all payments');
            return NextResponse.json({ error: 'Failed to get all payments' }, { status: 400 });
        }

        return NextResponse.json(payments);
    } catch (error) {
        console.error('API /payments: Error executing AI assistant action for getting payments:', error);
        return NextResponse.json(
            { error: 'Failed to execute action', details: error instanceof Error ? error.message : 'Unknown error' }, 
            { status: 500 }
        );
    }
};
