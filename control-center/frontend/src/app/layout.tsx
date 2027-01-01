import type { Metadata } from "next"
import "./globals.css"
import { Providers } from "./components/Providers"

export const metadata: Metadata = {
  title: "ZENOVA Directorate",
  description: "ZENOVA Organization Management — School creation, license management, and monitoring",
  keywords: "ZENOVA, school ERP, license management, directorate",
  openGraph: {
    title: "ZENOVA Directorate",
    description: "Enterprise School ERP Management Platform",
    type: "website",
  },
  icons: {
    icon: "/favicon.ico",
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
}

// Every page is rendered per request so the HTML is never a year-old static
// snapshot: after a deploy a normal reload shows the new UI.
export const dynamic = "force-dynamic"

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        {/* Apply the saved theme before paint to avoid a flash. Theme ids map
            to `theme-<id>` classes; dark themes also get `.dark`. Legacy
            "light"/"dark" values are migrated to "day"/"night". The surface
            style (second appearance axis) maps to a `surface-<id>` class; the
            default "flat" needs no CSS. Mirrors hooks/useTheme.ts. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var IDS=['day','night','sky','ocean','mint','forest','glass','aurora'];var MODE={day:'light',night:'dark',sky:'light',ocean:'dark',mint:'light',forest:'dark',glass:'dark',aurora:'light'};var SURFS=['flat','glass','clay','neumorph','skeuo'];var t=localStorage.getItem('cc_theme');if(t==='light')t='day';else if(t==='dark')t='night';if(IDS.indexOf(t)<0){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'night':'day';}var s=localStorage.getItem('cc_surface');if(SURFS.indexOf(s)<0)s='flat';var r=document.documentElement;for(var i=0;i<8;i++){r.classList.remove('theme-'+IDS[i]);}r.classList.add('theme-'+t);r.classList.toggle('dark',MODE[t]==='dark');r.classList.toggle('light',MODE[t]==='light');for(i=0;i<SURFS.length;i++){r.classList.remove('surface-'+SURFS[i]);}r.classList.add('surface-'+s);}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-900 dark:text-slate-100 antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
