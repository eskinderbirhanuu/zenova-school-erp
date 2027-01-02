import type { Metadata, Viewport } from "next"
import "./globals.css"
import { Providers } from "./components/Providers"
import { THEME_BOOT_SCRIPT } from "@/lib/theme"

export const metadata: Metadata = {
  title: {
    default: "ZENOVA Control Center",
    template: "%s · ZENOVA Control Center",
  },
  description: "Schools, licences, invoices and every ZENOVA team workspace in one place.",
  icons: {
    icon: [{ url: "/icon.png", type: "image/png", sizes: "64x64" }],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#090d1a" },
  ],
}

// Every page renders per request, so a normal reload after a deploy shows the new UI.
export const dynamic = "force-dynamic"

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Applies the saved Light / Dark / System mode + accent before first paint. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-canvas font-sans text-ink antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
