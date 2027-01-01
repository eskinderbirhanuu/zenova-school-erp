import type { Metadata, Viewport } from "next"
import localFont from "next/font/local"
import Script from "next/script"
import { Providers } from "@/services/providers"
import { ThemeProvider } from "@/services/theme-context"
import { AuthProvider } from "@/services/auth-context"
import { Toaster } from "@/components/layout/toaster"
import { PWARegister } from "@/components/pwa/register-sw"
import { PWAInstallPrompt } from "@/components/pwa/install-prompt"
import "./globals.css"

// Brand fonts, vendored in ./fonts (variable woff2, latin / ethiopic subsets).
// They used to be downloaded from Google Fonts at build time, which made the
// image build fail whenever fonts.googleapis.com was slow or unreachable
// (Round 3 finding: U could not reach it reliably). Local files make the build
// fully offline and reproducible; no runtime font request either.
const inter = localFont({
  src: "./fonts/inter-latin.woff2",
  weight: "100 900",
  variable: "--font-inter",
  display: "swap",
})
const jetbrainsMono = localFont({
  src: "./fonts/jetbrains-mono-latin.woff2",
  weight: "100 800",
  variable: "--font-jetbrains-mono",
  display: "swap",
})
// Ethiopic subset — Amharic text across the admin pages must render with
// correct shapes (and offline-safe) instead of system-fallback tofu boxes.
const notoEthiopic = localFont({
  src: "./fonts/noto-sans-ethiopic.woff2",
  weight: "100 900",
  variable: "--font-noto-ethiopic",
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
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-192x192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: "ZENOVA - Smart School Management",
    description: "Enterprise School Management Platform - Finance, HR, Academic & More",
    type: "website",
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable} ${notoEthiopic.variable}`} suppressHydrationWarning>
      <head>
        {/* Apply the saved ZENOVA theme before paint (no flash). Theme ids map
            to `theme-<id>` classes on <html>; dark themes also get `.dark` to
            drive the dark token block. Legacy "light"/"dark" values are
            migrated to "day"/"night". The surface style (second appearance
            axis) maps to a `surface-<id>` class; the default "flat" needs no
            CSS. Mirrors hooks/use-theme.ts. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var IDS=['day','night','sky','ocean','mint','forest','glass','aurora'];var DARK={night:1,ocean:1,forest:1,glass:1};var SURFS=['flat','glass','clay','neumorph','skeuo'];var t=localStorage.getItem('erp_theme');if(t==='light')t='day';else if(t==='dark')t='night';if(IDS.indexOf(t)<0){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'night':'day';}var s=localStorage.getItem('erp_surface');if(SURFS.indexOf(s)<0)s='flat';var r=document.documentElement;for(var i=0;i<8;i++){r.classList.remove('theme-'+IDS[i]);}r.classList.add('theme-'+t);r.classList.toggle('dark',!!DARK[t]);for(i=0;i<SURFS.length;i++){r.classList.remove('surface-'+SURFS[i]);}r.classList.add('surface-'+s);}catch(e){}})();`,
          }}
        />
        <Script
          src="/runtime-config.js"
          strategy="beforeInteractive"
          id="runtime-config"
        />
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
