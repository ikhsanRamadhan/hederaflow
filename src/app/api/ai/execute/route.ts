import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { paymentService } from '@/lib/services/payment-service';

// Schema for send payment action
const sendPaymentSchema = z.object({
    action: z.literal('send_payment'),
    userId: z.string().min(1),
    sender: z.string().min(1),
    recipient: z.string().min(1),
    amount: z.string().min(1),
    description: z.string().optional(),
});

// Schema for send scheduled payment action
const sendScheduledPaymentSchema = z.object({
    action: z.literal('send_scheduled_payment'),
    userId: z.string().min(1),
    sender: z.string().min(1),
    recipient: z.string().min(1),
    amount: z.string().min(1),
    description: z.string().optional(),
    executionTime: z.coerce.date(),
})

// Schema for create payment request action
const createPaymentRequestSchema = z.object({
    action: z.literal('create_payment_request'),
    userId: z.string().min(1),
    amount: z.string().min(1),
    description: z.string().optional(),
    expiresIn: z.number().optional(),
});

// Combined action schema
const actionSchema = z.discriminatedUnion('action', [
    sendPaymentSchema,
    sendScheduledPaymentSchema,
    createPaymentRequestSchema,
]);

// POST handler for executing AI assistant actions
export async function POST(request: NextRequest) {
    try {
        // Parse and validate request body
        const body = await request.json();
        const validationResult = actionSchema.safeParse(body);
        
        if (!validationResult.success) {
            return NextResponse.json({ 
                error: 'Invalid request', 
                details: validationResult.error.issues 
            }, { status: 400 });
        }
        
        // Get wallet address from authorization header
        const authHeader = request.headers.get('Authorization');
        if (!authHeader || !authHeader.startsWith('Wallet ')) {
            return NextResponse.json({ error: 'Authorization required' }, { status: 401 });
        }
        
        // Execute the appropriate action based on the type
        switch (validationResult.data.action) {
            case 'send_payment': {
                // Prepare a payment transaction
                const { userId, sender, recipient, amount, description } = validationResult.data;
                
                // Create the payment in our database
                const result = await paymentService.createPayment({
                    amount,
                    notes: description,
                    userId: userId,
                    senderAccountId: sender,
                    recipient: recipient,
                });
                
                if (!result.success) {
                    return NextResponse.json({ 
                        error: result.error || 'Failed to create payment', 
                        code: result.code 
                    }, { status: 400 });
                }
                
                // Return the payment details including transaction data needed for wallet signing
                return NextResponse.json({
                    success: true,
                    message: `Payment of ${amount} HBAR to ${recipient} is ready for confirmation.`,
                    payment: result.payment,
                    transactionData: {
                        recipientAddress: recipient,
                        amount,
                        description,
                        needsWalletSignature: true
                    },
                    intent: 'pay'
                });
            }

            case 'send_scheduled_payment': {
                // Prepare a payment transaction
                const { userId, sender, recipient, amount, description, executionTime } = validationResult.data;
                
                // Create the payment in our database
                const result = await paymentService.createScheduledPayment({
                    amount,
                    notes: description,
                    userId: userId,
                    senderAccountId: sender,
                    recipient: recipient,
                    executionTime
                });
                
                if (!result.success) {
                    return NextResponse.json({ 
                        error: result.error || 'Failed to create payment', 
                        code: result.code 
                    }, { status: 400 });
                }
                
                // Return the payment details including transaction data needed for wallet signing
                return NextResponse.json({
                    success: true,
                    message: `Scheduled payment of ${amount} HBAR to ${recipient} is ready for confirmation.`,
                    payment: result.payment,
                    transactionData: {
                        recipientAddress: recipient,
                        amount,
                        description,
                        needsWalletSignature: true
                    },
                    intent: 'scheduled_pay'
                });
            }
            
            case 'create_payment_request': {
                // Create a payment request
                const { userId, amount, description, expiresIn } = validationResult.data;
                
                if (!userId) {
                    return NextResponse.json({ 
                        error: 'userId not found' 
                    }, { status: 404 });
                }
                
                // Calculate expiry date if expiresIn is provided
                let expiresAt: Date | undefined = undefined;
                if (expiresIn) {
                    expiresAt = new Date();
                    expiresAt.setDate(expiresAt.getDate() + expiresIn);
                }
                
                // Create the request
                const request = await paymentService.createPaymentRequest(
                    userId,
                    amount,
                    description,
                    expiresAt
                );
                
                if (request === null) {
                    return NextResponse.json({ 
                        error: 'Failed to create payment request' 
                    }, { status: 404 });
                }

                // Return the request details with the ID
                return NextResponse.json({
                    success: true,
                    message: `Payment request for ${amount} HBAR created successfully.`,
                    request,
                    requestId: request.id,
                    intent: 'request'
                });
            }
            
            default:
                return NextResponse.json({ 
                    error: 'Unsupported action' 
                }, { status: 400 });
        }
    } catch (error) {
        console.error('Error executing AI assistant action:', error);
        return NextResponse.json(
            { error: 'Failed to execute action', details: error instanceof Error ? error.message : 'Unknown error' }, 
            { status: 500 }
        );
    }
};
