/* eslint-disable @typescript-eslint/no-unused-vars */
'use client';
import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';
import { RefreshCw, ArrowLeft, CheckCircle, Clock, XCircle, Copy, Share2 } from 'lucide-react';
import { format } from 'date-fns';
import { Separator } from '@/components/ui/separator';
import { QRCodeSVG } from 'qrcode.react';
import Image from 'next/image';
import { useWalletStore } from '@/store/wallet-store';
import { useUserStore } from '@/store/user-store';
import { Client, Hbar, Status, TransactionId, TransactionReceiptQuery, TransferTransaction } from '@hashgraph/sdk';
import { useSidebarStore } from '@/store/sidebar-store';
import { useHashinals } from '@/components/layout/HashinalsProvider';

interface FulfilledBy {
    id: string;
    transactionHash: string | null;
    status: string;
    sender: {
        id: string;
        wallet: string | null;
    };
    recipient: {
        accountId: string;
        displayName: string | null;
    };
}

interface RequestData {
    id: string;
    amount: string;
    notes: string | null;
    status: 'OPEN' | 'IN_PROGRESS' | 'FULFILLED' | 'CANCELED' | 'EXPIRED';
    createdAt: string;
    expiresAt: string | null;
    user: {
        id: string;
        wallet: string;
    };
    fulfilledBy: FulfilledBy | null;
    paymentId?: {
        id: string;
        transactionId: string;
    }
}

export default function RequestPage() {
    const { sdk, connect } = useHashinals();
    const { id } = useParams<{ id: string }>();
    const { accountId, accountIdObj, isConnected, client, setAll } = useWalletStore();
    const { id: userId, setId } = useUserStore();
    const { setDefaultValue } = useSidebarStore();
    const router = useRouter();
    
    const [loading, setLoading] = useState(true);
    const [fulfilling, setFulfilling] = useState(false);
    const [cancelling, setCancelling] = useState(false);
    const [requestData, setRequestData] = useState<RequestData | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [isCopied, setIsCopied] = useState(false);
    const [shareUrl, setShareUrl] = useState('');

    useEffect(() => {
        if (typeof window !== 'undefined') {
            setShareUrl(`${window.location.origin}/request/${id}`);
        }
    }, [id]);
    
    // Fetch request data
    useEffect(() => {
        if (id) {
            fetchRequest(id);
        }
    }, [id]);

    const fetchRequest = async (id: string) => {
        try {
            setLoading(true);
            setError(null);
            
            const response = await fetch(`/api/ai/requests/${id}`);
            const data = await response.json();
            
            if (response.ok) {
                console.log('Fetched request data:', data);
            
                setRequestData({
                    id: data.request._id,
                    amount: data.request.amount,
                    notes: data.request.notes,
                    status: data.request.status,
                    createdAt: data.request.createdAt,
                    expiresAt: data.request.expiresAt,
                    user: {
                        id: data.request.userId._id || '',
                        wallet: data.request.userId.wallet || '',
                    },
                    fulfilledBy: data.request.fulfilledBy,
                    paymentId: {
                        id: data.request.paymentId?._id || '',
                        transactionId: data.request.paymentId?.transactionId || '',
                    }
                });
            } else {
                setError(data.error || 'Failed to load request');
                toast.error(data.error || 'Failed to load request');
            }
        } catch (err) {
            console.error('Error fetching request:', err);
            setError('An error occurred while fetching the request');
            toast.error('An error occurred while fetching the request');
        } finally {
            setLoading(false);
        }
    };

    const checkUserProfileAndProceed = async () => {
        if (!isConnected || !accountId) {
            // If not connected, open pairing modal
            await connect();
            return;
        }
        
        try {
            const response = await fetch(`/api/users?accountID=${accountId}`);
            
            if (response.ok) {
                const data = await response.json();
                
                if (data.user) {
                    // User profile exists
                    setId(data.user._id);
                    setDefaultValue('assistant');
                    return;
                }
            }
        
            // If not found, create a new user
            const createRes = await fetch('/api/users', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ wallet: accountId })
            });
        
            if (!createRes.ok) {
                toast.error("Failed to register wallet. Please try again.");
                return;
            }
        
            const created = await createRes.json();
            setId(created.user._id);
            setDefaultValue('assistant');
        } catch (error) {
            console.error("Error checking or registering user profile:", error);
            toast.error("Failed to process user profile. Please try again.");
        }
    };

    
    // Fulfill payment request
    const fulfillRequest = async () => {
        try {
            // First check if we're connected to a wallet
            if (!isConnected || !accountId) {
                await connect();
                return;
            } else if (isConnected && !userId) {
                checkUserProfileAndProceed();
                return;
            }

            if (!requestData || !accountId) return;
            
            setFulfilling(true);

            // Only after ensuring wallet is connected, check if request is still available
            const checkResponse = await fetch(`/api/ai/requests/${id}`);
            const checkData = await checkResponse.json();

            console.log('Check response:', checkData);
            
            if (!checkResponse.ok || checkData.request.status !== 'OPEN') {
                toast.error('This payment request is no longer available or has already been paid');
                fetchRequest(id);
                return;
            }
            
            // Now create the payment transaction
            try {
                const senderAccountId = accountIdObj;
                const recipientAccount = checkData.request.userId.wallet;

                if (!senderAccountId || !recipientAccount) {
                    toast.error('Failed to get sender or recipient account IDs');
                    return;
                }

                if (!sdk) {
                    toast.error('Failed to get Hashgraph SDK');
                    return;
                }

                // Convert amount to Hbar
                const hbarAmount = Hbar.fromString(checkData.request.amount);

                const signer = sdk.dAppConnector.getSigner(accountIdObj);
                const client = Client.forTestnet();

                if (!signer) {
                    toast.error("Unable to get signer. Please reconnect your wallet.");
                    return;
                }

                // Create the transfer transaction with retry mechanism
                let frozenTransaction;
                let retryCount = 0;
                const maxRetries = 3;

                while (retryCount < maxRetries) {
                    try {
                        // Add small delay between retries
                        if (retryCount > 0) {
                            await new Promise(resolve => setTimeout(resolve, 1000 * retryCount));
                        }
                        
                        frozenTransaction = await new TransferTransaction()
                            .addHbarTransfer(accountIdObj, hbarAmount.negated())
                            .addHbarTransfer(recipientAccount, hbarAmount)
                            .setMaxTransactionFee(new Hbar(1))
                            .freezeWithSigner(signer);
                        
                        break; // Success, exit retry loop
                    } catch (freezeError) {
                        console.error(`❌ Freeze attempt ${retryCount + 1} failed:`, freezeError);
                        retryCount++;
                        
                        if (retryCount >= maxRetries) {
                            console.error(`Failed to freeze transaction after ${maxRetries} attempts: ${freezeError}`);
                            toast.error(`Failed to create transaction after ${maxRetries} attempts: ${freezeError}`);
                        }
                    }
                }

                // Execute the transaction using your HashConnect implementation
                const resultTx = await frozenTransaction?.executeWithSigner(
                    signer
                );

                const txIdStr = resultTx?.transactionId.toString();

                const receipt = await new TransactionReceiptQuery()
                    .setTransactionId(frozenTransaction?.transactionId as TransactionId)
                    .execute(client);

                // ---> Log before the check
                console.log(`➡️ Reached point to check for id. txId: ${!!txIdStr}`);
                
                if (receipt.status.toString() === Status.Success.toString()) {
                    // Transaction was signed and submitted - record it in our system
                    const updateResponse = await fetch('/api/ai/payments', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Wallet ${accountId}`,
                        },
                        body: JSON.stringify({
                            amount: requestData.amount,
                            userId: userId,
                            recipientAccountId: requestData.user.wallet,
                            requestId: requestData.id,
                            notes: `Fulfilling payment request from ${requestData.user.wallet}`,
                            transactionId: txIdStr,
                        }),
                    });
                    
                    const updateData = await updateResponse.json();

                    console.log('Update response:', updateData);
                    
                    if (updateResponse.ok) {
                        toast('Payment Submitted', {
                            description: 'Your transaction is being processed'
                        });
                        
                        // Now poll for status
                        let attempts = 0;
                        const maxAttempts = 30;
                        const checkPaymentStatus = async () => {
                            if (attempts >= maxAttempts) {
                                toast('Payment Pending', {
                                    description: 'Your payment is still being processed. You can check status on the dashboard.'
                                })
                                
                                // Still pending, check again after delay
                                fetchRequest(id);
                                return;
                            }
                            
                            try {
                                // First check directly by payment ID
                                const statusResponse = await fetch(`/api/ai/payments/${updateData.payment._id.toString()}`);
                                const statusData = await statusResponse.json();

                                console.log(`Attempt ${attempts} with status response:`, statusData);
                                
                                if (statusResponse.ok) {
                                    if (statusData.payment.status === 'COMPLETED') {
                                        toast.success('Your payment has been completed successfully');
                                        await fetchRequest(id);
                                        return;
                                    } else if (statusData.payment.status === 'FAILED') {
                                        toast.error(statusData.payment.syncError || 'Transaction was not confirmed');
                                        fetchRequest(id);
                                        return;
                                    } else {
                                        // Still pending, check again after delay
                                        attempts++;
                                        setTimeout(checkPaymentStatus, 2000);
                                    }
                                } else {
                                    toast.error('Unable to verify payment status');
                                }
                            } catch (error) {
                                console.error('Error checking payment status:', error);
                                toast.error('An error occurred while checking payment status');
                            }
                        };
                        
                        // Start polling after a short delay
                        setTimeout(checkPaymentStatus, 3000);
                    } else {
                        toast.error(updateData.error || 'Failed to record payment');
                    }
                } else {
                    toast.error('You cancelled the transaction in your wallet');
                }
            } catch (walletError) {
                console.error('Wallet interaction error:', walletError);
                toast.error('Unable to interact with your wallet. Please make sure it is unlocked and try again.');
            }
        } catch (error) {
            console.error('Error fulfilling request:', error);
            toast.error('An unexpected error occurred while processing your payment');
        } finally {
            setFulfilling(false);
        }
    };

    // Cancel payment request
    const handleCancelRequest = async () => {
        try {
            // First check if we're connected to a wallet
            if (!isConnected || !accountId) {
                await connect();
                return;
            } else if (isConnected && !userId) {
                checkUserProfileAndProceed();
                return;
            }

            if (!requestData || !accountId) return;

            setCancelling(true);

            // Only cancel if the request is open
            const checkResponse = await fetch(`/api/ai/requests/${id}`);
            const checkData = await checkResponse.json();

            console.log('Check response:', checkData);
            
            if (!checkResponse.ok || checkData.request.status !== 'OPEN') {
                toast.error('This payment request is no longer available or has already been paid or canceled');
                fetchRequest(id);
                return;
            }

            // Now cancel the request
            const cancelResponse = await fetch(`/api/ai/requests/${id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Wallet ${accountId}` },
                body: JSON.stringify({ action: 'cancel', userId: userId }),
            });
            
            const cancelData = await cancelResponse.json();

            console.log('Cancel response:', cancelData);
            
            if (cancelResponse.ok) {
                toast.success('Your payment request has been canceled');
                setCancelling(false);
                fetchRequest(id);
            } else {
                setCancelling(false);
                toast.error(cancelData.error || 'Failed to cancel payment request');
            }
        } catch (error) {
            setCancelling(false);
            console.error('Error cancelling request:', error);
            toast.error('An unexpected error occurred while cancelling your payment request');
        }
    };
    
    // Get status text and color
    const getStatusInfo = (status: string) => {
        const statusMap: Record<string, { text: string; color: string; icon: React.ReactNode }> = {
            'OPEN': { 
                text: 'Open', 
                color: 'text-blue-600', 
                icon: <Clock className="h-5 w-5 text-blue-600" /> 
            },
            'IN_PROGRESS': { 
                text: 'Payment in Progress', 
                color: 'text-amber-600',
                icon: <RefreshCw className="h-5 w-5 text-amber-600" />
            },
            'FULFILLED': { 
                text: 'Fulfilled', 
                color: 'text-green-600',
                icon: <CheckCircle className="h-5 w-5 text-green-600" />
            },
            'CANCELED': { 
                text: 'Canceled', 
                color: 'text-red-600',
                icon: <XCircle className="h-5 w-5 text-red-600" />
            },
            'EXPIRED': { 
                text: 'Expired', 
                color: 'text-gray-600',
                icon: <XCircle className="h-5 w-5 text-gray-600" />
            },
        };
        
        return statusMap[status] || { text: status, color: 'text-gray-600', icon: null };
    };
    
    // Format date
    const formatDate = (dateString: string) => {
        try {
            return format(new Date(dateString), 'PPP p');
        } catch {
            return 'Invalid date';
        }
    };
    
    // Function to copy share link to clipboard
    const copyShareLink = () => {
        navigator.clipboard.writeText(shareUrl)
            .then(() => {
                setIsCopied(true);
                toast.success('Payment request link copied to clipboard');
                
                // Reset copied state after 2 seconds
                setTimeout(() => {
                    setIsCopied(false);
                }, 2000);
            })
            .catch(err => {
                console.error('Failed to copy:', err);
                toast.error('Failed to copy link to clipboard');
            });
    };
    
    if (loading) {
        return (
            <div className="container max-w-2xl mx-auto pt-8 px-4">
                <div className="flex justify-center items-center py-16">
                    <RefreshCw className="h-10 w-10 animate-spin text-gray-600" />
                </div>
            </div>
        );
    }
    
    if (error || !requestData) {
        return (
            <div className="container max-w-2xl mx-auto pt-8 px-4 pb-8">
                <Card>
                    <CardHeader>
                        <CardTitle>Request Not Found</CardTitle>
                        <CardDescription>
                            The payment request you&apos;re looking for doesn&apos;t exist or has been removed.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Button 
                            onClick={() => {
                                setDefaultValue('assistant');
                                router.push('/dashboard')
                            }}
                            className='cursor-pointer'>
                            <ArrowLeft className="mr-2 h-4 w-4" />
                            Return to Dashboard
                        </Button>
                    </CardContent>
                </Card>
            </div>
        );
    }
    
    const statusInfo = getStatusInfo(requestData.status);
    const isOpen = requestData.status === 'OPEN';
    const isMyRequest = accountId === requestData.user.wallet;
    
    return (
        <div className="container max-w-2xl mx-auto pt-8 px-4 pb-16">
            <Button 
                variant="outline" 
                className="mb-4 cursor-pointer" 
                onClick={() => router.push('/dashboard')}
            >
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to Dashboard
            </Button>
            
            <Card>
                <CardHeader>
                    <div className="flex items-center justify-between">
                        <div className="space-y-1">
                            <CardTitle>Payment Request</CardTitle>
                            <CardDescription>
                                {`From ${requestData.user.wallet}`}
                            </CardDescription>
                        </div>
                        <div className="flex items-center gap-2">
                            {statusInfo.icon}
                            <span className={`font-medium ${statusInfo.color}`}>
                                {statusInfo.text}
                            </span>
                        </div>
                    </div>
                </CardHeader>
                
                <CardContent className="space-y-6">
                    <div className="flex justify-between items-center py-3 px-4 bg-muted/50 rounded-lg">
                        <span className="text-sm font-medium">Amount</span>
                        <div className="flex items-center">
                            <Image src="/hedera-hbar-logo.png" className="mr-2" alt="HBAR" width={20} height={20} />
                            <span className="text-2xl font-bold">{requestData.amount}</span>
                            <span className="ml-2 text-gray-500">HBAR</span>
                        </div>
                    </div>
                    
                    {requestData.notes && (
                        <div>
                            <h3 className="text-sm font-medium mb-2">Notes</h3>
                            <p className="text-gray-600 bg-muted/30 p-3 rounded-md">
                                {requestData.notes}
                            </p>
                        </div>
                    )}
                    
                    <div className="space-y-2">
                        <h3 className="text-sm font-medium">Details</h3>
                        <div className="grid grid-cols-2 gap-y-2 text-sm">
                            <span className="text-gray-500">Created</span>
                            <span>{formatDate(requestData.createdAt)}</span>
                            
                            {requestData.expiresAt && (
                                <>
                                <span className="text-gray-500">Expires</span>
                                <span>{formatDate(requestData.expiresAt)}</span>
                                </>
                            )}
                            
                            <span className="text-gray-500">Request ID</span>
                            <span className="truncate">{requestData.id}</span>

                            {requestData.status.toLowerCase() === 'fulfilled' && requestData.paymentId?.transactionId && (
                                <>
                                <span className="text-gray-500">Transaction ID</span>
                                <span>
                                    <a
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        href={`https://hashscan.io/testnet/transaction/${requestData.paymentId?.transactionId}`}
                                        className='text-blue-600 hover:underline'
                                    >
                                        {requestData.paymentId?.transactionId}
                                    </a>
                                </span>
                                </>
                            )}
                        </div>
                    </div>
                    
                    {/* QR Code section */}
                    <div className="space-y-3">
                        <h3 className="text-sm font-medium">Share Request</h3>
                        <div className="flex flex-col items-center">
                            <div className="bg-white p-4 rounded-lg mb-3">
                                <QRCodeSVG
                                    value={shareUrl}
                                    size={180}
                                    bgColor={'#FFFFFF'}
                                    fgColor={'#000000'}
                                    level={'L'}
                                    marginSize={0}
                                />
                            </div>
                            
                            <div className="flex items-center gap-2 w-full">
                                <div className="flex-1 p-3 bg-muted rounded-lg text-sm font-medium truncate">
                                    {shareUrl}
                                </div>
                                <Button 
                                    variant="outline" 
                                    size="icon"
                                    onClick={copyShareLink}
                                    className="flex-shrink-0 cursor-pointer"
                                >
                                    {isCopied ? 
                                        <CheckCircle className="h-4 w-4 text-green-500" /> : 
                                        <Copy className="h-4 w-4" />
                                    }
                                </Button>
                                <Button
                                    variant="outline"
                                    size="icon"
                                    onClick={() => {
                                        if (navigator.share) {
                                            navigator.share({
                                                title: "HBAR Payment Request",
                                                text: `Please pay ${requestData.amount} HBAR`,
                                                url: shareUrl
                                            }).catch(err => console.error("Share failed:", err));
                                        } else {
                                            copyShareLink();
                                        }
                                    }}
                                    className="flex-shrink-0 cursor-pointer"
                                >
                                    <Share2 className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                    </div>
                    
                    <Separator />
                    
                    {isOpen && !isMyRequest ? (
                        <Button
                            onClick={fulfillRequest}
                            disabled={fulfilling}
                            className="w-full cursor-pointer"
                        >
                            {fulfilling ? (
                                <>
                                <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                                Processing...
                                </>
                            ) : (
                                <>Pay Request</>
                            )}
                        </Button>
                    ) : isMyRequest && requestData.status.toLowerCase() === 'open' ? (
                        // CANCEL REQUEST BUTTON
                        <div className='flex flex-col items-center justify-center gap-2'>
                            <div className="text-center text-sm text-gray-500">
                                This is your payment request.
                            </div>
                            <Button
                                onClick={handleCancelRequest}
                                disabled={cancelling}
                                className="w-full cursor-pointer"
                            >
                                {cancelling ? (
                                    <>
                                    <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                                    Processing...
                                    </>
                                ) : (
                                    <>Cancel Request</>
                                )}
                            </Button>
                        </div>
                    ) : (
                        <div className="text-center text-sm text-gray-500">
                            This request is {requestData.status.toLowerCase()} and cannot be paid.
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
} 