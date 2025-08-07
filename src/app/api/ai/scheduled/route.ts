import { ensureServerInitialized } from "@/lib/server-init";
import { paymentService } from "@/lib/services/payment-service";
import { NextRequest, NextResponse } from "next/server";


// GET handler for getting all scheduled payments
export async function GET(request: NextRequest) {
    try {
        // Ensure server services are initialized
        await ensureServerInitialized();

        const userID = request.nextUrl.searchParams.get('userID');

        if (!userID) {
            console.error('API /scheduled: Missing userID parameter');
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

        const scheduledPayments = await paymentService.getAllScheduledPayments(userID);

        if (!scheduledPayments) {
            console.error('API /payments: Failed to get all payments');
            return NextResponse.json({ error: 'Failed to get all payments' }, { status: 400 });
        }

        return NextResponse.json(scheduledPayments);
    } catch (error) {
        console.error('API /payments: Error executing AI assistant action for getting payments:', error);
        return NextResponse.json(
            { error: 'Failed to execute action', details: error instanceof Error ? error.message : 'Unknown error' }, 
            { status: 500 }
        );
    }
};