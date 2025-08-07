import { NextRequest, NextResponse } from 'next/server';
import { smartContractService } from '@/lib/services/smart-contract-service';

export async function POST(request: NextRequest) {
    try {
        // Get wallet address from authorization header
        const authHeader = request.headers.get('Authorization');
        if (!authHeader || !authHeader.startsWith('Wallet ')) {
            console.error("Missing or invalid Authorization header:", authHeader);
            return NextResponse.json({ error: 'Authorization required' }, { 
                status: 401,
                headers: {
                    'Access-Control-Allow-Origin': '*',
                    'Access-Control-Allow-Methods': 'POST, OPTIONS',
                    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
                }
            });
        }

        const body = await request.json();
        const { name, contractId, creatorId, abi, bytecode } = body;

        if (!name || !contractId || !creatorId || !abi || !bytecode) {
            return NextResponse.json({ error: 'Missing required fields for smart contract' }, { status: 400 });
        }

        const result = await smartContractService.createSmartContract({ name, contractId, creatorId, abi, bytecode });

        if (!result.success) {
            return NextResponse.json({ 
                error: result.error || 'Failed to create smart contract', 
                code: result.code 
            }, { status: 400 });
        }

        // Return success response
        return NextResponse.json({ success: true, smartContract: result.smartContract }, { status: 200 });
    } catch (error) {
        console.error('Error creating smart contract:', error);
        return NextResponse.json({ error: 'Error creating smart contract' }, { status: 500 });
    }
}

// GET handler for getting all smart contracts
export async function GET(request: NextRequest) {
    try {
        // Get userId from query parameter
        const userId = request.nextUrl.searchParams.get('userID');

        if (!userId) {
            console.error('API /smartcontracts: Missing userID parameter');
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

        const smartContracts = await smartContractService.getAllSmartContracts(userId);

        if (!smartContracts) {
            console.error('API /smartcontracts: Failed to get all smart contracts');
            return NextResponse.json({ error: 'Failed to get all smart contracts' }, { status: 500 });
        }
        
        // Return success response
        return NextResponse.json(smartContracts);
    } catch (error) {
        console.error('Error getting all smart contracts:', error);
        return NextResponse.json({ error: 'Error getting all smart contracts' }, { status: 500 });
    }
}