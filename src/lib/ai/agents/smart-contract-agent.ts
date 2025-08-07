/* eslint-disable @typescript-eslint/no-unused-vars */
// smart-contract-agent.ts
import Contract, { IContract } from "@/app/(models)/contract";
import { singleton } from "@/lib/singleton";
import { DEFAULT_DAO_TEMPLATE } from "@/types/default-dao-template";
import { AccountId } from "@hashgraph/sdk";
import { format } from "date-fns";

// Define types for function arguments
interface DeployDAOArgs {
    contractName: string;
    solidityCode: string;
    constructorArgs?: string[];
    quorumPercentage?: number;
    votingDuration?: number;
}

interface GetTemplateArgs {
    templateType: "dao" | "token" | "multisig" | "custom";
    customization?: {
        quorumPercentage?: number;
        votingDuration?: number;
    };
}

// Define type for the smart contract response
interface SmartContractResponse {
    text: string;
    functionName?: string;
    functionArgs?: DeployDAOArgs | GetTemplateArgs;
    contractId?: string;
    transactionHash?: string;
    template?: string;
    explanationTextSmartContract?: string;
    intent?: string;
}

// SmartContractAgent class using direct HTTP requests to Gemini API
export class SmartContractAgent {
    private apiKey: string;
    private accountId: string;
    private baseURL: string = "https://generativelanguage.googleapis.com/v1beta";

    constructor(apiKey: string, accountId: string) {
        if (!apiKey || apiKey.trim() === '') {
            throw new Error('Gemini API key is required for Smart Contract Agent');
        }
        this.apiKey = apiKey.trim();
        if (!accountId || accountId.trim() === '') {
            throw new Error('Hedera account ID is required for Smart Contract Agent');
        }
        this.accountId = accountId.trim();
    }

    private async callGeminiAPI(message: string): Promise<any> {
        const url = `${this.baseURL}/models/gemini-2.0-flash:generateContent?key=${this.apiKey}`;
        
        const requestBody = {
            contents: [{
                parts: [{
                    text: `${message}

                    Please analyze this message and determine if it's a smart contract deployment request, a smart contract template request, explaining a smart contract or a custom Solidity code request. If it is, respond with JSON in this format:
                    {
                        "action": "deploy_dao" | "get_template" | "deploy_custom" | "explain_contract",
                        "contractName": "contract_name_here",
                        "solidityCode": "solidity_code_here_or_empty_if_template_needed",
                        "constructorArgs": ["arg1", "arg2"] (optional),
                        "quorumPercentage": 55 (optional, for DAO contracts, default is 55),
                        "votingDuration": 3 (optional, in days for DAO contracts, default is 3),
                        "templateType": "dao" | "token" | "multisig" (for get_template action),
                        "explainSmartContract": "contract_id" | "contract_name" (for explain_contract action)
                    }

                    Examples of smart contract requests:
                    - "Deploy a DAO contract"
                    - "Create a DAO smart contract"
                    - "Deploy this solidity code: [solidity code]"
                    - "I need a DAO template"
                    - "Deploy a DAO with 60% quorum and 5 days voting period"
                    - "Create a DAO contract"
                    - "Explain this smart contract: [contract id or name]"

                    If it's not a smart contract request, just provide a helpful response about smart contracts.`
                }]
            }],
            systemInstruction: {
                parts: [{
                    text: `You are a helpful assistant for HederaFlow smart contract deployment system. You can help users deploy DAO contracts, get templates, and manage smart contracts on Hedera.
                    
                    When a user asks to deploy a DAO contract:
                    1. If they don't provide Solidity code, use the default DAO template
                    2. Extract quorum percentage (default 55%) and voting duration (default 3 days)
                    3. Respond with JSON format for deploy_dao action
                    4. Provide friendly confirmation about deployment
                    
                    When a user asks for a template:
                    1. Determine the template type (dao, token, multisig)
                    2. Respond with JSON format for get_template action
                    3. Provide the appropriate template code
                    
                    When a user provides custom Solidity code:
                    1. Extract the contract name and code
                    2. Respond with JSON format for deploy_custom action
                    3. Validate the code structure if possible

                    When a user asks to explain a smart contract:
                    1. Extract the contract id or name
                    2. Respond with JSON format for explain_contract action
                    3. Provide a summary of the contract

                    Always be helpful, concise, and focused on the user's smart contract needs.
                    
                    Important note: DO NOT actually execute any blockchain transactions directly. The deployment functions 
                    only prepare the transaction for the user to sign themselves later, and the explain_contract function only returns a helpful summary.
                    
                    Note: Initial admins will be automatically set to the provided accountId.
                    `
                }]
            },
            generationConfig: {
                temperature: 0.1,
                topK: 1,
                topP: 1,
                maxOutputTokens: 2048,
            }
        };

        try {
            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(requestBody),
            });

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`HTTP error! status: ${response.status}, message: ${errorText}`);
            }

            const data = await response.json();
            return data;
        } catch (error) {
            console.error('Error calling Gemini API:', error);
            throw error;
        }
    }

    // Call Gemini Explanation API
    private async callGeminiExplanationAPI(message: string): Promise<any> {
        const url = `${this.baseURL}/models/gemini-2.0-flash:generateContent?key=${this.apiKey}`;
        
        const requestBody = {
            contents: [{
                parts: [{
                    text: message
                }]
            }],
            systemInstruction: {
                parts: [{
                    text: `You are a smart contract analysis expert. Your job is to analyze smart contracts and provide comprehensive, detailed explanations in markdown format.
        
                        When analyzing a contract:
                        1. Focus on functionality, security, and usability
                        2. Explain technical concepts in accessible language
                        3. Identify key functions, events, and state variables
                        4. Point out security considerations and best practices
                        5. Provide integration guidance for developers
                        6. Use clear markdown formatting with headers and bullet points without tripple backticks
                        7. Provide a clear and concise summary of the contract
                        8. If you provide a code example, explain how it works in the context of the contract, please include what code is being explained, and add triple backticks for code blocks except for markdown code blocks
                        
                        When explaining a contract:
                        1. Focus on functionality, security, and usability
                        2. Explain technical concepts in accessible language
                        3. Identify key functions, events, and state variables
                        4. Point out security considerations and best practices
                        5. Provide integration guidance for developers
                        6. Use clear markdown formatting with headers and bullet points without tripple backticks
                        7. Provide a clear and concise summary of the contract
                        8. If you provide a code example, explain how it works in the context of the contract, please include what code is being explained, and add triple backticks for code blocks except for markdown code blocks
                        
                        DO NOT respond with JSON. Provide a detailed, well-formatted markdown explanation that helps users understand the contract thoroughly.
                        
                        Be thorough, accurate, and helpful in your analysis.
                    `
                }]
            },
            generationConfig: {
                temperature: 0.3,
                topK: 40,
                topP: 0.95,
                maxOutputTokens: 4096, // Increased for detailed explanations
            }
        };
    
        try {
            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(requestBody),
            });
    
            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`HTTP error! status: ${response.status}, message: ${errorText}`);
            }
    
            const data = await response.json();
            return data;
        } catch (error) {
            console.error('Error calling Gemini Explanation API:', error);
            throw error;
        }
    }

    // Extract JSON from Gemini response
    private extractGeminiResponse(rawText: string) {
        let explanationText = "";
        let parsedJson: Record<string, any> | null = null;
    
        // Look for ```json``` blocks
        const blockMatch = rawText.match(/```json\s*([\s\S]*?)```/);
        
        if (blockMatch) {
            const jsonContent = blockMatch[1].trim();
            
            // Split text before and after the JSON block
            const fullMatch = blockMatch[0]; // Full ```json...``` block
            const beforeBlock = rawText.substring(0, rawText.indexOf(fullMatch)).trim();
            const afterBlock = rawText.substring(rawText.indexOf(fullMatch) + fullMatch.length).trim();
            
            // Combine text before and after JSON block as explanationText
            const textParts = [beforeBlock, afterBlock].filter(part => part.length > 0);
            explanationText = textParts.join(" ");
            
            // Parse JSON
            try {
                parsedJson = JSON.parse(jsonContent);
            } catch (err) {
                console.warn("⚠️ JSON parsing failed:", err);
            }
        } else {
            // If no ```json``` block found, try to find JSON directly in text
            try {
                // Look for JSON pattern with regex
                const jsonMatch = rawText.match(/\{[\s\S]*\}/);
                if (jsonMatch) {
                    const jsonText = jsonMatch[0];
                    parsedJson = JSON.parse(jsonText);
                    
                    // Take text before and after JSON as explanationText
                    const beforeJson = rawText.substring(0, rawText.indexOf(jsonText)).trim();
                    const afterJson = rawText.substring(rawText.indexOf(jsonText) + jsonText.length).trim();
                    const textParts = [beforeJson, afterJson].filter(part => part.length > 0);
                    explanationText = textParts.join(" ");
                } else {
                    // No JSON found, entire text is explanationText
                    explanationText = rawText.trim();
                }
            } catch (err) {
                // If parsing fails, entire text is explanationText
                explanationText = rawText.trim();
            }
        }
    
        return {
            explanationText,
            parsedJson
        };
    }

    // Customize smart contract template
    private customizeTemplate(template: string, accountId: string, customization?: {
        quorumPercentage?: number;
        votingDuration?: number;
    }): string {
        let customizedTemplate = template;
        
        // Set quorum percentage (default 55%)
        const quorumPercentage = customization?.quorumPercentage || 55;
        customizedTemplate = customizedTemplate.replace(
            'uint public requiredQuorumPct = 55;',
            `uint public requiredQuorumPct = ${quorumPercentage};`
        );
        
        // Set voting duration (default 3 days)
        const votingDuration = customization?.votingDuration || 3;
        customizedTemplate = customizedTemplate.replace(
            'uint public constant VOTING_DURATION = 3 days;',
            `uint public constant VOTING_DURATION = ${votingDuration} days;`
        );
        
        // Replace the hardcoded admin address with the provided accountId
        try {
            const Id = AccountId.fromString(accountId);
            const ethereumAddress = Id.toEvmAddress();
            const validEthereumAddress = ethereumAddress.startsWith('0x') ? ethereumAddress : `0x${ethereumAddress}`;
            customizedTemplate = customizedTemplate.replace(
                'address admin = address(0x1234567890abcdef1234567890abcdef12345678);',
                `address admin = address(${validEthereumAddress});`
            );
        } catch (error) {
            console.error('Error converting Hedera address to Ethereum address:', error);
            // Fallback: use the accountId as comment
            customizedTemplate = customizedTemplate.replace(
                'address admin = address(0x1234567890abcdef1234567890abcdef12345678);',
                `address admin = address(0x1234567890abcdef1234567890abcdef12345678); // AccountId: ${accountId}`
            );
        }
        
        return customizedTemplate;
    }

    // Get smart contract from database
    async getContractByNameOrId(userId: string, explainSmartContract: string): Promise<IContract | null> {
        if (!explainSmartContract) {
            return null;
        }
        
        const query = { 
            creatorId: userId,
            ...(explainSmartContract.startsWith('0.0.') 
                ? { contractId: explainSmartContract }
                : { name: explainSmartContract }
            )
        };
        
        const result = await Contract.findOne(query);
        return result;
    }

    // Explain smart contract
    async explainContract(contract: IContract): Promise<string> {
        try {
            // Extract ABI and bytecode from the contract
            const abi = contract.abi || [];
            const bytecode = contract.bytecode || '';
            const contractName = contract.name || 'Unknown Contract';
            const contractId = contract.contractId || 'Not deployed';
    
            // Prepare the analysis prompt for Gemini - Modified to NOT expect JSON response
            const analysisPrompt = `
                Please analyze this smart contract and provide a comprehensive explanation:
                
                Contract Name: ${contractName}
                Contract ID: ${contractId}
                
                ABI (Application Binary Interface):
                ${JSON.stringify(abi, null, 2)}
                
                Bytecode: ${bytecode.substring(0, 500)}... (truncated for analysis)
                
                Please provide a detailed analysis including:
                
                1. **Contract Overview**: What is the purpose of this contract?
                2. **Key Functions**: List and explain the main functions available
                3. **State Variables**: Identify important state variables and their purposes
                4. **Events**: Explain what events are emitted and when
                5. **Access Control**: Identify any access control mechanisms (onlyOwner, modifiers, etc.)
                6. **Security Considerations**: Point out any potential security concerns or good practices
                7. **Gas Considerations**: Mention any functions that might be gas-intensive
                8. **Integration Guide**: How would other contracts or dApps interact with this contract?
                
                Format your response in clear, readable sections with appropriate headings.
                Make it understandable for both technical and non-technical users.
                
                IMPORTANT: Please respond with a detailed explanation in markdown format, NOT JSON. This is for contract analysis, not intent detection.
            `;
    
            // Call Gemini API specifically for contract explanation (not intent detection)
            const response = await this.callGeminiExplanationAPI(analysisPrompt);
    
            if (response.candidates && response.candidates.length > 0) {
                const candidate = response.candidates[0];
                const explanationText = candidate.content.parts[0].text;
    
                // Add some additional metadata to the explanation with PROPER markdown formatting
                const fullExplanation = `# Smart Contract Analysis Report
    
                - Contract Name: ${contractName}
                - Contract ID: ${contractId}
                - Analysis Date: ${format(new Date(), "MMM d, yyyy h:mm a")}
                
                
                ${explanationText}
                

                ## Technical Details
                
                - ABI Functions Count: ${abi.length}
                - Bytecode Size: ${bytecode.length} characters
                - Deployment Status: ${contractId !== 'Not deployed' ? 'Deployed' : 'Not deployed'}
                
                **This analysis was generated using AI and should be verified by a smart contract security expert for production use.**`;
    
                return fullExplanation;
            }
    
            // Fallback explanation if Gemini API fails
            return this.generateFallbackExplanation(contract);
    
        } catch (error) {
            console.log('Error in explainContract:', error);
            
            // Return fallback explanation on error
            return this.generateFallbackExplanation(contract);
        }
    }

    // Generate fallback explanation
    private generateFallbackExplanation(contract: IContract): string {
        const abi = contract.abi || [];
        const contractName = contract.name || 'Unknown Contract';
        const contractId = contract.contractId || 'Not deployed';
    
        // Extract functions from ABI
        const functions = abi.filter((item: any) => item.type === 'function');
        const events = abi.filter((item: any) => item.type === 'event');
        const constructor = abi.find((item: any) => item.type === 'constructor');
    
        let explanation = `## Smart Contract Analysis Report

        - Contract Name: ${contractName}  
        - Contract ID: ${contractId}  
        - Analysis Date: ${format(new Date(), "MMM d, yyyy h:mm a")}
        
        ## Basic Contract Information
        
        This smart contract contains:
        - ${functions.length} functions
        - ${events.length} events
        - ${constructor ? '1 constructor' : 'No constructor defined'}
        
        ## Functions Overview
        `;
    
        // List all functions
        if (functions.length > 0) {
            functions.forEach((func: any, index: number) => {
                const inputs = func.inputs?.map((input: any) => `${input.type} ${input.name}`).join(', ') || '';
                const outputs = func.outputs?.map((output: any) => output.type).join(', ') || 'void';
                
                explanation += `
                    ### ${index + 1}. ${func.name}
                    - Inputs: ${inputs || 'None'}
                    - Returns: ${outputs}
                    - State Mutability: ${func.stateMutability || 'Not specified'}
                `;
            });
        } else {
            explanation += "No functions found in the ABI.";
        }
        
        // List events
        if (events.length > 0) {
            explanation += `


                ## Events

            `;

            events.forEach((event: any, index: number) => {
                const inputs = event.inputs?.map((input: any) => 
                    `${input.type} ${input.name}${input.indexed ? ' (indexed)' : ''}`
                ).join(', ') || '';
                
                explanation += `
                    ### ${index + 1}. ${event.name}
                    - Parameters: ${inputs || 'None'}
                    `;
            });
        }
        
        explanation += `
            

            ## Technical Details
            
            - Bytecode Size: ${contract.bytecode?.length || 0} characters
            - Deployment Status: ${contractId !== 'Not deployed' ? 'Deployed' : 'Not deployed'}
            
            **This is a basic analysis. For detailed security and functionality analysis, please use the AI-powered explanation when available.**
        `;
    
        return explanation;
    }

    // Process user messages and handle smart contract deployment intent detection
    async processMessage(message: string, accountId: string, userId: string): Promise<SmartContractResponse> {
        try {
            // Ensure accountId exists in the system
            if (!accountId) {
                return { 
                    text: "I couldn't verify your accountId. Please connect your wallet to deploy smart contracts."
                };
            }

            console.log(`Processing smart contract message: "${message}" for account: ${accountId}`);

            // Call Gemini API with retry logic
            const maxRetries = 3;
            let lastError: Error | null = null;

            for (let attempt = 1; attempt <= maxRetries; attempt++) {
                try {
                    const response = await this.callGeminiAPI(message);
                    
                    if (response.candidates && response.candidates.length > 0) {
                        const candidate = response.candidates[0];
                        const text = candidate.content.parts[0].text;
                        
                        console.log(`Gemini API response: ${text}`);
                        
                        // Try to extract JSON from the response
                        try {
                            const { explanationText, parsedJson: actionData } = this.extractGeminiResponse(text);

                            console.log('Explanation text:', explanationText);
                            console.log('Action data:', actionData);

                            if (actionData) {
                                // Handle deploy_dao action
                                if (actionData.action === "deploy_dao") {
                                    let solidityCode = actionData.solidityCode;
                                    
                                    // Set default values
                                    const quorumPercentage = actionData.quorumPercentage || 55;
                                    const votingDuration = actionData.votingDuration || 3;
                                    
                                    // If no solidity code provided, use default template
                                    if (!solidityCode || solidityCode.trim() === '') {
                                        solidityCode = this.customizeTemplate(DEFAULT_DAO_TEMPLATE, accountId, {
                                            quorumPercentage,
                                            votingDuration
                                        });
                                    }
                                    
                                    const deployArgs: DeployDAOArgs = {
                                        contractName: actionData.contractName || "SimpleDAO",
                                        solidityCode: solidityCode,
                                        constructorArgs: actionData.constructorArgs || [],
                                        quorumPercentage,
                                        votingDuration
                                    };
                                    
                                    return {
                                        text: explanationText || `I'll prepare a DAO contract deployment with ${quorumPercentage}% quorum and ${votingDuration} days voting duration. The contract will have two initial admins: the deployer (msg.sender) and your account (${accountId}). Please review and confirm the deployment.`,
                                        functionName: "deploy_dao",
                                        functionArgs: deployArgs,
                                        intent: 'deploy'
                                    };
                                }

                                // Handle get_template action
                                else if (actionData.action === "get_template") {
                                    const quorumPercentage = actionData.quorumPercentage || 55;
                                    const votingDuration = actionData.votingDuration || 3;

                                    const templateArgs: GetTemplateArgs = {
                                        templateType: actionData.templateType || "dao",
                                        customization: {
                                            quorumPercentage,
                                            votingDuration
                                        }
                                    };

                                    let template = "";
                                    switch (templateArgs.templateType) {
                                        case "dao":
                                            template = this.customizeTemplate(DEFAULT_DAO_TEMPLATE, accountId, templateArgs.customization);
                                            break;
                                        case "token":
                                            template = "// Token contract template coming soon";
                                            break;
                                        case "multisig":
                                            template = "// Multisig contract template coming soon";
                                            break;
                                        default:
                                            template = this.customizeTemplate(DEFAULT_DAO_TEMPLATE, accountId, templateArgs.customization);
                                    }
                                    
                                    return {
                                        text: explanationText || `Here's the ${templateArgs.templateType} template with ${quorumPercentage}% quorum and ${votingDuration} days voting duration. Initial admins will be the deployer and your account (${accountId}):`,
                                        functionName: "get_template",
                                        functionArgs: templateArgs,
                                        template: template,
                                        intent: 'template'
                                    };
                                }

                                // Handle deploy_custom action
                                else if (actionData.action === "deploy_custom") {
                                    const deployArgs: DeployDAOArgs = {
                                        contractName: actionData.contractName || "CustomContract",
                                        solidityCode: actionData.solidityCode,
                                        constructorArgs: actionData.constructorArgs || []
                                    };
                                    
                                    return {
                                        text: explanationText || `I'll prepare your custom contract deployment. Please review and confirm the deployment.`,
                                        functionName: "deploy_custom",
                                        functionArgs: deployArgs,
                                        intent: 'deploy'
                                    };
                                }

                                // Handle explain_contract action
                                else if (actionData.action === "explain_contract") {
                                    const contractIdentifier = actionData.explainSmartContract;
                                    // Check if contractName or contractId is provided
                                    if (!contractIdentifier) {
                                        return {
                                            text: "I'm sorry, I need either a contract name or contract id to explain.",
                                            intent: 'general'
                                        };
                                    }

                                    // Check if contractName or contractId is on the database
                                    const contract = await this.getContractByNameOrId(userId, contractIdentifier);
                                    if (!contract) {
                                        return {
                                            text: "I'm sorry, I could not find a contract with the provided name or id.",
                                            intent: 'general'
                                        };
                                    }

                                    // Generate the explanation text
                                    const explanationTextSmartContract = await this.explainContract(contract);

                                    return {
                                        text: explanationText || "I'll explain the contract in detail.",
                                        functionName: "explain_contract",
                                        explanationTextSmartContract: explanationTextSmartContract,
                                        intent: 'explain_contract'
                                    };
                                }
                            }
                        } catch (parseError) {
                            console.log("Could not parse JSON from response, treating as general response");
                        }
                        
                        // If no JSON found or parsing failed, return the text response
                        return { 
                            text: text || "I understand you want to work with smart contracts. Could you please specify if you want to deploy a DAO contract or get a template?",
                            intent: 'general'
                        };
                    }
                    
                    return { 
                        text: "I'm having trouble processing your request. Please try again.",
                        intent: 'general'
                    };
                    
                } catch (error) {
                    lastError = error instanceof Error ? error : new Error('Unknown error');
                    console.error(`Smart contract processing attempt ${attempt} failed:`, lastError);
                    
                    // If it's the last attempt, break out of the loop
                    if (attempt === maxRetries) {
                        break;
                    }
                    
                    // Wait before retrying (exponential backoff)
                    await new Promise(resolve => setTimeout(resolve, Math.pow(2, attempt) * 1000));
                }
            }

            // If all retries failed, return appropriate error message
            console.error("All smart contract processing attempts failed:", lastError);
            return {
                text: "I'm having trouble processing your smart contract request. Please try again or try phrasing your request differently.",
                intent: 'general'
            };

        } catch (error) {
            console.error("Error processing smart contract message:", error);
            return {
                text: "I'm having trouble processing your request. Please try again or try phrasing your request differently.",
                intent: 'general'
            };
        }
    }
}

// Export singleton instance
export const smartContractAgent = (apiKey: string, accountId: string) => 
    singleton<SmartContractAgent>("smartContractAgent", () => {
        if (!apiKey || apiKey.trim() === '') {
            throw new Error('Gemini API key is required for Smart Contract Agent');
        }

        if (!accountId || accountId.trim() === '') {
            throw new Error('Account ID is required for Smart Contract Agent');
        }
        
        try {
            return new SmartContractAgent(apiKey, accountId);
        } catch (error) {
            console.error('Failed to initialize Smart Contract Agent:', error);
            throw new Error('Failed to initialize Smart Contract Agent');
        }
    });