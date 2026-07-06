import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Fuse Frenzy — 1v1 Neon Bomb Duel",
  description: "Pass the bomb. Trap the bot. Survive the blast. A fast-paced tactical grid duel built for clip-worthy moments.",
  keywords: ["Fuse Frenzy", "game", "1v1", "bomb", "neon", "cyberpunk", "browser game"],
  authors: [{ name: "Fuse Frenzy" }],
  icons: {
    icon: "/logo.svg",
  },
  openGraph: {
    title: "Fuse Frenzy — 1v1 Neon Bomb Duel",
    description: "Pass the bomb. Trap the bot. Survive the blast.",
    siteName: "Fuse Frenzy",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Fuse Frenzy",
    description: "Pass the bomb. Trap the bot. Survive the blast.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        {children}
      </body>
    </html>
  );
}
