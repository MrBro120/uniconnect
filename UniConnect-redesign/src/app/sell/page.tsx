import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import SellForm from './SellForm'

export default async function SellPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login?next=/sell')

  const { data: profile } = await supabase.from('profiles').select('university_id').eq('id', user.id).maybeSingle()
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-3xl font-extrabold">Sell an item</h1>
      <SellForm userId={user.id} universityId={profile?.university_id ?? null} />
    </div>
  )
}
