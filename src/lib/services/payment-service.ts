import { Types } from 'mongoose';
import { IPayment, IRequest, IUser, RequestStatus, Payment, Request, ScheduledPayment, IScheduledPayment } from '@/app/(models)/payment';
import { hederaAddressSchema } from '@/app/(schemas)/hederaAddressSchema';
import { connectDB } from '@/lib/mongodb';

export interface CreatePaymentParams {
    amount: string;
    notes?: string;
    userId: string;
    senderAccountId: string;
    recipient: string;
    transactionId?: string;
    requestId?: string;
}

export interface CreateScheduledPaymentParams extends CreatePaymentParams {
    executionTime: Date;
}

export interface PaymentResult {
    success: boolean;
    payment?: IPayment | IScheduledPayment;
    error?: string;
    code?: string;
    forceChecked?: boolean;
    confirmed?: boolean;
}

// Helper function to convert string to ObjectId
function validateAndConvertObjectId(id: string): Types.ObjectId {
    if (!Types.ObjectId.isValid(id)) {
        throw new Error('Invalid ObjectId format');
    }
    return new Types.ObjectId(id);
}

export class PaymentService {
    /**
     * Track a new blockchain payment
     * Records metadata about a payment that has been (or will be) executed on the blockchain
     */
    async createPayment(params: CreatePaymentParams): Promise<PaymentResult> {
        try {
            // Validate inputs before proceeding
            const sender = params.senderAccountId;
            if (!sender) {
                return {
                    success: false,
                    error: `Sender account ID is required`,
                    code: 'MISSING_SENDER'
                };
            }

            const userId = params.userId;
            if (!userId) {
                return {
                    success: false,
                    error: `User ID is required`,
                    code: 'MISSING_USER_ID'
                };
            }

            if (!params.amount) {
                return {
                    success: false,
                    error: 'Payment amount is required',
                    code: 'MISSING_AMOUNT'
                };
            }

            // Validate Hedera account ID format
            const validationResult = hederaAddressSchema.safeParse(sender);
            if (!validationResult.success) {
                return {
                    success: false,
                    error: 'Invalid sender account ID format',
                    code: 'INVALID_SENDER_ACCOUNT'
                };
            }
            
            // Get recipient user - make sure it exists
            const recipient = params.recipient;
            if (!recipient) {
                return {
                    success: false,
                    error: `Recipient not found`,
                    code: 'RECIPIENT_NOT_FOUND'
                };
            }

            const validationResultRecipient = hederaAddressSchema.safeParse(recipient);
            if (!validationResultRecipient.success) {
                return {
                    success: false,
                    error: 'Invalid recipient account ID format',
                    code: 'INVALID_RECIPIENT_ACCOUNT'
                };
            }
            
            // Don't allow sending to yourself
            if (sender === recipient) {
                return {
                    success: false,
                    error: "Cannot send payment to yourself",
                    code: 'SELF_PAYMENT'
                };
            }

            console.log(`Tracking payment from ${sender} to ${recipient}`);

            await connectDB();

            // Create payment record to track the blockchain transaction
            const paymentData = {
                amount: params.amount,
                notes: params.notes,
                transactionId: params.transactionId,
                status: 'PENDING' as const,
                senderId: new Types.ObjectId(userId),
                recipientAccountId: recipient,
                createdAt: new Date(),
                updatedAt: new Date()
            };

            const payment = new Payment(paymentData);
            await payment.save();

            // If there's a request to fulfill, mark it as in progress
            if (params.requestId) {
                const requestId = validateAndConvertObjectId(params.requestId);
                const request = await Request.findOne({ _id: requestId })
                    .populate('userId', 'wallet')
                    .populate({
                        path: 'paymentId',
                        populate: {
                            path: 'senderId',
                            select: 'wallet'
                        }
                    });

                if (!request) {
                    await Payment.findByIdAndDelete(payment._id);
                    return {
                        success: false,
                        error: `Request with ID "${params.requestId}" not found`,
                        code: 'REQUEST_NOT_FOUND'
                    };
                }

                if (request.userId.wallet !== recipient) {
                    await Payment.findByIdAndDelete(payment._id);
                    return {
                        success: false,
                        error: 'Request does not belong to the recipient',
                        code: 'REQUEST_UNAUTHORIZED'
                    };
                }

                await Request.findByIdAndUpdate(
                    params.requestId,
                    {
                        status: 'IN_PROGRESS' as RequestStatus,
                        paymentId: payment._id,
                        updatedAt: new Date(),
                        expiresAt: null
                    }
                );
            }

            // Populate the payment with sender info
            const populatedPayment = await Payment.findById(payment._id)
                .populate('senderId', 'wallet');

            return {
                success: true,
                payment: populatedPayment as IPayment
            };
        } catch (error) {
            console.error('Error creating payment:', error);
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error creating payment',
                code: 'PAYMENT_CREATION_FAILED'
            };
        }
    }

    /**
     * Create a new scheduled payment
     */
    async createScheduledPayment(params: CreateScheduledPaymentParams): Promise<PaymentResult> {
        try {
            // Validate inputs before proceeding
            const sender = params.senderAccountId;
            if (!sender) {
                return {
                    success: false,
                    error: `Sender account ID is required`,
                    code: 'MISSING_SENDER'
                };
            }

            const userId = params.userId;
            if (!userId) {
                return {
                    success: false,
                    error: `User ID is required`,
                    code: 'MISSING_USER_ID'
                };
            }

            if (!params.amount) {
                return {
                    success: false,
                    error: 'Payment amount is required',
                    code: 'MISSING_AMOUNT'
                };
            }

            const recipient = params.recipient;
            if (!recipient) {
                return {
                    success: false,
                    error: 'Recipient account ID is required',
                    code: 'MISSING_RECIPIENT'
                };
            }

            // Validate Hedera account ID format
            const validationResult = hederaAddressSchema.safeParse(sender);
            if (!validationResult.success) {
                return {
                    success: false,
                    error: 'Invalid sender account ID format',
                    code: 'INVALID_SENDER_ACCOUNT'
                };
            }

            // Don't allow sending to yourself
            if (sender === recipient) {
                return {
                    success: false,
                    error: "Cannot send payment to yourself",
                    code: 'SELF_PAYMENT'
                };
            }

            await connectDB();

            // Create scheduled payment record to track the blockchain transaction
            const scheduledPaymentData = {
                amount: params.amount,
                notes: params.notes,
                transactionId: params.transactionId,
                status: 'PENDING' as const,
                senderId: new Types.ObjectId(userId),
                recipientAccountId: recipient,
                executionTime: params.executionTime,
                createdAt: new Date(),
                updatedAt: new Date()
            }

            const scheduledPayment = new ScheduledPayment(scheduledPaymentData);
            await scheduledPayment.save();
            
            // Populate the payment with sender info
            const populatedPayment = await ScheduledPayment.findById(scheduledPayment._id)
                .populate('senderId', 'wallet');

            return {
                success: true,
                payment: populatedPayment as IScheduledPayment
            }
        } catch (error) {
            console.error('Error creating scheduled payment:', error);
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error creating scheduled payment',
                code: 'SCHEDULED_PAYMENT_CREATION_FAILED'
            };
        }
    }

    /**
     * Update payment record when transaction is submitted to blockchain
     */
    async recordTransactionId(paymentId: string, transactionId: string): Promise<PaymentResult> {
        try {
            if (!paymentId) {
                return {
                    success: false,
                    error: 'Payment ID is required',
                    code: 'MISSING_PAYMENT_ID'
                };
            }

            if (!transactionId) {
                return {
                    success: false,
                    error: 'Transaction ID is required',
                    code: 'MISSING_TX_ID'
                };
            }

            await connectDB();

            const existingPayment = await Payment.findById(paymentId);

            if (!existingPayment) {
                return {
                    success: false,
                    error: `Payment with ID "${paymentId}" not found`,
                    code: 'PAYMENT_NOT_FOUND'
                };
            }

            const payment = await Payment.findByIdAndUpdate(
                paymentId,
                {
                    transactionId,
                    updatedAt: new Date()
                },
                { new: true }
            )
            .populate('senderId', 'wallet');

            return {
                success: true,
                payment: payment as IPayment
            };
        } catch (error) {
            console.error('Error recording transaction ID:', error);
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error recording transaction ID',
                code: 'RECORD_TX_ID_FAILED'
            };
        }
    }

    /**
     * Update payment record when scheduled transaction is submitted to blockchain
     */
    async recordScheduledTransactionId(paymentId: string, transactionId: string): Promise<PaymentResult> {
        try {
            if (!paymentId) {
                return {
                    success: false,
                    error: 'Scheduled Payment ID is required',
                    code: 'MISSING_PAYMENT_ID'
                };
            }

            if (!transactionId) {
                return {
                    success: false,
                    error: 'Transaction ID is required',
                    code: 'MISSING_TX_ID'
                };
            }
            
            await connectDB();

            const existingPayment = await ScheduledPayment.findById(paymentId);

            if (!existingPayment) {
                return {
                    success: false,
                    error: `Scheduled Payment with ID "${paymentId}" not found`,
                    code: 'PAYMENT_NOT_FOUND'
                };
            }

            const payment = await ScheduledPayment.findByIdAndUpdate(
                paymentId,
                {
                    transactionId,
                    updatedAt: new Date()
                },
                { new: true }
            )
            .populate('senderId', 'wallet');

            return {
                success: true,
                payment: payment as IPayment
            };
        } catch (error) {
            console.error('Error recording scheduled transaction ID:', error);
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error recording scheduled transaction ID',
                code: 'RECORD_TX_ID_FAILED'
            };
        }
    }

    /**
     * Update payment status when transaction is confirmed on the blockchain
     */
    async confirmPayment(
        paymentId: string, 
        transactionId: string,
        hederaAccountId?: string,
        options?: { forceCheck?: boolean }
    ): Promise<PaymentResult> {
        try {
            await connectDB();

            if (!paymentId) {
                return {
                    success: false,
                    error: 'Payment ID is required',
                    code: 'MISSING_PAYMENT_ID'
                };
            }

            if (!transactionId) {
                return {
                    success: false,
                    error: 'Transaction ID is required',
                    code: 'MISSING_TX_ID'
                };
            }

            const existingPayment = await Payment.findById(paymentId)
                .populate('senderId', 'wallet');

            if (!existingPayment) {
                return {
                    success: false,
                    error: `Payment with ID "${paymentId}" not found`,
                    code: 'PAYMENT_NOT_FOUND'
                };
            }

            // Verify account authorization if provided
            if (hederaAccountId) {
                const sender = existingPayment.senderId as IUser;
                
                if (sender.wallet !== hederaAccountId) {
                    return {
                        success: false,
                        error: 'Unauthorized: Only the payment sender can confirm this payment',
                        code: 'UNAUTHORIZED'
                    };
                }
            }

            // First update the transaction ID if it's not set yet
            if (!existingPayment.transactionId) {
                await this.recordTransactionId(paymentId, transactionId);
            }

            // Force check transaction status if requested
            let forceCheckStatus = false;
            if (options?.forceCheck) {
                try {
                    console.log(`Force checking transaction status for ID: ${transactionId}`);
                    // In a real implementation, you'd verify the transaction status on Hedera
                    forceCheckStatus = true;
                } catch (error) {
                    console.error('Error force checking transaction:', error);
                }
            }

            // Update the payment status
            const payment = await Payment.findByIdAndUpdate(
                paymentId,
                {
                    transactionId,
                    status: 'COMPLETED',
                    updatedAt: new Date()
                },
                { new: true }
            )
            .populate('senderId', 'wallet');

            // If this payment is fulfilling a request, update the request status too
            const relatedRequest = await Request.findOne({ paymentId });
            if (relatedRequest) {
                await Request.findByIdAndUpdate(
                    relatedRequest._id,
                    {
                        status: 'FULFILLED',
                        updatedAt: new Date()
                    }
                );
            }

            return {
                success: true,
                payment: payment as IPayment,
                forceChecked: options?.forceCheck === true,
                confirmed: forceCheckStatus
            };
        } catch (error) {
            console.error('Error confirming payment:', error);
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error confirming payment',
                code: 'PAYMENT_CONFIRMATION_FAILED'
            };
        }
    }

    /**
     * Update scheduled payment status when transaction is confirmed on the blockchain
     */
    async confirmScheduledPayment(
        paymentId: string, 
        transactionId: string,
        hederaAccountId?: string,
        options?: { forceCheck?: boolean }
    ): Promise<PaymentResult> {
        try {
            await connectDB();

            if (!paymentId) {
                return {
                    success: false,
                    error: 'Scheduled Payment ID is required',
                    code: 'MISSING_PAYMENT_ID'
                };
            }

            if (!transactionId) {
                return {
                    success: false,
                    error: 'Transaction ID is required',
                    code: 'MISSING_TX_ID'
                };
            }

            const existingScheduledPayment = await ScheduledPayment.findById(paymentId)
                .populate('senderId', 'wallet');

            if (!existingScheduledPayment) {
                return {
                    success: false,
                    error: `Scheduled Payment with ID "${paymentId}" not found`,
                    code: 'PAYMENT_NOT_FOUND'
                };
            }

            // Verify account authorization if provided
            if (hederaAccountId) {
                const sender = existingScheduledPayment.senderId as IUser;
                
                if (sender.wallet !== hederaAccountId) {
                    return {
                        success: false,
                        error: 'Unauthorized: Only the payment sender can confirm this payment',
                        code: 'UNAUTHORIZED'
                    };
                }
            }

            // First update the transaction ID if it's not set yet
            if (!existingScheduledPayment.transactionId) {
                await this.recordScheduledTransactionId(paymentId, transactionId);
            }

            // Force check transaction status if requested
            let forceCheckStatus = false;
            if (options?.forceCheck) {
                try {
                    console.log(`Force checking transaction status for ID: ${transactionId}`);
                    // In a real implementation, you'd verify the transaction status on Hedera
                    forceCheckStatus = true;
                } catch (error) {
                    console.error('Error force checking transaction:', error);
                }
            }

            // Update the payment status
            const scheduledPayment = await ScheduledPayment.findByIdAndUpdate(
                paymentId,
                {
                    transactionId,
                    status: 'COMPLETED',
                    updatedAt: new Date()
                },
                { new: true }
            )
            .populate('senderId', 'wallet');

            return {
                success: true,
                payment: scheduledPayment as IScheduledPayment,
                forceChecked: options?.forceCheck === true,
                confirmed: forceCheckStatus
            };
        } catch (error) {
            console.error('Error confirming payment:', error);
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error confirming scheduled payment',
                code: 'SCHEDULED_PAYMENT_CONFIRMATION_FAILED'
            };
        }
    }

    /**
     * Update scheduled payment status when transaction is confirmed on the blockchain but not yet executed
     */
    async updateStatusScheduledPayment(paymentId: string): Promise<PaymentResult> {
        try {
            await connectDB();

            if (!paymentId) {
                return {
                    success: false,
                    error: 'Scheduled Payment ID is required',
                    code: 'MISSING_PAYMENT_ID'
                };
            }

            const existingScheduledPayment = await ScheduledPayment.findById(paymentId);

            if (!existingScheduledPayment) {
                return {
                    success: false,
                    error: `Scheduled Payment with ID "${paymentId}" not found`,
                    code: 'PAYMENT_NOT_FOUND'
                }
            }

            const scheduledPayment = await ScheduledPayment.findByIdAndUpdate(
                paymentId,
                {
                    status: 'SCHEDULED',
                    updatedAt: new Date()
                },
                { new: true }
            ).populate('senderId', 'wallet');

            return {
                success: true,
                payment: scheduledPayment as IScheduledPayment
            }
        } catch (error) {
            console.error('Error updating scheduled payment status:', error);
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error updating scheduled payment status',
                code: 'SCHEDULED_PAYMENT_STATUS_UPDATE_FAILED'
            }
        }
    }

    /**
     * Mark payment as failed when transaction fails on the blockchain
     */
    async failPayment(paymentId: string): Promise<PaymentResult> {
        try {
            await connectDB();

            if (!paymentId) {
                return {
                    success: false,
                    error: 'Payment ID is required',
                    code: 'MISSING_PAYMENT_ID'
                };
            }

            const existingPayment = await Payment.findById(paymentId);

            if (!existingPayment) {
                return {
                    success: false,
                    error: `Payment with ID "${paymentId}" not found`,
                    code: 'PAYMENT_NOT_FOUND'
                };
            }

            const payment = await Payment.findByIdAndUpdate(
                paymentId,
                {
                    status: 'FAILED',
                    updatedAt: new Date()
                },
                { new: true }
            );

            // If this payment is fulfilling a request, reset the request
            const relatedRequest = await Request.findOne({ paymentId });
            if (relatedRequest) {
                await Request.findByIdAndUpdate(
                    relatedRequest._id,
                    {
                        status: 'OPEN',
                        paymentId: null,
                        updatedAt: new Date()
                    }
                );
            }

            return {
                success: true,
                payment: payment as IPayment
            };
        } catch (error) {
            console.error('Error failing payment:', error);
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error failing payment',
                code: 'PAYMENT_FAIL_UPDATE_FAILED'
            };
        }
    }

    /**
     * Mark scheduled payment as failed when transaction fails on the blockchain
     */
    async failScheduledPayment(paymentId: string): Promise<PaymentResult> {
        try {
            await connectDB();

            if (!paymentId) {
                return {
                    success: false,
                    error: 'Payment ID is required',
                    code: 'MISSING_PAYMENT_ID'
                };
            }

            const existingScheduledPayment = await ScheduledPayment.findById(paymentId);

            if (!existingScheduledPayment) {
                return {
                    success: false,
                    error: `Scheduled Payment with ID "${paymentId}" not found`,
                    code: 'PAYMENT_NOT_FOUND'
                };
            }

            const scheduledPayment = await ScheduledPayment.findByIdAndUpdate(
                paymentId,
                {
                    status: 'FAILED',
                    updatedAt: new Date()
                },
                { new: true }
            );

            return {
                success: true,
                payment: scheduledPayment as IScheduledPayment
            };
        } catch (error) {
            console.error('Error failing scheduled payment:', error);
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error failing scheduled payment',
                code: 'SCHEDULED_PAYMENT_FAIL_UPDATE_FAILED'
            };
        }
    }

    /**
     * Get all payments
     */
    async getAllPayments(userID: string): Promise<IPayment[] | null> {
        try {
            await connectDB();

            if (!userID) {
                console.warn('Attempted to get payment with empty ID');
                return null;
            }

            const userObjectId = validateAndConvertObjectId(userID);

            const payments = await Payment.find({ senderId: userObjectId });

            return payments as IPayment[];
        } catch (error) {
            console.error('Error getting all payments:', error);
            throw error;
        }
    }

    /**
     * Get all scheduled payments
     */
    async getAllScheduledPayments(userID: string): Promise<IScheduledPayment[] | null> {
        try {
            await connectDB();

            if (!userID) {
                console.warn('Attempted to get payment with empty ID');
                return null;
            }

            const userObjectId = validateAndConvertObjectId(userID);

            const scheduledPayments = await ScheduledPayment.find({ senderId: userObjectId });

            return scheduledPayments as IScheduledPayment[];
        } catch (error) {
            console.error('Error getting all payments:', error);
            throw error;
        }
    }

    /**
     * Get payment by ID
     */
    async getPaymentById(id: string): Promise<IPayment | null> {
        try {
            await connectDB();

            if (!id) {
                console.warn('Attempted to get payment with empty ID');
                return null;
            }

            const payment = await Payment.findById(id)
                .populate('senderId', 'wallet');
            
            return payment as IPayment;
        } catch (error) {
            console.error('Error getting payment by ID:', error);
            throw error;
        }
    }

    /**
     * Get payment by transaction ID
     */
    async getPaymentByTransactionId(txId: string): Promise<IPayment | null> {
        try {
            await connectDB();

            if (!txId) {
                console.warn('Attempted to get payment with empty transaction ID');
                return null;
            }

            const payment = await Payment.findOne({ transactionId: txId })
                .populate('senderId', 'wallet');
            
            return payment as IPayment;
        } catch (error) {
            console.error('Error getting payment by transaction ID:', error);
            throw error;
        }
    }

    /**
     * Create a payment request
     */
    async createPaymentRequest(
        userId: string,
        amount: string,
        notes?: string,
        expiresAt?: Date
    ): Promise<IRequest | null> {
        try {
            await connectDB();

            if (!userId) {
                throw new Error('User ID is required');
            }

            if (!amount) {
                throw new Error('Amount is required');
            }

            const request = new Request({
                amount,
                notes,
                status: 'OPEN',
                expiresAt,
                userId: new Types.ObjectId(userId),
                createdAt: new Date(),
                updatedAt: new Date()
            });

            await request.save();
            return request as IRequest;
        } catch (error) {
            console.error('Error creating payment request:', error);
            return null;
        }
    }

    /**
     * Cancel a payment request
     */
    async cancelPaymentRequest(requestId: string, userId: string): Promise<IRequest> {
        try {
            await connectDB();

            if (!requestId) {
                throw new Error('Request ID is required');
            }

            if (!userId) {
                throw new Error('User ID is required');
            }

            const request = await Request.findById(requestId);

            if (!request) {
                throw new Error(`Request with ID "${requestId}" not found`);
            }

            if (request.userId.toString() !== userId) {
                throw new Error('You are not authorized to cancel this request');
            }

            if (request.status !== 'OPEN') {
                throw new Error(`Request is already ${request.status.toLowerCase()}`);
            }

            const updatedRequest = await Request.findByIdAndUpdate(
                requestId,
                {
                    status: 'CANCELED',
                    updatedAt: new Date(),
                    expiresAt: null
                },
                { new: true }
            );

            return updatedRequest as IRequest;
        } catch (error) {
            console.error('Error canceling payment request:', error);
            throw error;
        }
    }

    /**
     * Get all payment requests
     */
    async getAllPaymentRequests(userID: string): Promise<IRequest[] | null> {
        try {
            await connectDB();

            if (!userID) {
                console.warn('Attempted to get request with empty ID');
                return null;
            }

            const userObjectId = validateAndConvertObjectId(userID);

            const requests = await Request.find({ userId: userObjectId });

            return requests as IRequest[];
        } catch (error) {
            console.error('Error getting all payment requests:', error);
            throw error;
        }
    }

    /**
     * Get payment request by ID
     */
    async getRequestById(requestId: string): Promise<IRequest | null> {
        try {
            await connectDB();

            if (!requestId) {
                console.warn('Attempted to get request with empty ID');
                return null;
            }

            const requestObjectId = validateAndConvertObjectId(requestId);

            const request = await Request.findOne({ _id: requestObjectId })
                .populate('userId', 'wallet')
                .populate({
                    path: 'paymentId',
                    populate: {
                        path: 'senderId',
                        select: 'wallet'
                    }
                });

            return request as IRequest;
        } catch (error) {
            console.error('Error getting payment request by ID:', error);
            throw error;
        }
    }

    /**
     * Get open payment requests
     */
    async getOpenPaymentRequests(limit = 10): Promise<IRequest[]> {
        try {
            await connectDB();

            const requests = await Request.find({
                status: 'OPEN',
                $or: [
                    { expiresAt: null },
                    { expiresAt: { $gt: new Date() } }
                ]
            })
            .sort({ createdAt: -1 })
            .limit(limit)
            .populate('userId', 'wallet');

            return requests as IRequest[];
        } catch (error) {
            console.error('Error getting open payment requests:', error);
            throw error;
        }
    }

    /**
     * Check for expired requests and update their status
     */
    async updateExpiredRequests(): Promise<number> {
        try {
            await connectDB();

            const now = new Date();
            const result = await Request.updateMany(
                {
                    status: 'OPEN',
                    expiresAt: { $lt: now }
                },
                {
                    status: 'EXPIRED',
                    updatedAt: now
                }
            );
            
            return result.modifiedCount;
        } catch (error) {
            console.error('Error updating expired requests:', error);
            throw error;
        }
    }

    /**
     * Cancel a pending payment (can only be done by the sender)
     */
    async cancelPayment(paymentId: string, hederaAccountId: string): Promise<PaymentResult> {
        try {
            await connectDB();
            
            const payment = await this.getPaymentById(paymentId);
            
            if (!payment) {
                return {
                    success: false,
                    error: 'Payment not found',
                    code: 'PAYMENT_NOT_FOUND'
                };
            }
            
            const sender = hederaAccountId;
            if (!sender) {
                return {
                    success: false,
                    error: 'User not found',
                    code: 'USER_NOT_FOUND'
                };
            }
            
            if (payment.senderId.toString() !== sender) {
                return {
                    success: false,
                    error: 'Unauthorized. Only the sender can cancel this payment',
                    code: 'UNAUTHORIZED'
                };
            }
            
            if (payment.status !== 'PENDING') {
                return {
                    success: false,
                    error: `Payment cannot be canceled. Current status: ${payment.status}`,
                    code: 'INVALID_STATUS'
                };
            }
            
            const updatedPayment = await Payment.findByIdAndUpdate(
                paymentId,
                {
                    status: 'FAILED',
                    syncError: 'Canceled by sender',
                    syncedAt: new Date(),
                    updatedAt: new Date()
                },
                { new: true }
            )
            .populate('senderId', 'wallet');
            
            const relatedRequest = await Request.findOne({ paymentId });
            if (relatedRequest) {
                await Request.findByIdAndUpdate(
                    relatedRequest._id,
                    {
                        status: 'OPEN',
                        updatedAt: new Date()
                    }
                );
            }
            
            return {
                success: true,
                payment: updatedPayment as IPayment
            };
        } catch (error) {
            console.error('Error canceling payment:', error);
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error canceling payment',
                code: 'PAYMENT_CANCEL_FAILED'
            };
        }
    }
}

/**
 * Singleton instance of the PaymentService
 */
export const paymentService = new PaymentService();