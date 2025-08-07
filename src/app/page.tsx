/* eslint-disable @typescript-eslint/no-unused-vars */
'use client';
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/button";
import PageWrapper from "@/components/layout/PageWrapper";
import { useWalletStore } from "@/store/wallet-store";
import { useUserStore } from "@/store/user-store";
import { useSidebarStore } from "@/store/sidebar-store";
import { toast } from "sonner";
import { useHashinals } from "@/components/layout/HashinalsProvider";

export default function HomePage() {
  return (
    <PageWrapper>
      <HomePageContent />
    </PageWrapper>
  );
};

function HomePageContent() {
  const { connect } = useHashinals();
  const { accountId, isConnected } = useWalletStore();
  const { setId } = useUserStore();
  const { setSelected, setDefaultValue } = useSidebarStore();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isLoading, setIsLoading] = useState(false);

  // Get redirect parameter from URL
  const redirectTo = searchParams.get('redirect');

  const handleCreateProfileClick = async () => {
    if (!isConnected || !accountId) {
      await connect();
      return;
    }
  
    await checkUserProfileAndProceed();
  };
  
  const checkUserProfileAndProceed = async () => {
    if (!isConnected || !accountId) {
      toast.error("Wallet not connected");
      return;
    }
  
    setIsLoading(true);
  
    try {
      // Check if user already exists
      const checkRes = await fetch(`/api/users?accountID=${accountId}`);
      
      if (checkRes.ok) {
        const data = await checkRes.json();
  
        if (data.user) {
          // Profile exists
          setId(data.user._id);
          setSelected('assistant-');
          setDefaultValue('assistant');
  
          router.push(redirectTo || "/dashboard");
          return;
        }
      }
  
      // If not found, create a new user
      const createRes = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ wallet: accountId }),
      });
  
      if (!createRes.ok) {
        toast.error("Failed to register wallet. Please try again.");
        return;
      }
  
      const newUser = await createRes.json();
      setId(newUser.user._id);
      setSelected('assistant-');
      setDefaultValue('assistant');
  
      router.push(redirectTo || "/dashboard");
    } catch (error) {
      console.error("Error in user profile check/creation:", error);
      toast.error("An unexpected error occurred. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-background motion-translate-y-in-[5px] motion-opacity-in-[0%] motion-duration-[0.5s]">
      {/* Header with navbar */}
      <Header transparent />

      <main className="flex-1">
        {/* Hero section */}
        <section className="hero-container relative py-16 pb-40 md:pb-48 md:pt-24 bg-gradient-to-b from-white to-blue-50">
          <div className="container mx-auto px-4 relative z-10">
            <div className="flex flex-col md:flex-row gap-24 items-center mb-8 md:mb-16">
              <div className="w-full md:w-1/2 space-y-8">
                <div className="space-y-6">
                  <h1 className="text-5xl md:text-7xl font-heading font-bold tracking-tight bg-gradient-to-r from-blue-700 to-purple-800 bg-clip-text text-transparent motion-translate-y-in-[10px] motion-opacity-in-[0%] motion-duration-[0.7s]">
                    <span className="italic">Automate Your Hedera Journey with AI-Powered Precision</span>
                  </h1>
                  <p className="text-xl text-muted-foreground motion-translate-y-in-[8px] motion-opacity-in-[0%] motion-duration-[0.7s] motion-delay-[100ms]">
                    Seamless Smart Contracts & HBAR Payments, All in One Flow.
                  </p>
                  
                  <div className="pt-4 flex flex-col sm:flex-row gap-4 motion-translate-y-in-[5px] motion-opacity-in-[0%] motion-duration-[0.8s] motion-delay-[200ms]">
                    <Button
                      size="lg"
                      className="bg-gradient-to-r from-blue-700 to-purple-800 hover:from-blue-600 hover:to-purple-700 transition-all text-white cursor-pointer"
                      onClick={handleCreateProfileClick}
                      disabled={isLoading}
                    >
                      Get Started
                      <ArrowRight className="ml-2 h-5 w-5" />
                    </Button>
                  </div>
                </div>
              </div>
              
              <div className="w-full md:w-1/2 flex justify-center">
                <div className="relative z-10">
                  <Image
                    src='/hero-image.png'
                    alt="Hero Image"
                    width={600}
                    height={600}
                    priority
                  />
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t py-6 bg-[#fafafa] px-4 sm:px-6 lg:px-8">
        <div className="w-full max-w-screen-4xl mx-auto">
          <div className="flex flex-col md:flex-row justify-between items-center">
            <div className="flex items-center gap-2 mb-4 md:mb-0">
              <Image src="/hedera-hbar-logo.png" alt="Hedera Logo" width={32} height={32} />
              <span className="logo-text text-gray-800 text-lg">HederaFlow</span>
            </div>
            
            <p className="text-muted-foreground text-sm">
              &copy; {new Date().getFullYear()} HederaFlow - Powered by <a href="https://www.hedera.com" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">HEDERA</a>
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
};
