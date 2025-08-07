/* eslint-disable @typescript-eslint/no-unused-vars */
import { NextRequest, NextResponse } from 'next/server';
import solc from "solc";

export async function POST(request: NextRequest) {
    console.log('Smart contract compilation API route called...');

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
        const sourceCode = body.sourceCode;

        if (!sourceCode) return NextResponse.json({ error: 'Missing source code' }, { status: 400 });

        const input = {
            language: "Solidity",
            sources: {
                "Contract.sol": {
                content: sourceCode,
                },
            },
            settings: {
                outputSelection: {
                "*": {
                    "*": ["abi", "evm.bytecode"],
                },
                },
            },
        };

        const output = JSON.parse(solc.compile(JSON.stringify(input)));

        if (output.errors) {
            const errors = output.errors.filter((e: any) => e.severity === 'error');
            if (errors.length > 0) {
                console.error('Compilation errors:', errors);
                return NextResponse.json({ error: 'Compilation failed', details: errors }, { status: 400 });
            }
        }

        const contractFile = output.contracts["Contract.sol"];
        if (!contractFile) {
            return NextResponse.json({ error: 'Contract.sol not found in compilation output' }, { status: 500 });
        }

        const contractName = Object.keys(contractFile)[0];
        const compiled = contractFile[contractName];

        return NextResponse.json({
            abi: compiled.abi,
            bytecode: compiled.evm.bytecode.object,
        });
    } catch (err: any) {
        console.error(err);
        return NextResponse.json({ error: 'Error compiling smart contract: ' + err.message }, { status: 500 });
    }
}