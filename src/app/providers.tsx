/* eslint-disable @typescript-eslint/no-unused-vars */
'use client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { type ReactNode } from 'react';
import { HashinalsProvider } from '@/components/layout/HashinalsProvider';

// Set up queryClient
const queryClient = new QueryClient();

// Set up metadata
const metadata = {
    name: 'HederaFlow',
    description: 'Seamless Smart Contracts & HBAR Payments, All in One Flow',
    url: 'https://hederaflow-i33h.vercel.app/', // origin must match your domain & subdomain
    icons: ['https://avatars.githubusercontent.com/u/179229932']
};

export function Providers ({ children }: { children: ReactNode; }) {

    return (
        <QueryClientProvider client={queryClient}>
            <HashinalsProvider>
            {children}
            </HashinalsProvider>
        </QueryClientProvider>
    );
};
