import { requireUser } from '@/lib/auth'
import { GigForm } from '@/components/Forms'

export default async function NewGigPage() {
  const { user, profile } = await requireUser('/gigs/new')
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="mb-6 text-3xl font-extrabold">Post a gig</h1>
      <GigForm userId={user.id} universityId={profile?.university_id ?? null} />
    </div>
  )
}
