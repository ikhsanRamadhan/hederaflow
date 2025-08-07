/* eslint-disable @typescript-eslint/no-unused-vars */
"use client";
import { useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
    ChevronsDown,
    ChevronsUp,
    User,
    FileText,
    ExternalLink,
    Copy,
    Check,
    Code,
} from "lucide-react";
import { RiRobot2Line } from "react-icons/ri";
import { cn } from "@/lib/utils";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkRehype from "remark-rehype";
import { differenceInHours, format, formatDistanceToNow } from "date-fns";
import "highlight.js/styles/github-dark.css";

interface MessageAction {
    label: string;
    href?: string;
    onClick?: () => void;
    isPrimary?: boolean;
    icon?: React.ReactNode;
    iconName?: string;
}

interface AssistantMessageProps {
    role: "user" | "assistant";
    content: string;
    actions?: MessageAction[];
    timestamp?: Date;
    className?: string;
}

// Enhanced Code Block Component with better styling
const CodeBlock = ({ code, language }: { code: string; language: string }) => {
    const [copied, setCopied] = useState(false);
    
    const copyToClipboard = async () => {
        try {
            await navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch (err) {
            console.error('Failed to copy:', err);
        }
    };
    
    // Language display mapping
    const languageDisplay: { [key: string]: string } = {
        'javascript': 'JavaScript',
        'typescript': 'TypeScript',
        'jsx': 'JSX',
        'tsx': 'TSX',
        'solidity': 'Solidity',
        'html': 'HTML',
        'css': 'CSS',
        'json': 'JSON',
        'python': 'Python',
        'java': 'Java',
        'cpp': 'C++',
        'c': 'C',
        'markdown': 'Markdown',
        'yaml': 'YAML',
        'xml': 'XML',
        'sql': 'SQL',
        'bash': 'Bash',
        'shell': 'Shell',
        'text': 'Text'
    };
    
    return (
        <div className="relative group my-6 rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700 shadow-sm bg-white dark:bg-gray-900">
            {/* Header */}
            <div className="flex items-center justify-between bg-gray-50 dark:bg-gray-800 px-4 py-3 border-b border-gray-200 dark:border-gray-700">
                <div className="flex items-center gap-2">
                    <Code className="w-4 h-4 text-gray-600 dark:text-gray-400" />
                    <span className="text-sm font-medium text-gray-800 dark:text-gray-200">
                        {languageDisplay[language] || language || 'Code'}
                    </span>
                </div>
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={copyToClipboard}
                    className="opacity-0 group-hover:opacity-100 transition-all duration-200 h-8 w-8 p-0 hover:bg-gray-200 dark:hover:bg-gray-700 cursor-pointer"
                    title="Copy code"
                >
                    {copied ? 
                        <Check className="w-4 h-4 text-green-600 dark:text-green-400" /> : 
                        <Copy className="w-4 h-4 text-gray-600 dark:text-gray-400" />
                    }
                </Button>
            </div>
            
            {/* Code Content */}
            <div className="relative">
                <pre className="overflow-x-auto p-4 text-sm font-mono leading-relaxed bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100">
                    <code className="block whitespace-pre">{code}</code>
                </pre>
            </div>
        </div>
    );
};

// Helper function to extract text content from React children
const getTextContent = (children: any): string => {
    if (typeof children === 'string') {
        return children;
    }
    
    if (Array.isArray(children)) {
        return children.map(getTextContent).join('');
    }
    
    if (children && typeof children === 'object' && children.props) {
        return getTextContent(children.props.children);
    }
    
    return String(children || '');
};

// Helper function to preprocess the content
const preprocessContent = (content: string): string => {
    // Remove leading and trailing single quotes
    let processedContent = content
        .replace(/\\n/g, '\n')
        .replace(/'\s*\+\s*\n\s*'/g, '')
        .replace(/^'\s*/, '')
        .replace(/\s*'$/, '')
        .trim();
    
    // Ensure proper template literal syntax
    processedContent = processedContent
        .replace(/\$\{([^}]+)\}\./g, '${$1}.')
        .replace(/([^`])\$\{/g, '$1${')
        .replace(/\}\s*([A-Z])/g, '}. $1');
    
    // Detect and wrap code blocks that aren't properly formatted
    // Look for code patterns (starting with common programming keywords or symbols)
    const codePatterns = [
        /^\/\/[^\n]*\npragma solidity[\s\S]*?^}/m,  // Solidity contracts
        /^pragma solidity[\s\S]*?contract[\s\S]*?}/m,  // More specific Solidity patterns
        /^contract\s+\w+[\s\S]*?}/m,  // Contract definitions
        /^(import|export|const|let|var|function|class|interface)\s+[\s\S]*?$/m,  // JavaScript/TypeScript
        /^(def|class|import)\s+[\s\S]*?$/m,  // Python
        /^(public|private|class|interface|package)\s+[\s\S]*?$/m,  // Java/C#
        /^(<\?php|<?=)[\s\S]*?\?>$/m,  // PHP
        /^(#include|int main|void)\s+[\s\S]*?$/m  // C/C++
    ];
    
    // Check if content contains code patterns and isn't already wrapped in code blocks
    const isReportContent = processedContent.includes('Contract Name:') || 
                            processedContent.includes('Analysis Date:') ||
                            processedContent.includes('Analysis Report') ||
                            processedContent.includes('Contract ID:') ||
                            processedContent.match(/^##?\s*Smart Contract/m) ||
                            processedContent.match(/^##?\s*Security/m) ||
                            processedContent.match(/^##?\s*Audit/m) ||
                            processedContent.match(/Contract Name:/m) ||
                            processedContent.match(/Analysis Date:/m);

    // Check if content contains code patterns and isn't already wrapped in code blocks
    let hasCodePattern = false;
    if (!isReportContent) {
        for (const pattern of codePatterns) {
            if (pattern.test(processedContent) && !processedContent.includes('```')) {
                hasCodePattern = true;
                break;
            }
        }
    }

    // If it looks like code but isn't wrapped, try to detect the language and wrap it
    if (hasCodePattern && !processedContent.includes('```')) {
        let language = '';
        
        if (processedContent.includes('pragma solidity') || processedContent.includes('contract ')) {
            language = 'solidity';
        } else if (processedContent.includes('import React') || processedContent.includes('export default')) {
            language = 'javascript';
        } else if (processedContent.includes('def ') || processedContent.includes('import ')) {
            language = 'python';
        } else if (processedContent.includes('public class') || processedContent.includes('package ')) {
            language = 'java';
        } else if (processedContent.includes('#include') || processedContent.includes('int main')) {
            language = 'cpp';
        }
        
        if (language) {
            processedContent = `\`\`\`${language}\n${processedContent}\n\`\`\``;
        }
    }
    
    // Fix header formatting
    processedContent = processedContent
        .replace(/([^\n])(\n*)(#+\s)/g, (match, before, newlines, header) => {
            if (newlines.length >= 2) return match;
            return before + '\n\n' + header;
        });
    
    // Fix broken headers that got split across lines
    processedContent = processedContent
        .replace(/(#+\s[^\n]+)\n([a-zA-Z0-9][^\n]*?)(\n|$)/g, (match, header, nextLine, ending) => {
            // Check if this looks like a continuation of the header
            if (nextLine.length < 50 && !nextLine.includes('.') && !nextLine.match(/^[a-z]/)) {
                return header + ' ' + nextLine + ending;
            }
            return header + '\n\n' + nextLine + ending;
        });
    
    // Fix list formatting
    processedContent = processedContent
        .replace(/([^\n])(\n*)([*-]\s+)/g, (match, before, newlines, listMarker) => {
            if (newlines.length >= 1) return match;
            return before + '\n' + listMarker;
        });
    
    // Clean up excessive whitespace but preserve intentional formatting
    processedContent = processedContent
        .replace(/\n{4,}/g, '\n\n\n')
        .replace(/[ \t]+\n/g, '\n');
    
    // Ensure proper spacing around code blocks
    processedContent = processedContent
        .replace(/([^\n])(```)/g, '$1\n\n$2')
        .replace(/(```[^\n]*\n[\s\S]*?```)\n*([^\n])/g, '$1\n\n$2');
    
    return processedContent;
};

// Custom renderer for ReactMarkdown
const customRenderers = {
    code({ node, inline, className, children, ...props }: any) {
        const match = /language-(\w+)/.exec(className || '');
        const language = match ? match[1] : '';
        
        if (!inline && language) {
            const codeText = getTextContent(children).replace(/\n$/, '');
            return <CodeBlock code={codeText} language={language} />;
        }
        
        // Inline code
        return (
            <code 
                className="px-2 py-1 mx-0.5 rounded-md bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100 font-mono text-sm border border-gray-200 dark:border-gray-700" 
                {...props}
            >
                {getTextContent(children)}
            </code>
        );
    },
    
    pre({ node, children, ...props }: any) {
        // If it contains a code element, let the code renderer handle it
        const hasCodeChild = node?.children?.some((child: any) => child.tagName === 'code');
        if (hasCodeChild) {
            return <>{children}</>;
        }
        
        // For regular pre blocks (non-code)
        return (
            <pre className="overflow-x-auto p-4 my-4 rounded-xl bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-sm font-mono leading-relaxed text-gray-900 dark:text-gray-100 whitespace-pre-wrap" {...props}>
                {children}
            </pre>
        );
    },
    
    p({ node, children, ...props }: any) {
        return (
            <p className="mb-4 leading-7 text-gray-800 dark:text-gray-200 last:mb-0" {...props}>
                {children}
            </p>
        );
    },
    
    h1({ node, children, ...props }: any) {
        return (
            <h1 className="text-xl font-bold mb-6 mt-8 first:mt-0 text-gray-900 dark:text-gray-100 border-b border-gray-200 dark:border-gray-700 pb-3" {...props}>
                {children}
            </h1>
        );
    },

    h2({ node, children, ...props }: any) {
        return (
            <h2 className="text-lg font-semibold mb-4 mt-8 first:mt-0 text-gray-900 dark:text-gray-100" {...props}>
                {children}
            </h2>
        );
    },

    h3({ node, children, ...props }: any) {
        return (
            <h3 className="text-md font-semibold mb-3 mt-6 first:mt-0 text-gray-900 dark:text-gray-100" {...props}>
                {children}
            </h3>
        );
    },

    h4({ node, children, ...props }: any) {
        return (
            <h4 className="text-md font-semibold mb-3 mt-5 first:mt-0 text-gray-900 dark:text-gray-100" {...props}>
                {children}
            </h4>
        );
    },

    h5({ node, children, ...props }: any) {
        return (
            <h5 className="text-sm font-semibold mb-2 mt-4 first:mt-0 text-gray-900 dark:text-gray-100" {...props}>
                {children}
            </h5>
        );
    },

    h6({ node, children, ...props }: any) {
        return (
            <h6 className="text-sm font-semibold mb-2 mt-4 first:mt-0 text-gray-700 dark:text-gray-300" {...props}>
                {children}
            </h6>
        );
    },
    
    ul({ node, children, ...props }: any) {
        return (
            <ul className="mb-6 pl-6 space-y-2 list-disc text-gray-800 dark:text-gray-200" {...props}>
                {children}
            </ul>
        );
    },
    
    ol({ node, children, ...props }: any) {
        return (
            <ol className="mb-6 pl-6 space-y-2 list-decimal text-gray-800 dark:text-gray-200" {...props}>
                {children}
            </ol>
        );
    },
    
    li({ node, children, ...props }: any) {
        return (
            <li className="leading-7 mb-1" {...props}>
                {children}
            </li>
        );
    },
    
    blockquote({ node, children, ...props }: any) {
        return (
            <blockquote className="border-l-4 border-blue-500 pl-4 my-6 italic text-gray-700 dark:text-gray-300 bg-blue-50 dark:bg-blue-900/20 py-4 rounded-r-lg" {...props}>
                {children}
            </blockquote>
        );
    },
    
    a({ node, children, href, ...props }: any) {
        return (
            <a 
                href={href}
                className="text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 hover:underline transition-colors font-medium"
                target="_blank"
                rel="noopener noreferrer"
                {...props}
            >
                {children}
            </a>
        );
    },
    
    table({ node, children, ...props }: any) {
        return (
            <div className="overflow-x-auto my-6">
                <table className="min-w-full border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden" {...props}>
                    {children}
                </table>
            </div>
        );
    },
    
    thead({ node, children, ...props }: any) {
        return (
            <thead className="bg-gray-50 dark:bg-gray-800" {...props}>
                {children}
            </thead>
        );
    },
    
    th({ node, children, ...props }: any) {
        return (
            <th className="px-4 py-3 text-left font-semibold text-gray-900 dark:text-gray-100 border-b border-gray-200 dark:border-gray-700" {...props}>
                {children}
            </th>
        );
    },
    
    td({ node, children, ...props }: any) {
        return (
            <td className="px-4 py-3 text-gray-800 dark:text-gray-200 border-b border-gray-200 dark:border-gray-700" {...props}>
                {children}
            </td>
        );
    },

    strong({ node, children, ...props }: any) {
        return (
            <strong className="font-semibold text-gray-900 dark:text-gray-100" {...props}>
                {children}
            </strong>
        );
    },

    em({ node, children, ...props }: any) {
        return (
            <em className="italic text-gray-800 dark:text-gray-200" {...props}>
                {children}
            </em>
        );
    }
};

const renderIcon = (iconName: any) => {
    switch (iconName) {
        case "ExternalLink": return <ExternalLink className="w-4 h-4" />;
        default: return null;
    }
};

// Display messages
export function AssistantMessage({
    role,
    content,
    actions = [],
    timestamp,
    className,
}: AssistantMessageProps) {
    const [expanded, setExpanded] = useState(true);
    
    // Debug logging for actions
    // useEffect(() => {
    //     if (role === "assistant") {
    //         console.log(`🔍 AssistantMessage: ${content.substring(0, 20)}... has ${actions?.length || 0} actions`);
    //         console.log(`Actions array is:`, actions);
    
    //         if (actions && actions.length > 0) {
    //             console.log('🔘 All Actions:', JSON.stringify(actions, null, 2));
    //             actions.forEach((action, index) => {
    //                 console.log(`Action ${index}: Label=${action.label}, Link=${action.href || 'none (button)'}, HasOnClick=${!!action.onClick}`);
    //             });
    //         }
    //     }
    // }, [role, content, actions]);
    
    // Format the timestamp
    const formattedTime = () => {
        if (timestamp) {
            const isOld = differenceInHours(new Date(), timestamp) > 24;
            const display = isOld
                ? format(timestamp, "MMM d, yyyy h:mm a")
                : formatDistanceToNow(timestamp, { addSuffix: true });
            return display;
        }
    }
    
    // Check if the message has actions
    const hasActions = Array.isArray(actions) && actions.length > 0;
    
    // Determine if content should be collapsible
    const isLongContent = content.length > 1000 || content.split('\n').length > 20;
    
    // Preprocess the content to fix formatting issues
    const processedContent = preprocessContent(content);
    
    return (
        <div
            className={cn(
                "flex gap-4 py-6 px-6 rounded-2xl transition-all duration-200",
                "items-start max-w-full",
                role === "assistant" 
                    ? "bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800 border border-gray-200 dark:border-gray-700" 
                    : "bg-transparent",
                className
            )}
            data-testid={`message-${role}`}
            data-has-actions={hasActions ? "true" : "false"}
        >
            <div className="flex-shrink-0 mt-1">
                <Avatar className="w-9 h-9 rounded-xl border-2 border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 items-center justify-center shadow-sm">
                    {role === "user" ? (
                        <User className="w-5 h-5 text-gray-600 dark:text-gray-400" />
                    ) : (
                        <RiRobot2Line size={20} className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                    )}
                </Avatar>
            </div>
            
            <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center gap-3 mb-4">
                    <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                        {role === "user" ? "You" : "HederaFlow Assistant"}
                    </p>
                    <span className="text-xs text-gray-500 dark:text-gray-400 bg-gray-200 dark:bg-gray-700 px-2 py-1 rounded-full">
                        {formattedTime()}
                    </span>
                </div>
                
                <div className="relative">
                    {expanded ? (
                        <div className="prose prose-gray dark:prose-invert max-w-none overflow-hidden prose-headings:text-gray-900 dark:prose-headings:text-gray-100 prose-p:text-gray-800 dark:prose-p:text-gray-200 prose-li:text-gray-800 dark:prose-li:text-gray-200">
                            <ReactMarkdown
                                components={customRenderers}
                                rehypePlugins={[rehypeHighlight]}
                                remarkPlugins={[remarkRehype]}
                            >
                                {processedContent}
                            </ReactMarkdown>
                        </div>
                    ) : (
                        <div className="prose prose-gray dark:prose-invert max-w-none">
                            <div className="line-clamp-6 text-gray-700 dark:text-gray-300 leading-7">
                                {processedContent.substring(0, 500)}...
                            </div>
                        </div>
                    )}
                    
                    {isLongContent && (
                        <button
                            onClick={() => setExpanded(!expanded)}
                            className="
                                text-sm text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 
                                hover:underline mt-4 flex items-center gap-2 font-medium transition-all duration-200 cursor-pointer
                                bg-blue-50 dark:bg-blue-900/30 px-3 py-2 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/50"
                        >
                            {expanded ? (
                                <>
                                    <ChevronsUp className="w-4 h-4" />
                                    Show less
                                </>
                            ) : (
                                <>
                                    <ChevronsDown className="w-4 h-4" />
                                    Show more
                                </>
                            )}
                        </button>
                    )}
                </div>
                
                {/* Action buttons */}
                {hasActions && (
                    <div className="flex flex-wrap gap-3 mt-6 pt-4 border-t border-gray-200 dark:border-gray-600" data-testid="action-buttons">
                        {actions.map((action, index) => {
                            const isExternalLink = action.href?.startsWith('http');
                            
                            if (action.href) {
                                return isExternalLink ? (
                                    <a 
                                        key={index} 
                                        href={action.href}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={cn(
                                            "inline-flex items-center gap-2 text-sm font-medium px-4 py-2.5 rounded-xl transition-all duration-200 hover:scale-105 active:scale-95",
                                            action.isPrimary
                                                ? "bg-gradient-to-r from-blue-600 to-blue-700 text-white hover:from-blue-700 hover:to-blue-800 shadow-lg hover:shadow-xl"
                                                : "bg-white text-gray-700 border border-gray-300 hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-200 dark:border-gray-600 dark:hover:bg-gray-700 shadow-md hover:shadow-lg"
                                        )}
                                        data-testid={`action-external-${index}`}
                                    >
                                        {action.icon || <ExternalLink className="w-4 h-4" />}
                                        {action.label}
                                    </a>
                                ) : (
                                    <Link 
                                        key={index} 
                                        href={action.href}
                                        className={cn(
                                            "inline-flex items-center gap-2 text-sm font-medium px-4 py-2.5 rounded-xl transition-all duration-200 hover:scale-105 active:scale-95",
                                            action.isPrimary
                                                ? "bg-gradient-to-r from-blue-600 to-blue-700 text-white hover:from-blue-700 hover:to-blue-800 shadow-lg hover:shadow-xl"
                                                : "bg-white text-gray-700 border border-gray-300 hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-200 dark:border-gray-600 dark:hover:bg-gray-700 shadow-md hover:shadow-lg"
                                        )}
                                        data-testid={`action-link-${index}`}
                                    >
                                        {action.icon || <FileText className="w-4 h-4" />}
                                        {action.label}
                                    </Link>
                                );
                            }
                            
                            return (
                                <Button
                                    key={index}
                                    variant={action.isPrimary ? "default" : "outline"}
                                    size="sm"
                                    onClick={action.onClick}
                                    className="flex items-center gap-2 shadow-md hover:shadow-lg transition-all duration-200 hover:scale-105 active:scale-95 rounded-xl px-4 py-2.5 cursor-pointer"
                                    data-testid={`action-button-${index}`}
                                >
                                    {action.icon
                                        ? action.icon
                                        : action.iconName
                                        ? renderIcon(action.iconName)
                                        : <FileText className="w-4 h-4" />}
                                    {action.label}
                                </Button>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}