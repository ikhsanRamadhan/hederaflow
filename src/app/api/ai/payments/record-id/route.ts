import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { paymentService } from '@/lib/services/payment-service';

// Schema for the request body
const recordIdSchema = z.object({
    action: z.enum(['send_payment', 'send_scheduled_payment']),
    paymentId: z.string().min(1, { message: 'Payment ID is required' }),
    transactionId: z.string().regex(
        /^0\.0\.\d+@\d+\.\d+$/,
        { message: 'Invalid Hedera transaction ID format' }
    ),
});

// POST handler for recording the transaction id
export async function POST(request: NextRequest) {
    try {
        // Parse and validate request body
        const body = await request.json();
        const validationResult = recordIdSchema.safeParse(body);

        if (!validationResult.success) {
        console.error('Invalid request body for /record-id:', validationResult.error.issues);
        return NextResponse.json({ 
            error: 'Invalid request', 
            details: validationResult.error.issues 
        }, { status: 400 });
        }

        const { action, paymentId, transactionId } = validationResult.data;
        console.log(`API /record-id: Received request to record id ${transactionId} for payment ${paymentId}`);

        if (action === 'send_payment') {
            // Call the service to update the database
            const result = await paymentService.recordTransactionId(paymentId, transactionId);

            if (!result.success) {
                console.error(`API /record-id: Failed to update id for payment ${paymentId}:`, result.error);
                return NextResponse.json({ 
                    error: result.error || 'Failed to record transaction id' 
                }, { status: result.code === 'NOT_FOUND' ? 404 : 500 }); // Return 404 if payment not found
            }

            console.log(`API /record-id: Successfully recorded id for payment ${paymentId}`);
            // Return success response
            return NextResponse.json({ success: true }, {
                headers: {
                    'Access-Control-Allow-Origin': '*',
                    'Access-Control-Allow-Methods': 'POST, OPTIONS',
                    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
                }
            });
        } else if (action === 'send_scheduled_payment') {
           // Call the service to update the database
            const result = await paymentService.recordScheduledTransactionId(paymentId, transactionId);

            if (!result.success) {
                console.error(`API /record-id: Failed to update id for payment ${paymentId}:`, result.error);
                return NextResponse.json({ 
                    error: result.error || 'Failed to record transaction id' 
                }, { status: result.code === 'NOT_FOUND' ? 404 : 500 }); // Return 404 if payment not found
            }

            console.log(`API /record-id: Successfully recorded id for scheduled payment ${paymentId}`);
            // Return success response
            return NextResponse.json({ success: true }, {
                headers: {
                    'Access-Control-Allow-Origin': '*',
                    'Access-Control-Allow-Methods': 'POST, OPTIONS',
                    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
                }
            });
        }

    } catch (error) {
        console.error('Error in /api/payments/record-id:', error);
        return NextResponse.json(
            { error: 'Internal server error' }, 
            { status: 500 }
        );
    }
}

// OPTIONS handler for CORS preflight requests
export async function OPTIONS() {
    return new NextResponse(null, {
        status: 200,
        headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        },
    });
}