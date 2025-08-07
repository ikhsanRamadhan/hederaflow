import { HederaAgentKit, ServerSigner } from 'hedera-agent-kit';

export async function useHederaAgentKit() {
    const signer = new ServerSigner(
        process.env.NEXT_PUBLIC_HEDERA_ACCOUNT_ID!,
        process.env.NEXT_PUBLIC_HEDERA_PRIVATE_KEY!,
        'testnet'
    );
    const kit = new HederaAgentKit(signer, undefined, 'autonomous');
    
    await kit.initialize();
    
    return kit;
}