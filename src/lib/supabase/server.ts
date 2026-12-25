import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { cache } from 'react'

// One client per request, and one auth check per request (layout, header and page all share it).
// This removes several repeated round-trips to Supabase on every page load.
export const createClient = cache(async function createClient() {
  const cookieStore = await cookies()
  const client = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(list: { name: string; value: string; options: CookieOptions }[]) {
          try {
            list.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
          } catch {
            // Called from a Server Component: safe to ignore, middleware refreshes the session.
          }
        },
      },
    }
  )
  const original = client.auth.getUser.bind(client.auth)
  let pending: ReturnType<typeof original> | null = null
  client.auth.getUser = ((jwt?: string) => {
    if (jwt) return original(jwt)
    if (!pending) pending = original()
    return pending
  }) as typeof client.auth.getUser
  return client
})
