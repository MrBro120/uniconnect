import { requireUser } from '@/lib/auth'
import { LostFoundForm } from '@/components/Forms'

export default async function NewLostFoundPage() {
  const { user, profile } = await requireUser('/lost-found/new')
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="mb-6 text-3xl font-extrabold">Report a lost or found item</h1>
      <LostFoundForm userId={user.id} universityId={profile?.university_id ?? null} />
    </div>
  )
}
