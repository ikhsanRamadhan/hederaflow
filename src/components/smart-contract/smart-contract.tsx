/* eslint-disable @typescript-eslint/no-unused-vars */
import React, { useState, useEffect, JSX } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Loader2, Play, Eye, Edit, Copy, CheckCircle, XCircle, RefreshCw } from 'lucide-react';
import { useUserStore } from '@/store/user-store';
import { useWalletStore } from '@/store/wallet-store';
import { toast } from 'sonner';
import { ContractFunctionParameters } from 'hedera-agent-kit';
import { AccountId, ContractExecuteTransaction, ContractFunctionResult, Hbar } from '@hashgraph/sdk';
import { format } from 'date-fns';
import { useHashinals } from '../layout/HashinalsProvider';

// Types matching contract.ts
interface ContractABI {
    inputs: Array<{
        internalType: string;
        name: string;
        type: string;
    }>;
    name?: string;
    outputs?: Array<{
        internalType: string;
        name: string;
        type: string;
    }>;
    stateMutability: 'view' | 'nonpayable' | 'payable' | 'pure';
    type: 'function' | 'constructor' | 'event' | 'fallback' | 'receive';
}

interface Contract {
    _id: string;
    name: string;
    contractId: string;
    creatorId: {
        _id: string;
        wallet: string;
    };
    abi: ContractABI[];
    bytecode: string;
    createdAt: string;
    updatedAt: string;
    __v: number;
}

interface ContractFunction {
    name: string;
    inputs: Array<{
        internalType: string;
        name: string;
        type: string;
    }>;
    outputs?: Array<{
        internalType: string;
        name: string;
        type: string;
    }>;
    stateMutability: 'view' | 'nonpayable' | 'payable' | 'pure';
    isReadOnly: boolean;
}

interface FunctionCallResult {
    success: boolean;
    data?: any;
    error?: string;
    transactionId?: string;
}

const SmartContract = () => {
    const { sdk, getClient, sendMessage, getMessages, setAccountMemo, connectAgent, checkUserProfile } = useHashinals();
    const { id: userId } = useUserStore();
    const { accountId, accountIdObj, isConnected } = useWalletStore();
    const [contracts, setContracts] = useState<Contract[]>([]);
    const [selectedContract, setSelectedContract] = useState<Contract | null>(null);
    const [functionInputs, setFunctionInputs] = useState<Record<string, string>>({});
    const [functionResults, setFunctionResults] = useState<Record<string, FunctionCallResult>>({});
    const [loading, setLoading] = useState<Record<string, boolean>>({});
    const [copied, setCopied] = useState<string>('');
    const [isLoading, setIsLoading] = useState(false);

    const fetchContracts = async () => {
        if (!userId || !accountId || !isConnected) {
            return;
        }

        try {
            setIsLoading(true);
            const response = await fetch(`/api/ai/smartcontract?userID=${userId}`, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Wallet ${accountId}`
                }
            });
            if (response.ok) {
                const data = await response.json();

                const sortedData = data.sort((a: any, b: any) => {
                    const dateA = new Date(a.createdAt);
                    const dateB = new Date(b.createdAt);
                    return dateB.getTime() - dateA.getTime();
                });

                setContracts(sortedData.map((contract: any) => ({
                    _id: contract._id.toString(),
                    name: contract.name,
                    contractId: contract.contractId,
                    creatorId: {
                        _id: contract.creatorId._id.toString(),
                        wallet: contract.creatorId.wallet
                    },
                    abi: contract.abi,
                    bytecode: contract.bytecode,
                    createdAt: contract.createdAt,
                    updatedAt: contract.updatedAt,
                    __v: contract.__v
                })));
            } else {
                const errorText = await response.text();
                console.log(`HTTP ${response.status}: ${errorText}`);
            }
        } catch (error) {
            console.log('Error fetching contracts:', error);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchContracts();
    }, [userId, accountId, isConnected]);

    // Parse contract functions from ABI
    const parseContractFunctions = (abi: ContractABI[]): ContractFunction[] => {
        return abi
            .filter((item: ContractABI) => item.type === 'function')
            .map((func: ContractABI) => ({
                name: func.name || '',
                inputs: func.inputs,
                outputs: func.outputs,
                stateMutability: func.stateMutability,
                isReadOnly: func.stateMutability === 'view' || func.stateMutability === 'pure'
            }));
    };

    // Handle function input change
    const handleInputChange = (functionName: string, inputName: string, value: string): void => {
        setFunctionInputs(prev => ({
            ...prev,
            [`${functionName}_${inputName}`]: value
        }));
    };

    // Get input value for function parameter
    const getInputValue = (functionName: string, inputName: string): string => {
        return functionInputs[`${functionName}_${inputName}`] || '';
    };

    // Copy to clipboard
    const copyToClipboard = (text: string, type: string): void => {
        navigator.clipboard.writeText(text);
        setCopied(type);
        setTimeout(() => setCopied(''), 2000);
    };

    // Extract function result
    const extractResult = (result: ContractFunctionResult, outputType: string, index: number = 0) => {
        try {
            switch (outputType.toLowerCase()) {
                case 'uint256':
                case 'uint':
                    const uint256Value = result.getUint256(index);
                    return uint256Value.toString(); // Convert BigNumber to string
                case 'uint8':
                    return result.getUint8(index).toString();
                case 'uint16':
                    return result.getUint16(index).toString();
                case 'uint32':
                    return result.getUint32(index).toString();
                case 'uint64':
                    const uint64Value = result.getUint64(index);
                    return uint64Value.toString(); // Convert Long to string
                case 'int256':
                case 'int':
                    const int256Value = result.getInt256(index);
                    return int256Value.toString(); // Convert BigNumber to string
                case 'int8':
                    return result.getInt8(index).toString();
                case 'int16':
                    return result.getInt16(index).toString();
                case 'int32':
                    return result.getInt32(index).toString();
                case 'int64':
                    const int64Value = result.getInt64(index);
                    return int64Value.toString(); // Convert Long to string
                case 'string':
                    return result.getString(index) || '';
                case 'bool':
                case 'boolean':
                    return result.getBool(index).toString();
                case 'address':
                    const addressValue = result.getAddress(index);
                    return addressValue || '';
                case 'bytes32':
                    const bytes32Value = result.getBytes32(index);
                    return bytes32Value || '';
                default:
                    console.warn(`Unknown output type: ${outputType}, trying to get as string`);
                    try {
                        return result.getString(index) || '';
                    } catch (e) {
                        try {
                            const uint256Value = result.getUint256(index);
                            return uint256Value.toString();
                        } catch (e2) {
                            return 'Unable to parse result';
                        }
                    }
            }
        } catch (error) {
            console.warn(`Error extracting result for type ${outputType} at index ${index}:`, error);
            return 'Error parsing result';
        }
    };

    // Call contract function
    const callContractFunction = async (
        contractId: string,
        functionName: string,
        inputs: Array<{ name: string; value: string, type: string }>,
        outputs: Array<{ name: string; type: string }> | undefined,
        isReadOnly: boolean
    ): Promise<void> => {
        setLoading(prev => ({ ...prev, [functionName]: true }));
        
        try {
            // Build parameters efficiently
            const parameters = buildContractParameters(inputs);
            
            // Create base transaction configuration
            const baseTransaction = new ContractExecuteTransaction()
                .setContractId(contractId)
                .setGas(1_000_000)
                .setMaxTransactionFee(new Hbar(3));
    
            // Set function with or without parameters
            if (inputs.length > 0) {
                baseTransaction.setFunction(functionName, parameters);
            } else {
                baseTransaction.setFunction(functionName);
            }

            if (!sdk || !accountIdObj) {
                toast.error('Please connect your wallet to use this feature.');
                return;
            }

            const signer = sdk.dAppConnector.getSigner(accountIdObj);

            if (!signer) {
                setFunctionResults(prev => ({
                    ...prev,
                    [functionName]: {
                        success: false,
                        data: 'No signer available',
                    }
                }));
                return;
            }
            
            const client = await getClient();
    
            // Execute transaction
            const frozen = await baseTransaction.freezeWithSigner(signer);
            const transactionResult = await frozen.executeWithSigner(signer);
            const record = await transactionResult.getRecord(client);
            const resultObj = record.contractFunctionResult;
    
            if (!resultObj) {
                setFunctionResults(prev => ({
                    ...prev,
                    [functionName]: {
                        success: false,
                        data: 'No result available',
                    }
                }));
                return;
            }
    
            // Process results
            const result = processContractResult(resultObj, outputs);
            
            setFunctionResults(prev => ({
                ...prev,
                [functionName]: {
                    success: true,
                    data: result,
                    ...(isReadOnly ? {} : { transactionId: transactionResult.transactionId.toString() })
                }
            }));
    
        } catch (error) {
            console.log("❌ Error executing contract function:", error);
            setFunctionResults(prev => ({
                ...prev,
                [functionName]: {
                    success: false,
                    error: error instanceof Error ? error.message : 'Unknown error'
                }
            }));
        } finally {
            setLoading(prev => ({ ...prev, [functionName]: false }));
        }
    };
    
    // Helper function to build contract parameters
    const buildContractParameters = (inputs: Array<{ name: string; value: string, type: string }>) => {
        const parameters = new ContractFunctionParameters();
        
        inputs.forEach(param => {
            const { value, type, name } = param;
            
            try {
                addParameterByType(parameters, value, type.toLowerCase());
            } catch (error) {
                console.warn(`Error adding parameter ${name} of type ${type}:`, error);
                // Fallback to string
                parameters.addString(value);
            }
        });
        
        return parameters;
    };
    
    // Helper function to add parameter by type
    const addParameterByType = (parameters: ContractFunctionParameters, value: string, type: string) => {
        const typeHandlers: Record<string, () => void> = {
            'bool': () => parameters.addBool(value.toLowerCase() === 'true'),
            'boolean': () => parameters.addBool(value.toLowerCase() === 'true'),
            'uint8': () => parameters.addUint8(parseInt(value)),
            'uint16': () => parameters.addUint16(parseInt(value)),
            'uint32': () => parameters.addUint32(parseInt(value)),
            'uint64': () => parameters.addUint64(parseInt(value)),
            'uint256': () => parameters.addUint256(parseInt(value)),
            'uint': () => parameters.addUint256(parseInt(value)),
            'int8': () => parameters.addInt8(parseInt(value)),
            'int16': () => parameters.addInt16(parseInt(value)),
            'int32': () => parameters.addInt32(parseInt(value)),
            'int64': () => parameters.addInt64(parseInt(value)),
            'int256': () => parameters.addInt256(parseInt(value)),
            'int': () => parameters.addInt256(parseInt(value)),
            'string': () => parameters.addString(value),
            'address': () => addAddressParameter(parameters, value),
            'bytes32': () => parameters.addBytes32(parseBytes(value)),
            'bytes': () => parameters.addBytes(parseBytes(value)),
        };
    
        const handler = typeHandlers[type];
        if (handler) {
            handler();
        } else {
            // Default fallback logic
            if (value === "true" || value === "false") {
                parameters.addBool(value === "true");
            } else if (!isNaN(Number(value)) && value.trim() !== "") {
                parameters.addUint256(parseInt(value));
            } else {
                parameters.addString(value);
            }
        }
    };
    
    // Helper function to handle address parameter
    const addAddressParameter = (parameters: ContractFunctionParameters, value: string) => {
        try {
            const accountId = AccountId.fromString(value);
            const ethereumAddress = accountId.toEvmAddress();
            const validEthereumAddress = ethereumAddress.startsWith('0x') ? ethereumAddress : `0x${ethereumAddress}`;
            parameters.addAddress(validEthereumAddress);
        } catch (e) {
            // If not a valid AccountId, try as direct address
            const validEthereumAddress = value.startsWith('0x') ? value : `0x${value}`;
            parameters.addAddress(validEthereumAddress);
        }
    };
    
    // Helper function to parse bytes
    const parseBytes = (value: string): Uint8Array => {
        // This is a simplified version - you might want to improve this based on your actual data format
        if (value.startsWith('0x')) {
            const hex = value.slice(2);
            const bytes = new Uint8Array(hex.length / 2);
            for (let i = 0; i < hex.length; i += 2) {
                bytes[i / 2] = parseInt(hex.substr(i, 2), 16);
            }
            return bytes;
        }
        return new Uint8Array([parseInt(value)]);
    };
    
    // Helper function to process contract results
    const processContractResult = (resultObj: any, outputs: Array<{ name: string; type: string }> | undefined) => {
        if (!outputs || outputs.length === 0) {
            // Default behavior - try uint256 first, then string
            try {
                const uint256Value = resultObj.getUint256(0);
                return uint256Value.toString();
            } catch (e) {
                try {
                    return resultObj.getString(0) || 'No result';
                } catch (e2) {
                    return 'No result available';
                }
            }
        }
    
        if (outputs.length === 1) {
            return extractResult(resultObj, outputs[0].type, 0);
        }
    
        return outputs.map((output, index) => ({
            name: output.name,
            type: output.type,
            value: extractResult(resultObj, output.type, index)
        }));
    };

    // Render function input field
    const renderFunctionInput = (func: ContractFunction, input: ContractFunction['inputs'][0]): JSX.Element => {
        const inputKey = `${func.name}_${input.name}`;
        
        return (
            <div key={input.name} className="space-y-2">
                <Label htmlFor={inputKey}>
                    {input.name} ({input.type})
                </Label>
                <Input
                    id={inputKey}
                    type={input.type.includes('uint') ? 'number' : 'text'}
                    placeholder={`Enter ${input.name}`}
                    value={getInputValue(func.name, input.name)}
                    onChange={(e) => handleInputChange(func.name, input.name, e.target.value)}
                    required
                />
            </div>
        );
    };

    // Validate function inputs
    const validateInputs = (func: ContractFunction): boolean => {
        for (const input of func.inputs) {
            const value = getInputValue(func.name, input.name);
            if (!value || value.trim() === '') {
                toast.error(`${input.name} is required`);
                return false;
            }
            
            if (input.type.includes('uint') && isNaN(Number(value))) {
                toast.error(`${input.name} must be a valid number`);
                return false;
            }
            
            if (input.type.includes('uint') && Number(value) < 0) {
                toast.error(`${input.name} must be a positive number`);
                return false;
            }
        }
        return true;
    };
    
    // Check if button is disabled
    const isButtonDisabled = (func: ContractFunction): boolean => {
        // Disable if loading
        if (loading[func.name]) return true;
        
        // Disable if any input is empty
        return func.inputs.some(input => {
            const value = getInputValue(func.name, input.name);
            return !value || value.trim() === '';
        });
    };

    const handleFunctionCall = (func: ContractFunction) => {
        // Double validation: check if all inputs are valid
        if (!validateInputs(func)) {
            return;
        }
        
        const inputs = func.inputs.map(input => ({
            name: input.name,
            value: getInputValue(func.name, input.name),
            type: input.type
        }));

        const ouputs = func.outputs?.map(output => ({
            name: output.name,
            type: output.type
        }))
        
        if (selectedContract) {
            callContractFunction(selectedContract.contractId, func.name, inputs, ouputs, func.isReadOnly);
        }
    };

    // Render function result
    const renderFunctionResult = (functionName: string): JSX.Element | null => {
        const result = functionResults[functionName];
        const normalizedFunctionName = functionName.toLocaleLowerCase();
        const durationFields = [
            'votingduration', 'voting_duration', 'duration', 'deadline', 'locktime', 'lock_time',
            'cooldown', 'cooldown_time', 'timeout', 'expiry', 'expiration', 'period'
        ];

        const formatDuration = (seconds: string | number): string => {
            const secondsNum = typeof seconds === 'string' ? parseInt(seconds) : seconds;
            
            if (isNaN(secondsNum) || secondsNum < 0) {
                return seconds.toString();
            }
            
            const days = Math.floor(secondsNum / 86400); // 86400 = 24 * 60 * 60
            const hours = Math.floor((secondsNum % 86400) / 3600); // 3600 = 60 * 60
            const minutes = Math.floor((secondsNum % 3600) / 60);
            const remainingSeconds = secondsNum % 60;
            
            const parts = [];
            if (days > 0) parts.push(`${days} day${days > 1 ? 's' : ''}`);
            if (hours > 0) parts.push(`${hours} hour${hours > 1 ? 's' : ''}`);
            if (minutes > 0) parts.push(`${minutes} minute${minutes > 1 ? 's' : ''}`);
            if (remainingSeconds > 0 || parts.length === 0) {
                parts.push(`${remainingSeconds} second${remainingSeconds > 1 ? 's' : ''}`);
            }
            
            return parts.join(', ');
        };

        if (!result) return null;
        
        const formatValue = (value: any, type?: string): string => {
            if (value === null || value === undefined) return 'null';
            if (typeof value === 'boolean') return value ? 'true' : 'false';
            if (typeof value === 'object' && value.toString) return value.toString();

            const functionHasDuration = durationFields.some(field => 
                normalizedFunctionName.includes(field) || 
                normalizedFunctionName.includes(field.replace('_', ''))
            );
            if (functionHasDuration) return formatDuration(value);
            return String(value);
        };
        
        return (
            <div className="grid w-full max-w-xl items-start gap-4">
                <Alert className={`mt-4 w-full ${result.success ? 'border-green-500' : 'border-red-500'}`}>
                    <div className="flex items-start gap-2 w-full">
                        {result.success ? (
                            <CheckCircle className="h-4 w-4 text-green-500 flex-shrink-0 mt-0.5" />
                        ) : (
                            <XCircle className="h-4 w-4 text-red-500 flex-shrink-0 mt-0.5" />
                        )}
                        <AlertDescription className="flex-1">
                            {result.success ? (
                                <div className="space-y-2 w-full">
                                    <div className="w-full">
                                        <div className="font-medium">Result:</div>
                                        <div className="mt-1 w-fit font-mono text-sm p-2 bg-gray-50 rounded border space-y-1">
                                            {Array.isArray(result.data) && result.data.length > 0 && typeof result.data[0] === 'object' && result.data[0]?.name !== undefined ? (
                                                result.data.map((item: any, index: number) => (
                                                    <div key={index} className="whitespace-nowrap flex gap-2">
                                                        <span className="font-semibold text-blue-600">{item.name}:</span>
                                                        <span className="text-gray-800">{formatValue(item.value, item.type)}</span>
                                                        {item.type && <span className="text-gray-500 text-xs">({item.type})</span>}
                                                    </div>
                                                ))
                                            ) : (
                                                <div className="whitespace-nowrap text-gray-800">
                                                    {formatValue(result.data)}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                    {result.transactionId && (
                                        <div className="w-full">
                                            <div className="font-medium">Transaction ID:</div>
                                            <div className="mt-1 w-fit p-2 bg-gray-50 rounded border space-y-1">
                                                <a
                                                    href={`https://hashscan.io/testnet/transaction/${result.transactionId}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="text-blue-600 hover:text-blue-800 underline font-mono text-sm"
                                                >
                                                    {result.transactionId}
                                                </a>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="w-full">
                                    <div className="font-medium text-red-600">Error:</div>
                                    <div className="mt-1 w-full text-red-600 break-words bg-red-50 p-2 rounded border">
                                        {result.error}
                                    </div>
                                </div>
                            )}
                        </AlertDescription>
                    </div>
                </Alert>
            </div>
        );
    };

    if (isLoading) {
        return (
            <div className="flex justify-center py-6">
                <RefreshCw className="h-10 w-10 animate-spin text-gray-600" />
            </div>
        );
    }

    if (contracts.length < 1) {
        return (
            <div className="w-full">
                <div className="container mx-auto p-6 space-y-6">
                    <div className="flex justify-between items-center">
                        <h1 className="text-3xl font-bold">My Smart Contracts</h1>
                        <div className='flex gap-2'>
                            <Badge variant="outline">Hedera Testnet</Badge>
                            <Button onClick={fetchContracts} disabled={isLoading} className='cursor-pointer'>
                                <RefreshCw className="h-4 w-4 mr-2" />
                                Refresh
                            </Button>
                        </div>
                    </div>
                    <div className="flex justify-center py-6">
                        <p className="text-gray-600">No contracts found</p>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="w-full">
        <div className="container mx-auto p-6 space-y-6">
            <div className="flex justify-between items-center">
                <h1 className="text-3xl font-bold">My Smart Contracts</h1>
                <div className='flex gap-2'>
                    <Badge variant="outline">Hedera Testnet</Badge>
                    <Button onClick={fetchContracts} disabled={isLoading} className='cursor-pointer'>
                        <RefreshCw className="h-4 w-4 mr-2" />
                        Refresh
                    </Button>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Contract List */}
                <div className="lg:col-span-1">
                    <Card>
                        <CardHeader>
                            <CardTitle>Deployed Contracts</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4 md:max-h-[900px] overflow-auto py-2">
                            {contracts.map((contract) => (
                                <Card
                                    key={contract._id}
                                    className={`cursor-pointer transition-all hover:shadow-md ${
                                        selectedContract?._id === contract._id ? 'ring-2 ring-black' : ''
                                    }`}
                                    onClick={() => {
                                        if (selectedContract?._id === contract._id) {
                                            setSelectedContract(null);
                                        } else {
                                            setSelectedContract(contract);
                                            setFunctionResults({});
                                        }
                                    }}
                                >
                                    <CardContent className="p-4">
                                        <div className="space-y-2">
                                            <div className="flex flex-col justify-between items-start 2xl:flex-row 2xl:items-center">
                                                <h3 className="font-semibold">{contract.name}</h3>
                                                <Badge variant="secondary" className="text-xs">
                                                    {contract.contractId}
                                                </Badge>
                                            </div>
                                            <div className="text-sm text-gray-500">
                                                Functions: {contract.abi.filter(item => item.type === 'function').length}
                                            </div>
                                            <div className="text-xs text-gray-400">
                                                Created: {format(new Date(contract.createdAt), "MMM d, yyyy")}
                                            </div>
                                        </div>
                                    </CardContent>
                                </Card>
                            ))}
                        </CardContent>
                    </Card>
                </div>

                {/* Contract Details */}
                <div className="lg:col-span-2">
                    {selectedContract ? (
                        <Card>
                            <CardHeader>
                                <div className="flex justify-between items-start">
                                    <div>
                                        <CardTitle className="flex items-center gap-2">
                                            {selectedContract.name}
                                            <Badge variant="outline">{selectedContract.contractId}</Badge>
                                        </CardTitle>
                                        <p className="text-sm text-gray-500 mt-1">
                                            Deployed on {format(new Date(selectedContract.createdAt), "MMM d, yyyy h:mm a")}
                                        </p>
                                    </div>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => {
                                            copyToClipboard(selectedContract.contractId, 'contractId');
                                            toast.success('Contract ID copied to clipboard');
                                        }}
                                        className='cursor-pointer'
                                    >
                                        {copied === 'contractId' ? (
                                            <CheckCircle className="h-4 w-4 text-green-500" />
                                        ) : (
                                            <Copy className="h-4 w-4" />
                                        )}
                                    </Button>
                                </div>
                            </CardHeader>
                            <CardContent>
                                <Tabs defaultValue="functions" className="w-full">
                                    <TabsList className="grid w-full grid-cols-2">
                                        <TabsTrigger value="functions" className='cursor-pointer'>Functions</TabsTrigger>
                                        <TabsTrigger value="details" className='cursor-pointer'>Details</TabsTrigger>
                                    </TabsList>
                                    
                                    <TabsContent value="functions" className="space-y-4">
                                        {parseContractFunctions(selectedContract.abi).map((func) => (
                                            <Card key={func.name}>
                                                <CardHeader>
                                                    <div className="flex justify-between items-center">
                                                        <CardTitle className="text-lg flex items-center gap-2">
                                                            {func.isReadOnly ? <Eye className="h-4 w-4" /> : <Edit className="h-4 w-4" />}
                                                            {func.name}
                                                        </CardTitle>
                                                        <Badge variant={func.isReadOnly ? 'secondary' : 'default'}>
                                                            {func.stateMutability}
                                                        </Badge>
                                                    </div>
                                                </CardHeader>
                                                <CardContent className="space-y-4 w-full">
                                                    {func.inputs.length > 0 && (
                                                        <div className="space-y-3">
                                                            <Label className="text-sm font-medium">Parameters:</Label>
                                                            {func.inputs.map((input) => renderFunctionInput(func, input))}
                                                        </div>
                                                    )}
                                                    
                                                    <Button
                                                        onClick={() => handleFunctionCall(func)}
                                                        disabled={isButtonDisabled(func)}
                                                        className="w-full cursor-pointer"
                                                    >
                                                        {loading[func.name] ? (
                                                            <>
                                                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                                                {func.isReadOnly ? 'Reading...' : 'Executing...'}
                                                            </>
                                                        ) : (
                                                            <>
                                                                <Play className="mr-2 h-4 w-4" />
                                                                {func.isReadOnly ? 'Read' : 'Execute'}
                                                            </>
                                                        )}
                                                    </Button>
                                                    
                                                    {renderFunctionResult(func.name)}
                                                </CardContent>
                                            </Card>
                                        ))}
                                    </TabsContent>
                                    
                                    <TabsContent value="details" className="space-y-4">
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <Card>
                                                <CardHeader>
                                                    <CardTitle className="text-sm">Contract Information</CardTitle>
                                                </CardHeader>
                                                <CardContent className="space-y-2 text-sm">
                                                    <div><strong>Name:</strong> {selectedContract.name}</div>
                                                    <div>
                                                        <strong>Contract ID: </strong>
                                                        <a href={`https://hashscan.io/testnet/contract/${selectedContract.contractId}`} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline">{selectedContract.contractId}</a>
                                                    </div>
                                                    <div><strong>Creator ID:</strong> {selectedContract.creatorId.wallet}</div>
                                                    <div><strong>Functions:</strong> {selectedContract.abi.filter(item => item.type === 'function').length}</div>
                                                </CardContent>
                                            </Card>
                                            
                                            <Card>
                                                <CardHeader>
                                                    <CardTitle className="text-sm">Deployment Details</CardTitle>
                                                </CardHeader>
                                                <CardContent className="space-y-2 text-sm">
                                                    <div><strong>Created:</strong> {format(new Date(selectedContract.createdAt), "MMM d, yyyy h:mm a")}</div>
                                                    <div><strong>Updated:</strong> {format(new Date(selectedContract.updatedAt), "MMM d, yyyy h:mm a")}</div>
                                                    <div><strong>Version:</strong> {selectedContract.__v + 1 || 'N/A'}</div>
                                                </CardContent>
                                            </Card>
                                        </div>
                                        
                                        <Card>
                                            <CardHeader>
                                                <CardTitle className="text-sm">ABI</CardTitle>
                                            </CardHeader>
                                            <CardContent>
                                                <pre className="text-xs bg-gray-50 p-3 rounded overflow-x-auto">
                                                    {JSON.stringify(selectedContract.abi, null, 2)}
                                                </pre>
                                            </CardContent>
                                        </Card>
                                    </TabsContent>
                                </Tabs>
                            </CardContent>
                        </Card>
                    ) : (
                        <Card>
                            <CardContent className="flex items-center justify-center h-64">
                                <div className="text-center text-gray-500">
                                    <Eye className="h-12 w-12 mx-auto mb-4 opacity-50" />
                                    <p>Select a contract to view details and interact with its functions</p>
                                </div>
                            </CardContent>
                        </Card>
                    )}
                </div>
            </div>
        </div>
        </div>
    );
};

export default SmartContract;