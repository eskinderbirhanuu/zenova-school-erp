import type { Metadata, Viewport } from "next"
import { Inter, JetBrains_Mono } from "next/font/google"
import Script from "next/script"
import { Providers } from "@/services/providers"
import { AuthProvider } from "@/services/auth-context"
import { Toaster } from "@/components/layout/toaster"
import { PWARegister } from "@/components/pwa/register-sw"
import { PWAInstallPrompt } from "@/components/pwa/install-prompt"
import "./globals.css"

// Brand fonts, self-hosted at build time (no runtime Google Fonts request —
// ZENOVA must render correctly on offline school LANs).
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
})
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
})

export const viewport: Viewport = {
  themeColor: "#2563EB",
}

export const metadata: Metadata = {
  title: "ZENOVA - Smart School • Limitless Possibilities",
  description: "Enterprise School Management Platform - Finance, HR, Academic & More",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "ZENOVA",
  },
  icons: {
    icon: "/favicon.svg",
    apple: "/icons/icon.svg",
  },
  openGraph: {
    title: "ZENOVA - Smart School Management",
    description: "Enterprise School Management Platform",
    type: "website",
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <head>
        <Script
          src="/runtime-config.js"
          strategy="beforeInteractive"
          id="runtime-config"
        />
      </head>
      <body>
        <Providers>
          <AuthProvider>
            {children}
            <Toaster />
            <PWARegister />
            <PWAInstallPrompt />
          </AuthProvider>
        </Providers>
      </body>
    </html>
  )
}
