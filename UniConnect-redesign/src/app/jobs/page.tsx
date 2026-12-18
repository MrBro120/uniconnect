import { redirect } from 'next/navigation'

// Jobs now live inside the Gigs page (part-time, internship, full-time, contract).
export default async function JobsPage({ searchParams }: { searchParams: Promise<{ q?: string; type?: string }> }) {
  const sp = await searchParams
  const params = new URLSearchParams()
  if (sp.q) params.set('q', sp.q)
  if (sp.type) params.set('type', sp.type)
  const s = params.toString()
  redirect(`/gigs${s ? `?${s}` : ''}`)
}
