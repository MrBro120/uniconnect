import { requireUser } from '@/lib/auth'
import { ServiceForm } from '@/components/Forms'

export default async function NewServicePage() {
  const { user, profile } = await requireUser('/services/new')
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="mb-6 text-3xl font-extrabold">Offer a service</h1>
      <ServiceForm userId={user.id} universityId={profile?.university_id ?? null} />
    </div>
  )
}
