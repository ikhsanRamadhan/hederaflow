import { NextRequest, NextResponse } from 'next/server';

import User from "@/app/(models)/user";
import { userSchema } from '@/app/(schemas)/userSchema';
import { connectDB } from '@/lib/mongodb';

// Create new user
export async function POST(request: NextRequest) {
    try {
        await connectDB();
        const body = await request.json();

        console.log('User Body:  ', body);
        
        // Validate request body
        const parsedBody = userSchema.safeParse(body);
        if (!parsedBody.success) {
            return NextResponse.json({ error: parsedBody.error.issues }, { status: 400 });
        }
        
        // Create new user
        const user = await User.create(parsedBody.data);
        return NextResponse.json({ user }, { status: 200 });
        
    } catch (error) {
        console.error('Error creating user:', error);
        return NextResponse.json({ error: 'Error creating user' }, { status: 500 });
    }
};

// Check if user exist
export async function GET(request: NextRequest) {
    try {
        await connectDB();
        const accountID = request.nextUrl.searchParams.get('accountID');

        if (!accountID) {
            return NextResponse.json({ error: 'AccountID is required' }, { status: 400 });
        }

        let user;
        if (accountID) {
            // Validate walletAddress
            const parsedBody = userSchema.safeParse({ wallet: accountID });
            if (!parsedBody.success) {
                return NextResponse.json({ error: parsedBody.error.issues }, { status: 400 });
            }
            
            // Check if user exist
            user = await User.findOne({ wallet: parsedBody.data.wallet });
            if (!user) {
                return NextResponse.json({ error: 'User not found' }, { status: 404 });
            }
            
            // Set cookie and return response
            const response = NextResponse.json({ user }, { status: 200 });
            response.cookies.set('accountID', accountID, {
                httpOnly: false, // Allow client-side access
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'strict',
                maxAge: 60 * 60 * 24 * 7 // 7 days
            });
            
            return response;
        }
    } catch (error) {
        console.error('Error checking user:', error);
        return NextResponse.json({ error: 'Error checking user' }, { status: 500 });
    }
};