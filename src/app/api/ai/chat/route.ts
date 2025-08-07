/* eslint-disable @typescript-eslint/no-unused-vars */
import { NextRequest, NextResponse } from 'next/server';
import Chat from "@/app/(models)/chat";
import { connectDB } from '@/lib/mongodb';
import { IMessage } from '@/app/(models)/chat';
import { Types } from 'mongoose';

// Helper function to convert string to ObjectId
function validateAndConvertObjectId(id: string): Types.ObjectId {
    if (!Types.ObjectId.isValid(id)) {
        throw new Error('Invalid ObjectId format');
    }
    return new Types.ObjectId(id);
}

// Retry function for handling version conflicts
async function saveWithRetry(userID: string, sessionId: string, messages: IMessage[], maxRetries = 3) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            await connectDB();

            // Convert string userID to ObjectId
            const userObjectId = validateAndConvertObjectId(userID);
            
            // Always fetch the latest version of the document
            let chatDoc = await Chat.findOne({ userID: userObjectId });
            
            if (!chatDoc) {
                // Create new chat document
                chatDoc = new Chat({
                    userID: userObjectId,
                    chatSessions: [{
                        sessionId,
                        messages,
                        createdAt: new Date(),
                        updatedAt: new Date()
                    }]
                });
            } else {
                // Find existing session or create new one
                const existingSessionIndex = chatDoc.chatSessions.findIndex(
                    (session: any) => session.sessionId === sessionId
                );
                
                if (existingSessionIndex >= 0) {
                    // Update existing session with new messages
                    chatDoc.chatSessions[existingSessionIndex].messages.push(...messages);
                    chatDoc.chatSessions[existingSessionIndex].updatedAt = new Date();
                } else {
                    // Add new session
                    chatDoc.chatSessions.push({
                        sessionId,
                        messages,
                        createdAt: new Date(),
                        updatedAt: new Date()
                    });
                }
            }
            
            // Try to save
            await chatDoc.save();
            return true; // Success
        } catch (error: any) {
            console.log(`Attempt ${attempt} failed:`, error.message);
            
            // If it's a version error and we have retries left, continue
            if (error.name === 'VersionError' && attempt < maxRetries) {
                console.log(`Retrying... (${attempt}/${maxRetries})`);
                // Add small delay to reduce race condition probability
                await new Promise(resolve => setTimeout(resolve, 50 * attempt));
                continue;
            }
            
            // If it's not a version error or we're out of retries, throw the error
            throw error;
        }
    }
    
    throw new Error(`Failed to save after ${maxRetries} attempts`);
};

// Delete chat session
async function deleteChatWithRetry(userID: string, sessionId: string, maxRetries = 3) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            await connectDB();

            // Convert string userID to ObjectId
            const userObjectId = validateAndConvertObjectId(userID);
            
            const result = await Chat.updateOne(
                { userID: userObjectId },
                { 
                    $pull: { 
                        chatSessions: { sessionId: sessionId } 
                    } 
                }
            );
            
            if (result) {
                console.log(`Chat session ${sessionId} deleted successfully`);
                return true;
            } else {
                console.log(`No user found with userID: ${userID}`);
                return false;
            }
        } catch (error: any) {
            console.log(`Attempt ${attempt} failed:`, error.message);
            
            if (error.name === 'VersionError' && attempt < maxRetries) {
                console.log(`Retrying... (${attempt}/${maxRetries})`);
                await new Promise(resolve => setTimeout(resolve, 50 * attempt));
                continue;
            }
            
            throw error;
        }
    }
    throw new Error(`Failed to delete chat session after ${maxRetries} attempts`);
};

// Update chat session
async function updateChatWithRetry(userID: string, sessionId: string, newSessionId: string, maxRetries = 3) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            await connectDB();

            // Convert string userID to ObjectId
            const userObjectId = validateAndConvertObjectId(userID);
            
            const result = await Chat.updateOne(
                { 
                    userID: userObjectId,
                    "chatSessions.sessionId": sessionId
                },
                { 
                    $set: { "chatSessions.$.sessionId": newSessionId }
                }
            );
            
            if (result) {
                console.log(`Chat session ${sessionId} updated successfully`);
                return true;
            } else {
                console.log(`No user found with userID: ${userID}`);
                return false;
            }
        } catch (error: any) {
            console.log(`Attempt ${attempt} failed:`, error.message);
            
            if (error.name === 'VersionError' && attempt < maxRetries) {
                console.log(`Retrying... (${attempt}/${maxRetries})`);
                await new Promise(resolve => setTimeout(resolve, 50 * attempt));
                continue;
            }
            
            throw error;
        }
    }
    throw new Error(`Failed to update chat session after ${maxRetries} attempts`);
};

// Create new chat session
export async function POST(request: NextRequest) {
    try {
        const { userID, sessionId, messages } = await request.json();
        
        if (!userID || !sessionId || !messages) {
            return NextResponse.json(
                { error: "Missing required fields" },
                { status: 400 }
            );
        }
        
        // Get account id from authorization header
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
        
        // Use retry logic to handle version conflicts
        await saveWithRetry(userID, sessionId, messages);
        
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Error saving chat:", error);
        return NextResponse.json(
            { error: "Failed to save chat" },
            { status: 500 }
        );
    }
};

// Check if chat session exist
export async function GET(request: NextRequest) {
    try {
        await connectDB();
        const userID = request.nextUrl.searchParams.get('userID');
        const sessionID = request.nextUrl.searchParams.get('sessionID');
        
        if (!userID && !sessionID) {
            return NextResponse.json({ error: 'userID or sessionID is required' }, { status: 400 });
        }

        // Get account id from authorization header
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
        
        let chat;
        if (userID && sessionID) {
            chat = await Chat.findOne(
                { userID: userID },
                { 
                    chatSessions: { $elemMatch: { sessionId: sessionID } }
                }
            );

            if (!chat) {
                return NextResponse.json({ error: 'Chat session not found' }, { status: 404 });
            }

            const response = NextResponse.json({ chat }, { status: 200 });
            return response;
        } else if (userID && !sessionID) {
            chat = await Chat.findOne({ userID });

            if (!chat) {
                return NextResponse.json({ error: 'Chat session not found' }, { status: 404 });
            }

            const response = NextResponse.json({ chat }, { status: 200 });
            return response;
        }
    } catch (error) {
        console.error('Error checking chat session:', error);
        return NextResponse.json({ error: 'Error checking chat session' }, { status: 500 });
    }
};

export async function DELETE(request: NextRequest) {
    try {
        const { userID, sessionId } = await request.json();
        
        if (!userID || !sessionId) {
            return NextResponse.json(
                { error: "Missing required fields" },
                { status: 400 }
            );
        }
        
        // Get account id from authorization header
        const authHeader = request.headers.get('Authorization');
        if (!authHeader || !authHeader.startsWith('Wallet ')) {
            console.error("Missing or invalid Authorization header:", authHeader);
            return NextResponse.json({ error: 'Authorization required' }, {
                status: 401,
                headers: {
                    'Access-Control-Allow-Origin': '*',
                    'Access-Control-Allow-Methods': 'DELETE, OPTIONS',
                    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
                }
            });
        }
        
        // Use retry logic to handle version conflicts
        await deleteChatWithRetry(userID, sessionId);
        
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Error deleting chat:", error);
        return NextResponse.json(
            { error: "Failed to delete chat" },
            { status: 500 }
        );
    }
};

export async function PATCH(request: NextRequest) {
    try {
        const { userID, sessionId, newSessionId } = await request.json();
        
        if (!userID || !sessionId || !newSessionId) {
            return NextResponse.json(
                { error: "Missing required fields" },
                { status: 400 }
            );
        }
        
        // Get id from authorization header
        const authHeader = request.headers.get('Authorization');
        if (!authHeader || !authHeader.startsWith('Wallet ')) {
            console.error("Missing or invalid Authorization header:", authHeader);
            return NextResponse.json({ error: 'Authorization required' }, {
                status: 401,
                headers: {
                    'Access-Control-Allow-Origin': '*',
                    'Access-Control-Allow-Methods': 'PUT, OPTIONS',
                    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
                }
            });
        }
        
        // Use retry logic to handle version conflicts
        await updateChatWithRetry(userID, sessionId, newSessionId);
        
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Error updating chat session:", error);
        return NextResponse.json(
            { error: "Failed to update chat session" },
            { status: 500 }
        );
    }
};