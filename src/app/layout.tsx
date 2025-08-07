import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { ClientProviders } from "@/components/layout/ClientProviders";
import { Toaster } from "@/components/ui/sonner";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "HederaFlow",
  description: "Seamless Smart Contracts & HBAR Payments, All in One Flow",
  icons: {
    icon: "/favicon.ico",
    apple: "/favicon.ico",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {

  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={inter.className} suppressHydrationWarning
      >
        <div id="app-root">
          <ClientProviders>
            <div className="h-full">
              <div className="h-full flex flex-col">
                <div className="flex-grow">
                  {children}
                </div>
                <div className="py-4 text-center text-xs text-gray-500 bg-[#fafafa]">
                  <p>HederaFlow</p>
                  <p className="mt-1">
                    Seamless Smart Contracts & HBAR Payments, All in One Flow
                  </p>
                </div>
              </div>
            </div>
            <Toaster
              position="top-center"
              toastOptions={{
                classNames: {
                  description: '!text-gray-600',
                },
              }}
            />
          </ClientProviders>
        </div>
      </body>
    </html>
  );
};