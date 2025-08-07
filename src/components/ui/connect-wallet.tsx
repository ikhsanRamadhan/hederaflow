"use client";
import { useState } from 'react';
import { Wallet, LogOut } from 'lucide-react';
import Image from 'next/image';
import { FaRegUser } from "react-icons/fa";

import { Button } from "@/components/ui/button";
import {
    NavigationMenu,
    NavigationMenuContent,
    NavigationMenuItem,
    NavigationMenuLink,
    NavigationMenuList,
    NavigationMenuTrigger,
} from "@/components/ui/navigation-menu";
import { DisconnectButton } from '@/components/ui/disconnect-dialog';
import { useWalletStore } from '@/store/wallet-store';
import { useHashinals } from '../layout/HashinalsProvider';

export function ConnectWallet({ 
    size = 'default', 
}: { 
    size?: 'default' | 'sm' | 'lg',
}) {
    const { connect } = useHashinals();
    const { accountId, balance, isConnected } = useWalletStore();
    const [open, setOpen] = useState(false);

    // useEffect(() => {
    //     console.log('connectedAccountIds: ', accountId);
    //     console.log('isConnected: ', isConnected);
    //     console.log('accountBalance: ', accountBalance);
    // }, [accountId, isConnected, accountBalance]);

    if (!isConnected || !accountId) {
        return (
            <div className="flex items-center gap-2 sm:gap-3">
                <Button
                    variant="outline"
                    size={size}
                    className={'flex items-center gap-2 cursor-pointer text-lg font-medium'}
                    onClick={async () => {
                        console.log('Opening wallet connect for connection');
                        try {
                            await connect();
                        } catch (err) {
                            console.error('Error opening wallet connect:', err);
                        }
                    }}
                >
                    <Wallet className="h-4 w-4" />
                    <span>Connect Wallet</span>
                </Button>
            </div>
        );
    }

    return (
        <div className="flex items-center gap-2">
            {balance && (
                <div
                    className='flex items-center justify-center px-[10px] py-[4px] gap-2 text-[12px] font-medium'
                    
                >
                    <Image src="/hedera-hbar-logo.png" alt="Hedera Logo" width={16} height={16} />
                    <span>{balance} HBAR</span>
                </div>
            )}

            <NavigationMenu viewport={false} key={accountId}>
                <NavigationMenuList>
                    <NavigationMenuItem>
                        <NavigationMenuTrigger className='flex items-center gap-2 cursor-pointer text-[12px] font-medium border border-gray-400 rounded-md'>
                            <FaRegUser className='h-4 w-4'/>
                            {accountId}
                        </NavigationMenuTrigger>
                        <NavigationMenuContent>
                            <ul>
                                <li>
                                    <NavigationMenuLink>
                                        <Button
                                            variant="ghost"
                                            className='flex items-center gap-2 cursor-pointer text-[12px] font-medium'
                                            onClick={() => setOpen(true)}
                                        >
                                            <LogOut className="mr-2 h-4 w-4" />
                                            <span>Disconnect</span>
                                        </Button>
                                    </NavigationMenuLink>
                                </li>
                            </ul>
                        </NavigationMenuContent>
                    </NavigationMenuItem>
                </NavigationMenuList>
            </NavigationMenu>
            <DisconnectButton open={open} setOpen={setOpen} isConnected={isConnected} />
        </div>
    );
};