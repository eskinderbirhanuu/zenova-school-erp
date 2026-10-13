import Link from "next/link"

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 dark:bg-slate-900">
      <div className="card w-full max-w-md p-8 text-center">
        <p className="badge badge-neutral mx-auto mb-4 w-fit">404</p>
        <h1 className="text-h3 text-slate-900 dark:text-white">Page not found</h1>
        <p className="mt-2 text-body-sm text-slate-500 dark:text-slate-400">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <Link
          href="/"
          className="btn btn-md btn-primary mx-auto mt-6 w-fit"
        >
          Back to Dashboard
        </Link>
      </div>
    </div>
  )
}
