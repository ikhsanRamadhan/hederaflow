/* eslint-disable @typescript-eslint/no-unused-vars */
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
    try {
        const response = NextResponse.json({ message: 'Logged out successfully' }, { status: 200 });
        
        // Delete the accountID cookie
        response.cookies.delete('accountID');
        console.log('AccountID cookie deleted');
        
        return response;
    } catch (error) {
        console.error('Error during logout:', error);
        return NextResponse.json({ error: 'Error during logout' }, { status: 500 });
    }
};