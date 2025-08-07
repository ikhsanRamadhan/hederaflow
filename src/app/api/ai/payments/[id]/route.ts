import { NextRequest, NextResponse } from 'next/server';
import { paymentService } from '@/lib/services/payment-service';
import { ensureServerInitialized } from '@/lib/server-init';

// Get a payment by ID
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        // Ensure server services are initialized
        await ensureServerInitialized();

        // Get request ID from URL params
        const { id: paymentId } = await params;

        if (!paymentId) {
        return NextResponse.json(
            { error: 'Payment ID is required' },
            { status: 400 }
        );
        }

        // Get the payment by ID
        const payment = await paymentService.getPaymentById(paymentId);

        if (!payment) {
            return NextResponse.json(
                { error: 'Payment not found' },
                { status: 404 }
            );
        }

        // Return the payment data
        return NextResponse.json({ payment });
    } catch (error) {
        console.error('Error getting payment by ID:', error);
        return NextResponse.json(
            {
                error: 'Failed to get payment',
                details: error instanceof Error ? error.message : 'Unknown error'
            },
            { status: 500 }
        );
    }
}