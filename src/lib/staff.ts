import type { createClient } from '@/lib/supabase/server'

export type Perm = 'moderation' | 'riders' | 'payments' | 'marketing' | 'settings'

export const PERM_INFO: { key: Perm; label: string; help: string }[] = [
  { key: 'moderation', label: 'Moderation', help: 'Reports, verify users, announcements, universities' },
  { key: 'riders', label: 'Riders and deliveries', help: 'Verify riders, assign deliveries, rider payouts' },
  { key: 'payments', label: 'Payments', help: 'Disputes, refunds, commission, money sellers owe' },
  { key: 'marketing', label: 'Flash sales and Top Selling', help: 'Approve flash sellers, pin Top Selling items' },
  { key: 'settings', label: 'Rules and penalties', help: 'Seller penalty rules and platform settings' },
]

export interface StaffInfo { isCeo: boolean; perms: Perm[]; title: string | null }

// Reads the signed-in person's own staff row. The database re-checks every action, so this only decides what to show.
export async function getStaff(supabase: Awaited<ReturnType<typeof createClient>>, userId: string): Promise<StaffInfo> {
  const { data } = await supabase.from('staff').select('is_ceo,permissions,title').eq('user_id', userId).maybeSingle()
  if (!data) return { isCeo: false, perms: [], title: null }
  const all = PERM_INFO.map((p) => p.key)
  return { isCeo: data.is_ceo, perms: data.is_ceo ? all : ((data.permissions ?? []) as Perm[]), title: data.title }
}
export const can = (s: StaffInfo, p: Perm) => s.perms.includes(p)
