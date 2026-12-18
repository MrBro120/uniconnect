import { requireUser } from '@/lib/auth'
import { EventForm } from '@/components/Forms'

export default async function NewEventPage() {
  const { user, profile } = await requireUser('/events/new')
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="mb-6 text-3xl font-extrabold">Create an event</h1>
      <EventForm userId={user.id} universityId={profile?.university_id ?? null} />
    </div>
  )
}
