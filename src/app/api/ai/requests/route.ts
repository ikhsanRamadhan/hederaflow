import { ensureServerInitialized } from '@/lib/server-init';
import { paymentService } from '@/lib/services/payment-service';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

// Schema for creating a payment request
const createRequestSchema = z.object({
    userId: z.string().min(1),
    amount: z.string().min(1),
    notes: z.string().max(500).optional(),
    expiresAt: z.date().optional(),
});

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const validationResult = createRequestSchema.safeParse(body);
        
        if (!validationResult.success) {
            console.error('Validation error /request:', validationResult.error.issues);
            return NextResponse.json({ 
                error: 'Invalid request', 
                details: validationResult.error.issues 
            }, { status: 400 });
        }

        const { userId, amount, notes, expiresAt } = validationResult.data;
        console.log(`API /request: Received request to create payment request for amount ${amount} with notes ${notes} and expires at ${expiresAt}`);

        // Call the service to create the payment request
        const result = await paymentService.createPaymentRequest(userId, amount, notes, expiresAt);

        if (result === null) {
            console.error(`API /request: Failed to create payment request`);
            return NextResponse.json({ 
                error: 'Failed to create payment request' 
            }, { status: 404 });
        }

        console.log(`API /request: Successfully created payment request with ID ${result._id}`);
        // Return success response
        return NextResponse.json({ success: true }, { status: 200 });
    } catch (error) {
        console.error('Error creating payment request:', error);
        return NextResponse.json({ error: 'Error creating payment request' }, { status: 500 });
    }
};

// GET handler for getting all requests
export async function GET(request: NextRequest) {
    try {
        // Ensure server services are initialized
        await ensureServerInitialized();

        const userID = request.nextUrl.searchParams.get('userID');

        if (!userID) {
            console.error('API /requests: Missing userID parameter');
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

        const requests = await paymentService.getAllPaymentRequests(userID);

        if (!requests) {
            console.error('API /requests: Failed to get requests');
            return NextResponse.json({ error: 'Failed to get requests' }, { status: 400 });
        }

        return NextResponse.json(requests);
    } catch (error) {
        console.error('API /requests: Error executing AI assistant action for getting requests:', error);
        return NextResponse.json(
            { error: 'Failed to execute action', details: error instanceof Error ? error.message : 'Unknown error' }, 
            { status: 500 }
        );
    }
};