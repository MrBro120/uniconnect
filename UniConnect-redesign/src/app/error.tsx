'use client'

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-2xl font-bold">Something went wrong</h1>
      <p className="mt-2 text-slate-600">Please try again. If it keeps happening, check your Supabase settings.</p>
      <button onClick={reset} className="mt-6 rounded-xl bg-brand-600 px-6 py-3 font-semibold text-white">
        Try again
      </button>
    </div>
  )
}
