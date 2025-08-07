'use client';
import Image from 'next/image';
import Link from 'next/link';

import { ConnectWallet } from '@/components/ui/connect-wallet';

interface HeaderProps {
  sticky?: boolean;
  transparent?: boolean;
};

/**
 * Header - A reusable header component with logo and wallet connection
 * @param sticky - Whether the header should be sticky (defaults to true)
 * @param transparent - Whether the header should have transparent background (defaults to false)
 */
export function Header({ sticky = true, transparent = false }: HeaderProps) {

  // Get the background class based on props
  const getBgClass = () => {
    if (transparent) return 'bg-background/95 backdrop-blur-sm';
    return 'bg-white';
  };
  
  // Get the header classes based on props
  const getHeaderClasses = () => {
    return `border-b py-4 ${sticky ? 'sticky top-0 z-10' : ''} ${getBgClass()}`;
  };
  
  return (
    <header className={getHeaderClasses()}>
      <div className="w-full px-4 sm:px-6 lg:px-8 flex justify-between items-center">
        <Link href="/" className="flex items-center gap-2">
          <Image src="/hedera-hbar-logo.png" alt="Hedera Logo" width={32} height={32} />
          <h2 className="logo-text text-2xl bg-gradient-to-r from-blue-700 to-purple-800 bg-clip-text text-transparent">HederaFlow</h2>
        </Link>

        <ConnectWallet size='lg' />
      </div>
    </header>
  );
}

export default Header; 