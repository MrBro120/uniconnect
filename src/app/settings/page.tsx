import { requireUser } from '@/lib/auth'
import { ProfileForm } from '@/components/Forms'

export default async function SettingsPage() {
  const { supabase, user } = await requireUser('/settings')
  const [{ data: p }, { data: unis }] = await Promise.all([
    supabase.from('profiles').select('full_name,username,bio,phone,university_id').eq('id', user.id).maybeSingle(),
    supabase.from('universities').select('id,name').order('name'),
  ])

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="mb-6 text-3xl font-extrabold">Profile settings</h1>
      <ProfileForm
        userId={user.id}
        universities={unis ?? []}
        initial={{ full_name: p?.full_name ?? '', username: p?.username ?? '', bio: p?.bio ?? '', phone: p?.phone ?? '', university_id: p?.university_id ?? '' }}
      />
    </div>
  )
}
