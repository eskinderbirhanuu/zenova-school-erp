import type { Metadata, Viewport } from "next"
import Script from "next/script"
import { Providers } from "@/services/providers"
import { ThemeProvider } from "@/services/theme-context"
import { AuthProvider } from "@/services/auth-context"
import { Toaster } from "@/components/layout/toaster"
import { PWARegister } from "@/components/pwa/register-sw"
import { PWAInstallPrompt } from "@/components/pwa/install-prompt"
import "./globals.css"
// Amharic (Ethiopic) font bundled locally from @fontsource (OFL). No CDN.
import "@fontsource/noto-sans-ethiopic/400.css"
import "@fontsource/noto-sans-ethiopic/500.css"
import "@fontsource/noto-sans-ethiopic/700.css"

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

// Glass (frosted) is behind NEXT_PUBLIC_ZENOVA_GLASS=1 (see src/lib/themes.ts). The flag is inlined here
// so a stored Glass choice never paints before the ThemeProvider corrects it.
const glassEnabled = process.env.NEXT_PUBLIC_ZENOVA_GLASS === "1"

const themeInitScript = `
(function(){
  try {
    var t = localStorage.getItem("zenova-theme") || "auto";
    if (["auto","light","dark","high-contrast","frosted","paper","graphite","carbon","slate"].indexOf(t) === -1) t = "auto";
    if (t === "frosted" && !${JSON.stringify(glassEnabled)}) t = "auto";
    var dark = t === "dark" || t === "graphite" || t === "carbon" ||
      (t === "auto" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.setAttribute("data-theme", t);
    document.documentElement.classList.toggle("dark", dark === true);
    if (localStorage.getItem("zenova-reduce-effects") === "1") {
      document.documentElement.classList.add("reduce-effects");
    }
  } catch (e) {}
})();
`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <Script
          src="/runtime-config.js"
          strategy="beforeInteractive"
          id="runtime-config"
        />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} id="zenova-theme-init" />
      </head>
      <body>
        <ThemeProvider>
          <Providers>
            <AuthProvider>
              {children}
              <Toaster />
              <PWARegister />
              <PWAInstallPrompt />
            </AuthProvider>
          </Providers>
        </ThemeProvider>
      </body>
    </html>
  )
}
