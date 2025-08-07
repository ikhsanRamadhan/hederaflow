import mongoose, { Document, Schema, Types } from 'mongoose';

// Types for the models
export type RequestStatus = 'OPEN' | 'IN_PROGRESS' | 'FULFILLED' | 'CANCELED' | 'EXPIRED';
export type PaymentStatus = 'PENDING' | 'COMPLETED' | 'FAILED';
export type ScheduledPaymentStatus = 'PENDING' | 'SCHEDULED' | 'COMPLETED' | 'FAILED';

// User Interface
export interface IUser extends Document {
    _id: Types.ObjectId;
    wallet: string;
    createdAt: Date;
    updatedAt: Date;
}

// Payment Interface
export interface IPayment extends Document {
    _id: Types.ObjectId;
    amount: string;
    notes?: string;
    status: PaymentStatus;
    transactionId?: string;
    senderId: Types.ObjectId | IUser;
    recipientAccountId: string;
    syncError?: string;
    syncedAt?: Date;
    createdAt: Date;
    updatedAt: Date;
}

// Scheduled Payment Interface
export interface IScheduledPayment extends Document {
    _id: Types.ObjectId;
    amount: string;
    notes?: string;
    status: ScheduledPaymentStatus;
    transactionId?: string;
    senderId: Types.ObjectId | IUser;
    recipientAccountId: string;
    executionTime: Date;
    syncError?: string;
    syncedAt?: Date;
    createdAt: Date;
    updatedAt: Date;
}

// Request Interface
export interface IRequest extends Document {
    _id: Types.ObjectId;
    amount: string;
    notes?: string;
    status: RequestStatus;
    userId: Types.ObjectId | IUser;
    paymentId?: Types.ObjectId | IPayment;
    expiresAt?: Date | null;
    createdAt: Date;
    updatedAt: Date;
}

// Payment Schema
const paymentSchema = new Schema<IPayment>({
    amount: {
        type: String,
        required: true
    },
    notes: {
        type: String,
        trim: true
    },
    status: {
        type: String,
        enum: ['PENDING', 'COMPLETED', 'FAILED'],
        default: 'PENDING'
    },
    transactionId: {
        type: String,
        trim: true,
        sparse: true,
        unique: true
    },
    senderId: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    recipientAccountId: {
        type: String,
        required: true
    },
    syncError: {
        type: String,
        trim: true
    },
    syncedAt: {
        type: Date
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    updatedAt: {
        type: Date,
        default: Date.now
    }
});

// Update the updatedAt field on save
paymentSchema.pre('save', function(next) {
    this.updatedAt = new Date();
    next();
});

// Index for better query performance
paymentSchema.index({ senderId: 1, status: 1 });
paymentSchema.index({ recipientAccountId: 1, status: 1 });
paymentSchema.index({ createdAt: -1 });

// Scheduled payment Schema
const scheduledPaymentSchema = new Schema<IScheduledPayment>({
    amount: {
        type: String,
        required: true
    },
    notes: {
        type: String,
        trim: true
    },
    status: {
        type: String,
        enum: ['PENDING', 'SCHEDULED', 'COMPLETED', 'FAILED'],
        default: 'PENDING'
    },
    transactionId: {
        type: String,
        trim: true,
        sparse: true,
        unique: true
    },
    senderId: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    recipientAccountId: {
        type: String,
        required: true
    },
    executionTime: {
        type: Date,
        required: true
    },
    syncError: {
        type: String,
        trim: true
    },
    syncedAt: {
        type: Date
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    updatedAt: {
        type: Date,
        default: Date.now
    }
});

// Update the updatedAt field on save
scheduledPaymentSchema.pre('save', function(next) {
    this.updatedAt = new Date();
    next();
});

// Index for better query performance
scheduledPaymentSchema.index({ senderId: 1, status: 1 });
scheduledPaymentSchema.index({ recipientAccountId: 1, status: 1 });
scheduledPaymentSchema.index({ createdAt: -1 });

// Request Schema
const requestSchema = new Schema<IRequest>({
    amount: {
        type: String,
        required: true
    },
    notes: {
        type: String,
        trim: true
    },
    status: {
        type: String,
        enum: ['OPEN', 'IN_PROGRESS', 'FULFILLED', 'CANCELED', 'EXPIRED'],
        default: 'OPEN'
    },
    userId: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    paymentId: {
        type: Schema.Types.ObjectId,
        ref: 'Payment',
        sparse: true
    },
    expiresAt: {
        type: Date
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    updatedAt: {
        type: Date,
        default: Date.now
    }
});

// Update the updatedAt field on save
requestSchema.pre('save', function(next) {
    this.updatedAt = new Date();
    next();
});

// Index for better query performance
requestSchema.index({ userId: 1, status: 1 });
requestSchema.index({ status: 1, expiresAt: 1 });
requestSchema.index({ createdAt: -1 });

// Create Models
export const Payment = mongoose.models.Payment || mongoose.model<IPayment>('Payment', paymentSchema);
export const ScheduledPayment = mongoose.models.ScheduledPayment || mongoose.model<IScheduledPayment>('ScheduledPayment', scheduledPaymentSchema);
export const Request = mongoose.models.Request || mongoose.model<IRequest>('Request', requestSchema);

// Export default models
export default {
    Payment,
    ScheduledPayment,
    Request
};