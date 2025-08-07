import { NextRequest, NextResponse } from 'next/server';
import { paymentService } from '@/lib/services/payment-service';
import { ensureServerInitialized } from '@/lib/server-init';

// Get request by ID
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        await ensureServerInitialized();
        
        // Get request ID from URL params
        const { id: requestId } = await params;
        console.log(`API /request/${requestId}: Received request to get payment request with ID ${requestId}`);
        
        // Get payment request
        const paymentRequest = await paymentService.getRequestById(requestId);
        
        if (!paymentRequest) {
            return NextResponse.json({ error: 'Payment request not found' }, { status: 404 });
        }
        
        return NextResponse.json({ request: paymentRequest });
    } catch (error) {
        console.error('Error getting payment request:', error);
        return NextResponse.json({ error: 'Failed to get payment request' }, { status: 500 });
    }
}

// Cancel request
export async function PATCH(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        await ensureServerInitialized();

        // Get request ID from URL params
        
        const { id: requestId } = await params;
        const { action, userId } = await request.json();
        
        if (action !== 'cancel') {
            return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
        }

        if (!requestId) {
            return NextResponse.json({ error: 'Missing request ID' }, { status: 400 });
        }

        if (!userId) {
            return NextResponse.json({ error: 'Missing userID' }, { status: 400 });
        }
        
        console.log(`API /request/${requestId}: Received request to cancel payment request with ID ${requestId}`);
        
        // Verify user through authorization header
        const authHeader = request.headers.get('Authorization');
        if (!authHeader || !authHeader.startsWith('Wallet ')) {
            return NextResponse.json({ error: 'Authorization required' }, { status: 401 });
        }
        
        // Cancel payment request
        const canceledRequest = await paymentService.cancelPaymentRequest(requestId, userId);
        
        return NextResponse.json({ request: canceledRequest });
    } catch (error) {
        console.error('Error canceling payment request:', error);
        
        // Handle specific errors
        if (error instanceof Error) {
            if (error.message.includes('not found')) {
                return NextResponse.json({ error: error.message }, { status: 404 });
            }
            if (error.message.includes('not authorized')) {
                return NextResponse.json({ error: error.message }, { status: 403 });
            }
            if (error.message.includes('already')) {
                return NextResponse.json({ error: error.message }, { status: 400 });
            }
        }
        
        return NextResponse.json({ error: 'Failed to cancel payment request' }, { status: 500 });
    }
}