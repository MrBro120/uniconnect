import Link from 'next/link'
import { notFound } from 'next/navigation'

const PAGES: Record<string, { title: string; body: string[] }> = {
  help: {
    title: 'Help',
    body: [
      'Buy and sell: open the Marketplace, tap a listing and use “Message seller”. Post your own with “Sell”.',
      'Gigs and Jobs: apply from the listing page. You can follow the status of your applications on your dashboard.',
      'Safety: meet in public campus places, inspect items before paying and never share your password.',
      'Problem with a listing or person? Use the Report button on that page.',
    ],
  },
  report: {
    title: 'Report an issue',
    body: [
      'To report a listing, post, gig, job, service or person, open it and tap the Report button. Our moderators review every report.',
    ],
  },
  terms: {
    title: 'Terms of Service',
    body: [
      'Your full Terms of Service and Privacy Policy are not written yet. Add them here before launching publicly, and have a qualified person review them.',
    ],
  },
}

export default async function InfoPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params
  const page = PAGES[section]
  if (!page) notFound()

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="text-3xl font-extrabold">{page.title}</h1>
      <div className="mt-4 space-y-3 text-slate-700">
        {page.body.map((p, i) => <p key={i}>{p}</p>)}
      </div>
      <Link href="/" className="mt-8 inline-block rounded-xl bg-brand-600 px-6 py-3 font-semibold text-white hover:bg-brand-700">Back to home</Link>
    </div>
  )
}
