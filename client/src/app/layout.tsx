/**
 * Root layout component that wraps all pages.
 * Provides global configuration and providers including:
 * - Fonts (Geist Sans and Mono)
 * - Metadata and SEO settings
 * - Theme provider
 * - Toast notifications
 * - Analytics
 *
 * By Kunal Das
 */

import { Cinzel, JetBrains_Mono, Orbitron, Outfit, Plus_Jakarta_Sans } from "next/font/google";
import type { Metadata, Viewport } from "next";
import { AuthProvider } from "@/components/auth-provider";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
	BASE_CLIENT_URL,
	NAME,
	PORTFOLIO_URL,
	SITE_DESCRIPTION,
	SITE_NAME,
} from "@/lib/constants";

import "./globals.css";

const cinzel = Cinzel({
	variable: "--font-cinzel",
	subsets: ["latin"],
	weight: ["400", "600", "700", "900"],
});

const plusJakartaSans = Plus_Jakarta_Sans({
	variable: "--font-jakarta",
	subsets: ["latin"],
	weight: ["400", "500", "600", "700", "800"],
});

const outfit = Outfit({
	variable: "--font-outfit",
	subsets: ["latin"],
});

const orbitron = Orbitron({
	variable: "--font-orbitron",
	subsets: ["latin"],
});

const jetBrainsMono = JetBrains_Mono({
	variable: "--font-jetbrains-mono",
	subsets: ["latin"],
});

// export const runtime = 'edge';

export const metadata: Metadata = {
	title: {
		default: "RENKEI — THE UNITY OF OLYMPUS",
		template: `%s | RENKEI — THE UNITY OF OLYMPUS`,
	},
	description: SITE_DESCRIPTION,
	icons: {
		icon: "/icon.svg",
		shortcut: "/icon.svg",
		apple: "/icon.svg",
	},
	applicationName: "RENKEI",
	referrer: "origin-when-cross-origin",
	keywords:
		"renkei, devsync, code collaboration, real-time coding, pair programming, remote collaboration, live coding, collaborative editor, monaco editor, cursor sharing, live preview, voice chat, collaborative terminal, shared terminal, code execution, GitHub integration, web IDE, cloud IDE",
	creator: NAME,
	publisher: NAME,
	authors: {
		name: NAME,
		url: PORTFOLIO_URL,
	},
	metadataBase: BASE_CLIENT_URL ? new URL(BASE_CLIENT_URL) : undefined,
	formatDetection: {
		telephone: false,
	},
	appleWebApp: {
		capable: true,
		statusBarStyle: "default",
	},
	openGraph: {
		type: "website",
		siteName: SITE_NAME,
		locale: "en_US",
		url: BASE_CLIENT_URL,
	},
	twitter: {
		card: "summary_large_image",
		creator: "@kunaldasx",
	},
	alternates: {
		canonical: BASE_CLIENT_URL,
	},
};

export const viewport: Viewport = {
	themeColor: "#0a0a0a",
	width: "device-width",
	initialScale: 1,
	userScalable: false,
	maximumScale: 1,
	viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
	return (
		<html
			className={`${cinzel.variable} ${plusJakartaSans.variable} ${outfit.variable} ${orbitron.variable} ${jetBrainsMono.variable}`}
			lang="en"
			suppressHydrationWarning
		>
			<head>
				<meta name="darkreader-lock" />
			</head>
			<body className="h-full text-pretty antialiased bg-[#090B10] text-[#F4EFE6]">
				<ThemeProvider attribute="class" defaultTheme="dark" forcedTheme="dark" disableTransitionOnChange>
					<AuthProvider>
						<TooltipProvider>{children}</TooltipProvider>
						<Toaster
							className="whitespace-pre-line"
							containerAriaLabel="Toast Notifications"
							richColors
						/>
					</AuthProvider>
				</ThemeProvider>
			</body>
		</html>
	);
}
