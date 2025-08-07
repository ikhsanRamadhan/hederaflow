/* eslint-disable @typescript-eslint/no-unused-vars */
// Server-Side Compatible Version
import { singleton } from "@/lib/singleton";
import { hederaAddressSchema } from "@/app/(schemas)/hederaAddressSchema";
import { paymentService } from "@/lib/services/payment-service";

// Define types for function arguments
interface SendPaymentArgs {
    recipient: string;
    amount: string;
    description?: string;
    executionTime?: number;
    executionUnit?: 'minutes' | 'hours' | 'days';
}

interface CreatePaymentRequestArgs {
    amount: string;
    description?: string;
    expiresIn?: number;
    expiresUnit?: 'minutes' | 'hours' | 'days';
}

// Define type for the payment response
interface PayResponse {
    text: string;
    functionName?: string;
    functionArgs?: SendPaymentArgs | CreatePaymentRequestArgs;
    requestId?: string;
    intent?: string;
};

// PayAgent class using direct HTTP requests to Gemini API
export class PayAgent {
    private apiKey: string;
    private baseURL: string = "https://generativelanguage.googleapis.com/v1beta";

    constructor(apiKey: string) {
        if (!apiKey || apiKey.trim() === '') {
            throw new Error('Gemini API key is required for Pay Agent');
        }
        this.apiKey = apiKey.trim();
    }

    private async callGeminiAPI(message: string): Promise<any> {
        const url = `${this.baseURL}/models/gemini-2.0-flash:generateContent?key=${this.apiKey}`;
        
        const requestBody = {
            contents: [{
                parts: [{
                    text: `${message}

                    Please analyze this message and determine if it's a payment request. If it is, respond with JSON in this format:
                    {
                        "action": "send_payment" | "send_scheduled_payment" | "create_payment_request",
                        "recipient": "account_id_here (for send_payment and send_scheduled_payment only)",
                        "amount": "amount_here",
                        "description": "optional description",
                        "expiresIn": number (for payment request only - the numeric value),
                        "expiresUnit": "minutes" | "hours" | "days" (for payment request only - the time unit),
                        "executionTime": number (for scheduled payment only - the numeric value),
                        "executionUnit": "minutes" | "hours" | "days" (for scheduled payment only - the time unit),
                    }

                    IMPORTANT RULES FOR ACTION SELECTION:
                    1. Use "send_payment" ONLY when the user wants to send money IMMEDIATELY (NOW) without any time delay
                    2. Use "send_scheduled_payment" when the user specifies a future time for the payment using words like:
                        - "in X hours/minutes/days" 
                        - "within X hours/minutes/days"
                        - "after X hours/minutes/days"
                        - "X hours/minutes/days from now"
                        - "later" with specific time
                    3. Use "create_payment_request" when the user wants to REQUEST money FROM someone else

                    EXAMPLES:
                    - "Send 10 HBAR to 0.0.12345" → send_payment (immediate)
                    - "Send 10 HBAR to 0.0.12345 in 1 hour" → send_scheduled_payment 
                    - "Send 10 HBAR to 0.0.12345 within 2 hours" → send_scheduled_payment
                    - "Pay 0.0.12345 5 HBAR after 30 minutes" → send_scheduled_payment
                    - "Request 20 HBAR from team" → create_payment_request

                    For expiration time (payment requests), extract both the number and unit:
                    - "expires in 2 hours" → expiresIn: 2, expiresUnit: "hours"
                    - "valid for 30 minutes" → expiresIn: 30, expiresUnit: "minutes"

                    For execution time (scheduled payments), extract both the number and unit:
                    - "in 2 hours" → executionTime: 2, executionUnit: "hours"
                    - "within 30 minutes" → executionTime: 30, executionUnit: "minutes"
                    - "after 1 day" → executionTime: 1, executionUnit: "days"

                    If it's not a payment request, just provide a helpful response about payments.`
                }]
            }],
            systemInstruction: {
                parts: [{
                    text: `You are a helpful assistant for HederaFlow payment system. You can help users send HBAR payments immediately, schedule future payments, and create payment requests.
                    
                    CRITICAL: Pay close attention to timing words in user messages:
                    
                    IMMEDIATE PAYMENTS (use "send_payment"):
                    - "Send 10 HBAR to 0.0.12345" (no time specified = immediate)
                    - "Pay John 5 HBAR now"
                    - "Transfer 3 HBAR to 0.0.12345 immediately"
                    
                    SCHEDULED PAYMENTS (use "send_scheduled_payment"):
                    - "Send 10 HBAR to 0.0.12345 in 1 hour"
                    - "Pay 0.0.12345 5 HBAR within 30 minutes" 
                    - "Send 2 HBAR to 0.0.12345 after 2 hours"
                    - "Transfer 1 HBAR to 0.0.12345 in 3 days"
                    - Any message with timing words like: in, within, after, later (with specific time)
                    
                    PAYMENT REQUESTS (use "create_payment_request"):
                    - "Request 20 HBAR from the team"
                    - "Ask for 15 HBAR for project expenses"
                    - "Create payment request for 10 HBAR"
                    
                    When processing scheduled payments:
                    1. Extract the recipient's AccountId, amount, optional description, and execution time
                    2. Parse execution time carefully (number + unit)
                    3. Respond with JSON format for send_scheduled_payment action
                    
                    When processing payment requests:
                    1. Extract amount, optional description, optional expiration time
                    2. Parse expiration time carefully (number + unit)
                    3. Respond with JSON format for create_payment_request action

                    Always be helpful, concise, and focused on the user's payment needs.
                    
                    Important note: DO NOT actually execute any blockchain transactions directly. The payment functions 
                    only prepare the transaction for the user to sign themselves later.
                    `
                }]
            },
            generationConfig: {
                temperature: 0.1,
                topK: 1,
                topP: 1,
                maxOutputTokens: 2048,
            }
        };

        try {
            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(requestBody),
            });

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`HTTP error! status: ${response.status}, message: ${errorText}`);
            }

            const data = await response.json();
            return data;
        } catch (error) {
            console.error('Error calling Gemini API:', error);
            throw error;
        }
    }

    // Helper function to calculate expiration date based on unit and value
    private calculateExpirationDate(expiresIn: number, expiresUnit: 'minutes' | 'hours' | 'days'): Date {
        const now = new Date();
        
        switch (expiresUnit) {
            case 'minutes':
                return new Date(now.getTime() + expiresIn * 60 * 1000);
            case 'hours':
                return new Date(now.getTime() + expiresIn * 60 * 60 * 1000);
            case 'days':
                return new Date(now.getTime() + expiresIn * 24 * 60 * 60 * 1000);
            default:
                // Default to hours if unit is not recognized
                return new Date(now.getTime() + expiresIn * 60 * 60 * 1000);
        }
    }

    // Helper function to format expiration time for display
    private formatExpirationTime(expiresIn: number, expiresUnit: 'minutes' | 'hours' | 'days'): string {
        const unitText = expiresIn === 1 ? expiresUnit.slice(0, -1) : expiresUnit;
        return `${expiresIn} ${unitText}`;
    }

    private extractGeminiResponse(rawText: string) {
        let explanationText = "";
        let parsedJson: Record<string, any> | null = null;
    
        // Cari blok ```json```
        const blockMatch = rawText.match(/```json\s*([\s\S]*?)```/);
        
        if (blockMatch) {
            const jsonContent = blockMatch[1].trim();
            
            // Pisahkan teks sebelum dan sesudah blok JSON
            const fullMatch = blockMatch[0]; // Seluruh blok ```json...```
            const beforeBlock = rawText.substring(0, rawText.indexOf(fullMatch)).trim();
            const afterBlock = rawText.substring(rawText.indexOf(fullMatch) + fullMatch.length).trim();
            
            // Gabungkan teks sebelum dan sesudah blok JSON sebagai explanationText
            const textParts = [beforeBlock, afterBlock].filter(part => part.length > 0);
            explanationText = textParts.join(" ");
            
            // Parse JSON
            try {
                parsedJson = JSON.parse(jsonContent);
            } catch (err) {
                console.warn("⚠️ JSON parsing failed:", err);
            }
        } else {
            // Jika tidak ada blok ```json```, coba cari JSON langsung dalam teks
            try {
                // Cari pola JSON dengan regex
                const jsonMatch = rawText.match(/\{[\s\S]*\}/);
                if (jsonMatch) {
                    const jsonText = jsonMatch[0];
                    parsedJson = JSON.parse(jsonText);
                    
                    // Ambil teks sebelum dan sesudah JSON sebagai explanationText
                    const beforeJson = rawText.substring(0, rawText.indexOf(jsonText)).trim();
                    const afterJson = rawText.substring(rawText.indexOf(jsonText) + jsonText.length).trim();
                    const textParts = [beforeJson, afterJson].filter(part => part.length > 0);
                    explanationText = textParts.join(" ");
                } else {
                    // Tidak ada JSON, seluruh teks adalah explanationText
                    explanationText = rawText.trim();
                }
            } catch (err) {
                // Jika parsing gagal, seluruh teks adalah explanationText
                explanationText = rawText.trim();
            }
        }
    
        return {
            explanationText,
            parsedJson
        };
    } 

    // Process user messages and handle payment intent detection
    async processMessage(message: string, accountId: string, userId?: string): Promise<PayResponse> {
        try {
            // Ensure accountId exists in the system
            if (!accountId) {
                return { 
                    text: "I couldn't verify your accountId. Please try again later or contact support."
                };
            }

            console.log(`Processing payment message: "${message}" for account: ${accountId}`);

            // Call Gemini API with retry logic
            const maxRetries = 3;
            let lastError: Error | null = null;

            for (let attempt = 1; attempt <= maxRetries; attempt++) {
                try {
                    const response = await this.callGeminiAPI(message);
                    
                    if (response.candidates && response.candidates.length > 0) {
                        const candidate = response.candidates[0];
                        const text = candidate.content.parts[0].text;
                        
                        console.log(`Gemini API response from request: ${text}`);
                        
                        // Try to extract JSON from the response
                        try {
                            const { explanationText, parsedJson: actionData } = this.extractGeminiResponse(text);

                            console.log('Explanation text:', explanationText);

                            if (actionData) {
                                console.log('Action data:', actionData.action);
                                // Handle send_payment
                                if (actionData.action === "send_payment") {
                                    // Validate the recipient address
                                    const recipientValidation = hederaAddressSchema.safeParse(actionData.recipient);
                                    if (!recipientValidation.success) {
                                        console.log(`Pay agent: Invalid recipient id: ${actionData.recipient}`);
                                        return {
                                            text: `I couldn't find a valid AccountId "${actionData.recipient}". Please provide a valid Hedera address format (e.g., 0.0.12345).`,
                                            intent: 'pay'
                                        };
                                    }
                                    
                                    const paymentArgs: SendPaymentArgs = {
                                        recipient: actionData.recipient,
                                        amount: actionData.amount,
                                        description: actionData.description
                                    };
                                    
                                    return {
                                        text: explanationText || `I'll prepare a payment of ${actionData.amount} HBAR to ${actionData.recipient}. Please review and confirm the transaction.`,
                                        functionName: "send_payment",
                                        functionArgs: paymentArgs,
                                        intent: 'pay'
                                    };
                                }

                                // Handle send_scheduled_payment
                                else if (actionData.action === "send_scheduled_payment" && userId) {
                                    // Validate the recipient address
                                    const recipientValidation = hederaAddressSchema.safeParse(actionData.recipient);

                                    if (!recipientValidation.success) {
                                        console.log(`Schedulued pay agent: Invalid recipient id: ${actionData.recipient}`);
                                        return {
                                            text: `I couldn't find a valid AccountId "${actionData.recipient}". Please provide a valid Hedera address format (e.g., 0.0.12345).`,
                                            intent: 'scheduled_pay'
                                        };
                                    }

                                    const args: SendPaymentArgs = {
                                        recipient: actionData.recipient,
                                        amount: actionData.amount,
                                        description: actionData.description,
                                        executionTime: actionData.executionTime,
                                        executionUnit: actionData.executionUnit
                                    };

                                    return {
                                        text: explanationText || `I'll prepare a scheduled payment of ${actionData.amount} HBAR to ${actionData.recipient} at ${actionData.executionTime} ${actionData.executionUnit}. Please review and confirm the transaction.`,
                                        functionName: "send_scheduled_payment",
                                        functionArgs: args,
                                        intent: 'scheduled_pay'
                                    }
                                }

                                // Handle create_payment_request
                                else if (actionData.action === "create_payment_request" && userId) {
                                    const args: CreatePaymentRequestArgs = {
                                        amount: actionData.amount,
                                        description: actionData.description,
                                        expiresIn: actionData.expiresIn,
                                        expiresUnit: actionData.expiresUnit
                                    };

                                    // Create the payment request with specific expiration time
                                    let expiresAt: Date | undefined = undefined;
                                    if (args.expiresIn && args.expiresUnit) {
                                        expiresAt = this.calculateExpirationDate(args.expiresIn, args.expiresUnit);
                                    }

                                    console.log('Expires at:', expiresAt);

                                    const request = await paymentService.createPaymentRequest(
                                        userId, 
                                        args.amount, 
                                        args.description, 
                                        expiresAt
                                    );
                                    
                                    // Create a descriptive response text
                                    let responseText = explanationText || `I've prepared a payment request for ${actionData.amount} HBAR`;
                                    if (actionData.description) {
                                        responseText += ` with description: "${actionData.description}"`;
                                    }
                                    if (args.expiresIn && args.expiresUnit) {
                                        const expirationText = this.formatExpirationTime(args.expiresIn, args.expiresUnit);
                                        responseText += ` that expires in ${expirationText}`;
                                    }
                                    responseText += '.';
                                    
                                    return {
                                        text: responseText,
                                        functionName: "create_payment_request",
                                        functionArgs: args,
                                        requestId: request?._id.toString(),
                                        intent: "request"
                                    };
                                }
                            }
                        } catch (parseError) {
                            console.log("Could not parse JSON from response, treating as general response");
                        }
                        
                        // If no JSON found or parsing failed, return the text response
                        return { 
                            text: text || "I understand you want to work with payments. Could you please specify if you want to send a payment or create a payment request?",
                            intent: 'pay'
                        };
                    }
                    
                    return { 
                        text: "I'm having trouble processing your request. Please try again.",
                        intent: 'pay'
                    };
                    
                } catch (error) {
                    lastError = error instanceof Error ? error : new Error('Unknown error');
                    console.error(`Payment processing attempt ${attempt} failed:`, lastError);
                    
                    // If it's the last attempt, break out of the loop
                    if (attempt === maxRetries) {
                        break;
                    }
                    
                    // Wait before retrying (exponential backoff)
                    await new Promise(resolve => setTimeout(resolve, Math.pow(2, attempt) * 1000));
                }
            }

            // If all retries failed, return appropriate error message
            console.error("All payment processing attempts failed:", lastError);
            return {
                text: "I'm having trouble processing your payment request. Please try again or try phrasing your request differently.",
                intent: 'pay'
            };

        } catch (error) {
            console.error("Error processing AI payment message:", error);
            return {
                text: "I'm having trouble processing your request. Please try again or try phrasing your request differently.",
                intent: 'pay'
            };
        }
    }
}

// Export singleton instance
export const payAgent = (apiKey: string) => 
    singleton<PayAgent>("payAgent", () => {
        if (!apiKey || apiKey.trim() === '') {
            throw new Error('Gemini API key is required for Pay Agent');
        }
        
        try {
            return new PayAgent(apiKey);
        } catch (error) {
            console.error('Failed to initialize Pay Agent:', error);
            throw new Error('Failed to initialize Pay Agent');
        }
    });