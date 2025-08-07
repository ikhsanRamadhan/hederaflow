/* eslint-disable @typescript-eslint/no-unused-vars */
import { NextRequest, NextResponse } from 'next/server';
import { HashinalsWalletConnectSDK } from '@hashgraphonline/hashinal-wc';
import { BrowserHCSClient } from '@hashgraphonline/standards-sdk';

export async function POST(request: NextRequest) {
    try {
        const instance = HashinalsWalletConnectSDK.getInstance();

        const client = new BrowserHCSClient({
            network: 'testnet',
            hwc: instance,
        });

        const result = await client.findRegistrations({
            network: 'testnet',
        });

        if (!result.success || !result.registrations.length) {
            return NextResponse.json({ error: 'No AI agents found' }, { status: 500 });
        }

        console.log(`Found agent: `, result.registrations[0].metadata);

        const agent = result.registrations[0];

        return NextResponse.json({ agent: agent }, { status: 200 });
    } catch (error) {
        console.error('Failed to test AI agent:', error);
        return NextResponse.json({ error: 'Failed to test AI agent' }, { status: 500 });
    }
}