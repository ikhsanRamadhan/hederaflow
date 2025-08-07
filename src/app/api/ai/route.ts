import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { aiAssistantService } from '@/lib/ai/ai-assistant-service';

// Schema for AI assistant requests
const assistantRequestSchema = z.object({
    message: z.string().min(1).max(10000),
    userId: z.string().min(1),
});

const geminiAPIKey = process.env.NEXT_PUBLIC_GEMINI_API_KEY;

// POST handler for AI assistant interactions
export async function POST(request: NextRequest) {
    console.log("AI assistant API route called");
    console.log("Request headers:", Object.fromEntries(request.headers.entries()));
    
    try {
        // Verify assistant service configuration
        if (!geminiAPIKey) {
        console.error('AI assistant service is not configured');
        return NextResponse.json({ error: 'AI assistant service is not configured' }, { 
            status: 500,
            headers: {
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Allow-Methods': 'POST, OPTIONS',
                'Access-Control-Allow-Headers': 'Content-Type, Authorization'
            }
        });
        }
        
        // Parse and validate request body
        const body = await request.json();
        console.log("Request body:", body);
        
        const validationResult = assistantRequestSchema.safeParse(body);
        
        if (!validationResult.success) {
        console.error("Validation error:", validationResult.error.issues);
        return NextResponse.json({ 
            error: 'Invalid request', 
            details: validationResult.error.issues 
        }, { 
            status: 400,
            headers: {
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Allow-Methods': 'POST, OPTIONS',
                'Access-Control-Allow-Headers': 'Content-Type, Authorization'
            }
        });
        }
        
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
        
        const accountID = authHeader.replace('Wallet ', '');
        
        // Process the message with the AI assistant service
        try {
            // Verify Gemini API key exists and isn't empty
            if (!geminiAPIKey) {
                console.error('AI assistant service is not properly configured');
                return NextResponse.json({ error: 'AI assistant service is not properly configured' }, { 
                    status: 500,
                    headers: {
                        'Access-Control-Allow-Origin': '*',
                        'Access-Control-Allow-Methods': 'POST, OPTIONS',
                        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
                    }
                });
            }

            const { message, userId } = validationResult.data;
            
            const assistantService = aiAssistantService(geminiAPIKey);
            console.log("API/AI: Processing message: ", message);
            
            const response = await assistantService.processMessage(
                message, 
                accountID,
                userId
            );
            
            console.log("API/AI: AI assistant service response: ", response);
            return NextResponse.json(response, {
                headers: {
                    'Access-Control-Allow-Origin': '*',
                    'Access-Control-Allow-Methods': 'POST, OPTIONS',
                    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
                }
            });
        } catch (error) {
            console.error('Error initializing or using AI assistant service:', error);
            return NextResponse.json(
                { error: 'Failed to process AI assistant request. Please try again later.' }, 
                { 
                    status: 500,
                    headers: {
                        'Access-Control-Allow-Origin': '*',
                        'Access-Control-Allow-Methods': 'POST, OPTIONS',
                        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
                    }
                }
            );
        }
    } catch (error) {
        console.error('Error in AI assistant API:', error);
        return NextResponse.json(
            { error: 'Failed to process AI assistant request' }, 
            { 
                status: 500,
                headers: {
                    'Access-Control-Allow-Origin': '*',
                    'Access-Control-Allow-Methods': 'POST, OPTIONS',
                    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
                }
            }
        );
    }
}

// OPTIONS handler for CORS preflight requests
export async function OPTIONS() {
    return new NextResponse(null, {
        status: 200,
        headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        },
    });
}