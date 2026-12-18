import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

// For pages that need a logged-in user. Returns the user and their profile row.
export async function requireUser(nextPath: string) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(nextPath)}`)
  const { data: profile } = await supabase.from('profiles').select('full_name, university_id, role').eq('id', user.id).maybeSingle()
  return { supabase, user, profile }
}

export async function getViewer() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return { supabase, user }
}

export async function isSaved(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string | undefined,
  targetType: string,
  targetId: string
) {
  if (!userId) return false
  const { data } = await supabase
    .from('saved_listings')
    .select('target_id')
    .eq('user_id', userId)
    .eq('target_type', targetType)
    .eq('target_id', targetId)
    .maybeSingle()
  return !!data
}
