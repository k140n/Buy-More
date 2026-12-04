import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans, Noto_Sans_Malayalam, Noto_Sans_Devanagari } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/lib/auth-context";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta" });
const notoMl = Noto_Sans_Malayalam({ subsets: ["malayalam"], weight: ["400", "600"], variable: "--font-noto-ml" });
const notoHi = Noto_Sans_Devanagari({ subsets: ["devanagari"], weight: ["400", "600"], variable: "--font-noto-hi" });

export const metadata: Metadata = {
  title: "KeraNivas • കേരള നിവാസ് — Kerala Real Estate Marketplace",
  description: "Multilingual, Admin-Verified Real Estate Marketplace across all 14 districts of Kerala.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jakarta.variable} ${notoMl.variable} ${notoHi.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#F8FAFC] text-[#0F172A]">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
