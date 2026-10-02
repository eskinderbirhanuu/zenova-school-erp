import type { Metadata } from "next"
import "./globals.css"

export const metadata: Metadata = {
  title: "ZENOVA Directorate",
  description: "ZENOVA Organization Management — School creation, license management, and monitoring",
  keywords: "ZENOVA, school ERP, license management, directorate",
  openGraph: {
    title: "ZENOVA Directorate",
    description: "Enterprise School ERP Management Platform",
    type: "website",
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  )
}
