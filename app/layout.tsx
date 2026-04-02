import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/layout/Providers";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: {
    default: "GoalLine — AI-Powered Ticket Analytics",
    template: "%s | GoalLine",
  },
  description:
    "Track World Cup 2026 resale ticket prices, get AI-powered buy/wait recommendations, and set alerts when prices hit your target. Data from StubHub and Vivid Seats.",
  keywords: [
    "World Cup 2026 tickets",
    "FIFA tickets",
    "resale tickets analytics",
    "ticket price tracker",
    "StubHub prices",
    "Vivid Seats prices",
  ],
  openGraph: {
    type: "website",
    title: "GoalLine",
    description: "AI-powered World Cup 2026 ticket price intelligence",
    siteName: "GoalLine",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning className="dark">
      <body className={`${inter.variable} font-sans`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
