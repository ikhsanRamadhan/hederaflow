import mongoose, { Document, Schema, Types } from 'mongoose';
import { IUser } from './payment';

export type MessageRole = 'user' | 'assistant';

export interface IMessageAction {
    label: string;
    href?: string;
    isPrimary?: boolean;
    iconName?: string;
}

export interface IMessage extends Document {
    id: string;
    role: MessageRole;
    content: string;
    hasActions?: number;
    actions?: IMessageAction[];
    timestamp: Date;
}

export interface IChatSession extends Document {
    sessionId: string;
    messages: IMessage[];
    createdAt: Date;
    updatedAt: Date;
}

export interface IChat extends Document {
    userID: Types.ObjectId | IUser;
    chatSessions: IChatSession[];
    createdAt: Date;
    updatedAt: Date;
}

const messageSchema = new Schema<IMessage>(
    {
        id: {
            type: String,
            required: true
        },
        role: {
            type: String,
            required: true,
            enum: ['user', 'assistant'],
            trim: true
        },
        content: {
            type: String,
            required: true
        },
        hasActions: {
            type: Number,
            default: 0
        },
        actions: [{
            label: { type: String, required: true },
            href: { type: String },
            isPrimary: { type: Boolean },
            iconName: { type: String }
        }],
        timestamp: {
            type: Date,
            default: Date.now
        },
    },
    { _id: false }
);

const chatSessionSchema = new Schema<IChatSession>(
    {
        sessionId: {
            type: String,
            required: true,
            trim: true
        },
        messages: [messageSchema],
        createdAt: {
            type: Date,
            default: Date.now
        },
        updatedAt: {
            type: Date,
            default: Date.now
        }
    },
    { _id: false }
);

const chatSchema = new Schema<IChat>(
    {
        userID: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },
        chatSessions: [chatSessionSchema]
    },
    {
        timestamps: true
    }
);

// Auto-update updatedAt when saving
chatSchema.pre('save', function (next) {
    this.updatedAt = new Date();
    next();
});

chatSchema.index({ userID: 1, 'chatSessions.sessionId': 1 });

export const Chat = mongoose.models.Chat || mongoose.model<IChat>('Chat', chatSchema);
export default Chat;