import mongoose, { Schema, Document, Types } from 'mongoose';
import { IUser } from './payment';

export interface IContract extends Document {
    name: string;
    contractId: string;
    creatorId: Types.ObjectId | IUser;
    abi: any[];
    bytecode?: string;
    createdAt: Date;
}

const ContractSchema: Schema = new Schema<IContract>(
    {
        name: { 
            type: String, 
            required: true 
        },
        contractId: { 
            type: String,
            unique: true,
            required: true
        },
        creatorId: { 
            type: Schema.Types.ObjectId, 
            ref: 'User',
            required: true
        },
        abi: {
            type: [Object],
            required: true
        },        
        bytecode: { 
            type: String,
            required: true
        },
    },
    { timestamps: true }
);

// Index for better query performance
ContractSchema.index({ address: 1, creatorId: 1 });

export const Contract = mongoose.models.Contract || mongoose.model<IContract>('Contract', ContractSchema);
export default Contract;
