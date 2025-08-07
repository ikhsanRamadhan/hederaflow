// AIAssistantService.ts – HederaFlow Edition with Smart Contract Integration
import { GoogleGenAI, Type, FunctionCallingConfigMode } from "@google/genai";
import { payAgent } from "@/lib/ai/agents/pay-agents";
import { requestAgent } from "@/lib/ai/agents/request-agent";
import { smartContractAgent } from "@/lib/ai/agents/smart-contract-agent";
import { singleton } from "@/lib/singleton";

/* ------------------------------------------------------------------ */
/* 1. TYPES & INTENTS                                                 */
/* ------------------------------------------------------------------ */
export type AssistantIntent =
    | "general"
    | "pay"
    | "scheduled_pay"
    | "request"
    | "smart_contract"
    | "deploy"
    | "explain_contract"
    | "template";

export interface AssistantResponse {
    text: string;
    intent?: AssistantIntent;
    functionName?: string;
    functionArgs?: unknown;
    proposalId?: string;
    voteResult?: unknown;
    statusData?: unknown;
    executionTx?: unknown;
    contractId?: string;
    transactionHash?: string;
    template?: string;
};

/* ------------------------------------------------------------------ */
/* 2. FUNCTION‑CALL DECLARATION FOR INTENT RECOGNITION                */
/* ------------------------------------------------------------------ */
const intentRecognitionFunctionDeclaration = {
    name: "recognize_intent",
    description: "Determines the user's intent from their message.",
    parameters: {
        type: Type.OBJECT,
        properties: {
            intent: {
                type: Type.STRING,
                description: "The Recognised intent",
                enum: ["general", "pay", "scheduled_pay", "request", "smart_contract", "deploy", "template", "explain_contract"]
            },
            confidence: { type: Type.NUMBER, description: "Confidence level (0-1) in the intent recognition" },
            entities: {
                type: Type.OBJECT,
                description: "Extracted entities from the message",
                properties: {
                    recipient:   { type: Type.STRING,  description: "Recipient accountID" },
                    amount:      { type: Type.STRING,  description: "Payment amount if detected if detected" },
                    description: { type: Type.STRING,  description: "Description if detected" },
                    action:      { type: Type.STRING,  description: "Encoded on-chain action" },
                    contractName: { type: Type.STRING, description: "Smart contract name" },
                    contractId:   { type: Type.STRING, description: "Smart contract ID" },
                    templateType: { type: Type.STRING, enum: ["dao", "token", "multisig"], description: "Template type" },
                    solidityCode: { type: Type.STRING, description: "Solidity source code" }
                }
            }
        },
        required: ["intent"]
    }
};

/* ------------------------------------------------------------------ */
/* 3. SERVICE IMPLEMENTATION                                          */
/* ------------------------------------------------------------------ */
export class AIAssistantService {
    private apiKey: string;
    private genAI: GoogleGenAI;
    private systemInstruction: string;

    constructor(apiKey: string) {
        if (!apiKey || !apiKey?.trim()) throw new Error("Missing Google GenAI API key");
        this.apiKey = apiKey.trim();
        this.genAI = new GoogleGenAI({ apiKey: apiKey.trim() });

        this.systemInstruction = `
            You are HederaFlow's AI governance assistant.
            Your job is to help DAO members on Hedera:

            1. **pay** - Send payments to other users, and creating and managing payment requests.
            2. **scheduled_pay** - Send scheduled payments to other users.
            3. **request** - Create and manage payment requests.
            4. **smart_contract** - Deploy and manage (DAO, token, multisig).
            5. **deploy** - Deploy specific smart contract with custom parameters.
            6. **template** - Get smart contract templates.
            7. **explain_contract** - Explain smart contracts.
            8. **general** - Answer HederaFlow or Hedera questions.

            When a user messages you, determine their intent and categorize it as:

            - "pay": User wants to send a payment or create a payment request.
            - "scheduled_pay": User wants to create a scheduled payment.
            - "request": User wants to create a payment request.
            - "smart_contract": User wants to work with smart contracts (deploy, get templates, etc.).
            - "deploy": User wants to deploy a specific smart contract.
            - "template": User wants to get a smart contract template.
            - "explain_contract": User wants to explain a smart contract.
            - "general": User wants to ask a general question about HederaFlow or Hedera.

            Smart contract related keywords:
            - "deploy", "contract", "DAO", "smart contract", "solidity", "template"
            - "create contract", "deploy DAO", "get template", "multisig", "token contract"
            - "explain contract", "explain dao", "explain multisig", "explain token", "explain smart contract"

            Always detect the intent first, output concise helpful answers, and never request private keys.
            Always be helpful, concise, and focused on addressing the user's needs efficiently, and
            never request private keys.`;
    }

    /* ---------- INTENT RECOGNITION VIA FUNCTION CALL ---------------- */
    private async recognizeIntent(message: string): Promise<{
        intent: AssistantIntent;
        confidence: number;
        entities: {
            recipient?: string;
            amount?: string;
            description?: string;
            contractName?: string;
            contractId?: string;
            templateType?: string;
            solidityCode?: string;
        };
    }> {
        try {
            const response = await this.genAI.models.generateContent({
                model: "gemini-2.0-flash",
                contents: message,
                config: {
                    systemInstruction: this.systemInstruction,
                    tools: [{
                        functionDeclarations: [intentRecognitionFunctionDeclaration]
                    }],
                    toolConfig: {
                        functionCallingConfig: {
                            mode: FunctionCallingConfigMode.ANY
                        }
                    }
                },
            });
        
            // Check if there's a function call in the response
            if (response.functionCalls && response.functionCalls.length > 0) {
                const functionCall = response.functionCalls[0];
                
                if (functionCall.name === "recognize_intent") {
                    const args = functionCall.args as {
                        intent: AssistantIntent;
                        confidence: number;
                        entities: {
                            recipient?: string;
                            amount?: string;
                            description?: string;
                            contractName?: string;
                            contractId?: string;
                            templateType?: string;
                            solidityCode?: string;
                        };
                    };
                    
                    return {
                        intent: args.intent,
                        confidence: args.confidence || 0.8,
                        entities: args.entities || {}
                    };
                }
            }
            
            // Default to general intent if no function call was made
            return {
                intent: "general",
                confidence: 0.5,
                entities: {}
            };
        } catch (error) {
            console.error("Error recognizing intent:", error);
            // Always return a valid intent object to avoid undefined intents
            return {
                intent: "general",
                confidence: 0.5,
                entities: {}
            };
        }
    }

    /* ---------- SMART CONTRACT INTENT DETECTION -------------------- */
    private isSmartContractIntent(message: string): boolean {
        const smartContractKeywords = [
            'deploy', 'contract', 'dao', 'smart contract', 'solidity', 'template',
            'create contract', 'deploy dao', 'get template', 'multisig', 'token contract',
            'deploy contract', 'contract template', 'dao contract', 'token template',
            'explain contract', 'explain dao', 'explain multisig', 'explain token'
        ];
        
        const lowerMessage = message.toLowerCase();
        return smartContractKeywords.some(keyword => lowerMessage.includes(keyword));
    }

    /* ---------- MAIN ENTRY ----------------------------------------- */
    async processMessage(
        message: string,
        accountId: string,
        userId: string
    ): Promise<AssistantResponse> {
        try {
            console.log("AI assistant processing message:", message);
            console.log("AI assistant account ID:", accountId);

            if (!accountId) {
                console.error("Account ID is missing");
                return { 
                    text: "I couldn't verify your account. Please connect your wallet to use the assistant.",
                    intent: "general"
                };
            }

            if (!userId) {
                console.error("User ID is missing");
                return { 
                    text: "I couldn't verify your account. Please connect your wallet to use the assistant.",
                    intent: "general"
                };
            }
            
            // First, check if the message is a smart contract-related query
            if (this.isSmartContractIntent(message)) {
                console.log("Detected smart contract intent, routing to smart contract agent");
                const smartContractAgentInstance = smartContractAgent(this.apiKey, accountId);
                const response = await smartContractAgentInstance.processMessage(message, accountId, userId);
                
                // Map smart contract response intent to our intent types
                let mappedIntent: AssistantIntent = "smart_contract";
                if (response.intent === 'deploy') {
                    mappedIntent = "deploy";
                } else if (response.intent === 'template') {
                    mappedIntent = "template";
                } else if (response.intent === 'explain_contract') {
                    mappedIntent = "explain_contract";
                }
                
                return { ...response, intent: mappedIntent };
            }
            
            // Check if the message is a payment-related query
            if (message.toLowerCase().includes('pay') || 
                message.toLowerCase().includes('send') ||
                message.toLowerCase().includes('hbar') ||
                message.toLowerCase().includes('payment')) {
                
                console.log("Detected payment intent, routing to pay agent");
                const payAgentInstance = payAgent(this.apiKey);
                const response = await payAgentInstance.processMessage(message, accountId, userId);
                
                // Ensure consistent function name format
                if (response.functionName) {
                    console.log("Original function name:", response.functionName);
                    // Normalize function name to lowercase without spaces
                    response.functionName = String(response.functionName).trim().toLowerCase();
                    console.log("Normalized function name:", response.functionName);
                }
                
                // Cast the intent to the correct type
                return { ...response, intent: response.intent as AssistantIntent };
            }
        
            // Recognize intent from user message
            let intent: AssistantIntent = "general";
            
            try {
                const intentResult = await this.recognizeIntent(message);
                intent = intentResult.intent;
                // We don't directly use entities here as they're passed via the original message
                console.log(`Recognized intent: ${intent} for message: "${message.slice(0, 30)}..."`);
            } catch (intentRecognitionError) {
                console.error("Error recognizing intent:", intentRecognitionError);
                // Continue with general intent if intent recognition fails
                intent = "general";
            }
            
            // Route to the appropriate agent based on intent
            try {
                switch (intent) {
                    case "pay":
                    case "scheduled_pay": {
                        const payAgentInstance = payAgent(this.apiKey);
                        const response = await payAgentInstance.processMessage(message, accountId);
                        return { ...response, intent };
                    }

                    case "request": {
                        const requestAgentInstance = requestAgent(this.apiKey);
                        const response = await requestAgentInstance.processMessage(message, accountId, userId);
                        console.log("Request agent response:", response);
                        return { ...response, intent };
                    }

                    case "smart_contract":
                    case "deploy":
                    case "template":
                    case "explain_contract": {
                        const smartContractAgentInstance = smartContractAgent(this.apiKey, accountId);
                        const response = await smartContractAgentInstance.processMessage(message, accountId, userId);
                        return { ...response, intent };
                    }
                    
                    case "general":
                    default: {
                        // For general intent, use the main AI model directly
                        const response = await this.genAI.models.generateContent({
                            model: "gemini-2.0-flash",
                            contents: message,
                            config: {
                                systemInstruction: `
                                    You are a helpful assistant for HederaFlow, a decentralized governance platform on Hedera. 
                                    Answer general questions about smart contracts, HederaFlow, DAO governance, Hedera blockchain, and HBAR.
                                    Keep responses friendly, helpful and concise.
                                    
                                    HederaFlow features:
                                    - Smart contract deployment
                                    - Explain smart contracts
                                    - Payment and request management
                                    - Multi-signature wallets
                                    
                                    If the user wants to:
                                    - Send payments or create requests: suggest using payment commands
                                    - Create proposals or vote: suggest using governance commands
                                    - Deploy smart contracts: suggest using contract deployment commands
                                    - Get contract templates: suggest using template commands
                                    - Explain smart contracts: suggest using explain contract commands
                                `
                            },
                        });
                        
                        return { 
                            text: response.text || "I can help you with payments, HederaFlow governance and smart contract management.",
                            intent
                        };
                    }
                }
            } catch (agentError) {
                console.error(`Error in ${intent} agent:`, agentError);
                return {
                    text: "I'm having trouble processing your request. Please try again later.",
                    intent
                };
            }
        } catch (error) {
            console.error("Error processing AI message:", error);
            return {
                text: "I'm having trouble processing your request. Please try again later.",
                intent: "general"
            };
        }
    }
}

/* ------------------------------------------------------------------ */
/* 4. EXPORT SINGLETON                                                */
/* ------------------------------------------------------------------ */
export const aiAssistantService = (providedApiKey: string): AIAssistantService => {
    return singleton<AIAssistantService>("aiAssistantService", () => {
        // Constructor will throw if key is invalid
        try {
            return new AIAssistantService(providedApiKey);
        } catch (error) {
            // Convert any unexpected errors to a standard format
            const message = error instanceof Error 
                ? error.message 
                : 'Failed to initialize AI Assistant Service';
            throw new Error(message);
        }
    });
};