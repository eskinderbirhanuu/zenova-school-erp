import Link from "next/link"
import Image from "next/image"

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <div className="card w-full max-w-md p-8 text-center">
        <Image src="/assets/branding/zenova-mark.png" alt="ZENOVA" width={44} height={44} className="mx-auto h-11 w-11" />
        <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-subtle">404</p>
        <h1 className="mt-1 text-xl font-semibold text-ink">Page not found</h1>
        <p className="mt-1.5 text-sm text-muted">The page you asked for does not exist in the Control Center.</p>
        <Link href="/" className="mt-5 inline-flex h-10 items-center rounded-control bg-brand-800 px-4 text-sm font-medium text-white hover:bg-brand-700">
          Go to the dashboard
        </Link>
      </div>
    </div>
  )
}
