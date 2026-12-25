import type { SupabaseClient } from '@supabase/supabase-js'

export interface Viewer { id: string; email: string | null }

// Quick "who is looking at the page" check for menus and redirects.
// It verifies the login token on the server without calling Supabase when it can
// (projects with the newer signing keys), so pages open much faster.
// Anything that CHANGES data still re-checks with auth.getUser() (see requireUser).
export async function getViewer(supabase: SupabaseClient): Promise<Viewer | null> {
  try {
    const { data, error } = await supabase.auth.getClaims()
    const sub = data?.claims?.sub
    if (error || !sub) return null
    return { id: sub, email: (data?.claims as { email?: string }).email ?? null }
  } catch {
    return null
  }
}
