/* eslint-disable @typescript-eslint/no-unused-vars */
// Server-Side Compatible Version
import { singleton } from "@/lib/singleton";
import { paymentService } from "@/lib/services/payment-service";

// Define types for function arguments
interface ListPaymentRequestsArgs {
    limit?: number;
}

interface CancelPaymentRequestArgs {
    requestId: string;
}

interface CreatePaymentRequestArgs {
    amount: string;
    description?: string;
    expiresIn?: number;
}

// Define type for the request response
interface RequestResponse {
    text: string;
    functionName?: string;
    functionArgs?: ListPaymentRequestsArgs | CancelPaymentRequestArgs | CreatePaymentRequestArgs;
    requests?: PaymentRequest[];
    requestId?: string;
    intent?: string;
}

// Define payment request type
interface PaymentRequest {
    id: string;
    amount: string;
    description?: string;
    status: string;
    createdAt: Date;
    expiresAt?: Date | null;
    updatedAt?: Date;
    notes?: string | null;
    userId?: string;
    paymentId?: string | null;
    [key: string]: unknown;
}

// RequestAgent class using direct HTTP requests to Gemini API
export class RequestAgent {
    private apiKey: string;
    private baseURL: string = "https://generativelanguage.googleapis.com/v1beta";

    constructor(apiKey: string) {
        if (!apiKey || apiKey.trim() === '') {
            throw new Error('Gemini API key is required for Request Agent');
        }
        this.apiKey = apiKey.trim();
    }

    private async callGeminiAPI(message: string): Promise<any> {
        const url = `${this.baseURL}/models/gemini-2.0-flash:generateContent?key=${this.apiKey}`;
        
        const requestBody = {
            contents: [{
                parts: [{
                    text: `${message}

                        Please analyze this message and determine what action to take with payment requests. Respond with JSON in this format:
                        {
                            "action": "list_payment_requests" | "cancel_payment_request" | "create_payment_request",
                            "requestId": "request_id_here (for cancel only)",
                            "amount": "amount_here (for create only)",
                            "description": "optional description (for create only)",
                            "expiresIn": number (for create only),
                            "limit": number (for list only)
                        }

                        If it's not a payment request action, just provide a helpful response about payment requests.`
                }]
            }],
            systemInstruction: {
                parts: [{
                    text: `You are a helpful assistant for managing PYUSD payment requests. You can help users view, create, and cancel payment requests.
                    
                        When a user asks about their payment requests:
                        1. Respond with JSON format for list_payment_requests action
                        2. Summarize the results in a friendly, organized way
                        
                        When a user asks to create a payment request:
                        1. Extract the amount, optional description, and optional expiration
                        2. Respond with JSON format for create_payment_request action
                        3. Provide friendly confirmation to the user
                        
                        When a user asks to cancel a payment request:
                        1. Extract the request ID or ask for it if not provided
                        2. Respond with JSON format for cancel_payment_request action
                        3. Provide friendly confirmation to the user
                        
                        Always be helpful and focused on the user's payment request needs.
                        
                        Examples of payment request actions:
                        - "Show my payment requests"
                        - "List my recent requests"
                        - "Create a request for 10 PYUSD"
                        - "Request 5.5 PYUSD for dinner"
                        - "Cancel request abc123"
                        - "Remove payment request xyz789"`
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

    // Process user messages and handle payment request operations
    async processMessage(
        message: string,
        accountId: string,
        userId: string
    ): Promise<RequestResponse> {
        try {
            console.log(`Processing payment request message: "${message}" for: ${accountId}`);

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
                            const jsonMatch = text.match(/\{[\s\S]*\}/);
                            if (jsonMatch) {
                                const actionData = JSON.parse(jsonMatch[0]);
                                
                                // Handle list payment requests
                                if (actionData.action === "list_payment_requests") {
                                    const args: ListPaymentRequestsArgs = {
                                        limit: actionData.limit || 10
                                    };
                                    
                                    // Get the user's payment requests
                                    const requests = await paymentService.getAllPaymentRequests(userId);
                                    if (!requests) {
                                        return {
                                            text: 'You have no payment requests.',
                                            functionName: "list_payment_requests",
                                            functionArgs: args,
                                            intent: 'list'
                                        };
                                    }
                                    const limitedRequests = requests.slice(0, args.limit);
                                    
                                    return {
                                        text: `Here are your ${limitedRequests.length} most recent payment requests.`,
                                        functionName: "list_payment_requests",
                                        functionArgs: args,
                                        requests: limitedRequests.map((request) => ({
                                            id: request._id.toString(),
                                            amount: request.amount,
                                            description: request.notes,
                                            status: request.status,
                                            createdAt: request.createdAt,
                                            expiresAt: request.expiresAt,
                                            updatedAt: request.updatedAt,
                                            notes: request.notes,
                                            userId: request.userId.toString(),
                                            paymentId: request.paymentId?.toString(),
                                        })),
                                        intent: 'list'
                                    };
                                }
                                    
                                // Handle cancel payment request
                                else if (actionData.action === "cancel_payment_request") {
                                    const args: CancelPaymentRequestArgs = {
                                        requestId: actionData.requestId
                                    };
                                    
                                    // Try to cancel the payment request
                                    try {
                                        await paymentService.cancelPaymentRequest(args.requestId, userId);
                                        
                                        return {
                                            text: `I've canceled your payment request.`,
                                            functionName: "cancel_payment_request",
                                            functionArgs: args,
                                            intent: 'cancel'
                                        };
                                    } catch (error) {
                                        // Handle errors during cancellation
                                        const errorMessage = error instanceof Error ? error.message : "Unknown error";
                                        
                                        return {
                                            text: `I couldn't cancel that payment request: ${errorMessage}. Please try again later.`,
                                            functionName: "cancel_payment_request",
                                            functionArgs: args,
                                            intent: 'cancel'
                                        };
                                    }
                                }

                                // Handle create payment request
                                else if (actionData.action === "create_payment_request") {
                                    const args: CreatePaymentRequestArgs = {
                                        amount: actionData.amount,
                                        description: actionData.description,
                                        expiresIn: actionData.expiresIn
                                    };
                                    
                                    // Create the payment request
                                    let expiresAt: Date | undefined = undefined;
                                    if (args.expiresIn) {
                                        expiresAt = new Date();
                                        expiresAt.setDate(expiresAt.getDate() + args.expiresIn);
                                    }
                                    
                                    try {
                                        const request = await paymentService.createPaymentRequest(
                                            userId,
                                            args.amount,
                                            args.description,
                                            expiresAt
                                        );

                                        if (!request) {
                                            return {
                                                text: `I couldn't create that payment request. Please try again later.`,
                                                functionName: "create_payment_request",
                                                functionArgs: args,
                                                intent: 'create'
                                            };
                                        }

                                        return {
                                            text: `I've created a payment request for ${args.amount} PYUSD${args.description ? ` with description: "${args.description}"` : ""}.`,
                                            functionName: "create_payment_request",
                                            functionArgs: args,
                                            requestId: request.id,
                                            intent: 'create'
                                        };
                                    } catch (error) {
                                        // Handle errors during request creation
                                        const errorMessage = error instanceof Error ? error.message : "Unknown error";
                                        
                                        return {
                                            text: `I couldn't create that payment request: ${errorMessage}. Please try again later.`,
                                            functionName: "create_payment_request",
                                            functionArgs: args,
                                            intent: 'create'
                                        };
                                    }
                                }
                            }
                        } catch (parseError) {
                            console.log("Could not parse JSON from response, treating as general response");
                        }
                        
                        // If no JSON found or parsing failed, return the text response
                        return { 
                            text: text || "I understand you want to work with payment requests. Could you please specify if you want to list, create, or cancel a payment request?",
                            intent: 'general'
                        };
                    }
                    
                    return { 
                        text: "I'm having trouble processing your request. Please try again.",
                        intent: 'general'
                    };
                
                } catch (error) {
                    lastError = error instanceof Error ? error : new Error('Unknown error');
                    console.error(`Payment request processing attempt ${attempt} failed:`, lastError);
                    
                    // If it's the last attempt, break out of the loop
                    if (attempt === maxRetries) {
                        break;
                    }
                    
                    // Wait before retrying (exponential backoff)
                    await new Promise(resolve => setTimeout(resolve, Math.pow(2, attempt) * 1000));
                }
            }

            // If all retries failed, return appropriate error message
            console.error("All payment request processing attempts failed:", lastError);
            return {
                text: "I'm having trouble processing your payment request. Please try again or try phrasing your request differently.",
                intent: 'general'
            };

        } catch (error) {
            console.error("Error processing AI payment request message:", error);
            return {
                text: "I'm having trouble processing your request. Please try again or try phrasing your request differently.",
                intent: 'general'
            };
        }
    }
}

// Export singleton instance
export const requestAgent = (apiKey: string) => 
    singleton<RequestAgent>("requestAgent", () => {
        if (!apiKey || apiKey.trim() === '') {
            throw new Error('Gemini API key is required for Request Agent');
        }
        
        try {
            return new RequestAgent(apiKey);
        } catch (error) {
            console.error('Failed to initialize Request Agent:', error);
            throw new Error('Failed to initialize Request Agent');
        }
    });