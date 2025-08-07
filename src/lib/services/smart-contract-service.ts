import { Types } from "mongoose";
import { connectDB } from "../mongodb";
import { Contract, IContract } from "@/app/(models)/contract";

interface CreateSmartContractParams {
    name: string,
    contractId: string,
    creatorId: string,
    abi: any[]
    bytecode: string
}

interface CreateSmartContractResult {
    success: boolean,
    error?: string,
    smartContract?: IContract,
    code?: string
}

// Helper function to convert string to ObjectId
function validateAndConvertObjectId(id: string): Types.ObjectId {
    if (!Types.ObjectId.isValid(id)) {
        throw new Error('Invalid ObjectId format');
    }
    return new Types.ObjectId(id);
}

export class SmartContractService {
    /**
     * Create a new smart contract
     */
    async createSmartContract(params: CreateSmartContractParams): Promise<CreateSmartContractResult> {
        try {
            await connectDB();

            // Validate inputs before proceeding
            const name = params.name;
            if (!name) {
                return {
                    success: false,
                    error: `Smart contract name is required`,
                    code: 'MISSING_SMART_CONTRACT_NAME'
                };
            }

            const contractId = params.contractId;
            if (!contractId) {
                return {
                    success: false,
                    error: `Smart contract ID is required`,
                    code: 'MISSING_SMART_CONTRACT_ID'
                };
            }

            const creatorId = params.creatorId;
            if (!creatorId) {
                return {
                    success: false,
                    error: `Smart contract creator ID is required`,
                    code: 'MISSING_SMART_CONTRACT_CREATOR_ID'
                };
            }

            const abi = params.abi;
            if (!abi) {
                return {
                    success: false,
                    error: `Smart contract ABI is required`,
                    code: 'MISSING_SMART_CONTRACT_ABI'
                };
            }

            const bytecode = params.bytecode;
            if (!bytecode) {
                return {
                    success: false,
                    error: `Smart contract bytecode is required`,
                    code: 'MISSING_SMART_CONTRACT_BYTECODE'
                };
            }
            
            const smartContractData = {
                name,
                contractId,
                creatorId,
                abi,
                bytecode
            };

            const smartContract = new Contract(smartContractData);
            await smartContract.save();

            // Populate
            const populatedSmartContract = await Contract.findById(smartContract._id).populate('creatorId', 'wallet');

            return {
                success: true,
                smartContract: populatedSmartContract as IContract
            };
        } catch (error) {
            console.error('Failed to create smart contract:', error);
            return {
                success: false,
                error: 'Failed to create smart contract',
                code: 'FAILED_TO_CREATE_SMART_CONTRACT'
            };
        }
    }

    /**
     * Get all smart contracts
     */
    async getAllSmartContracts(creatorId: string): Promise<IContract[]> {
        try {
            await connectDB();

            const userObjectId = validateAndConvertObjectId(creatorId);
            const contracts = await Contract.find({ creatorId: userObjectId }).populate('creatorId', 'wallet');
            return contracts as IContract[];
        } catch (error) {
            console.error('Failed to get all smart contracts:', error);
            return [];
        }
    }
}

/**
 * Singleton instance of the SmartContractService
 */
export const smartContractService = new SmartContractService();