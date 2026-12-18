import { requireUser } from '@/lib/auth'
import { JobForm } from '@/components/Forms'

export default async function NewJobPage() {
  const { user } = await requireUser('/jobs/new')
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="mb-6 text-3xl font-extrabold">Post a job</h1>
      <JobForm userId={user.id} />
    </div>
  )
}
