'use client'

import { useState } from 'react'
import { Heart } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

export default function WishlistHeart({ productId, initialSaved, loggedIn }: { productId: string; initialSaved: boolean; loggedIn: boolean }) {
  const [saved, setSaved] = useState(initialSaved)
  const [busy, setBusy] = useState(false)

  async function toggle() {
    if (!loggedIn) {
      window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`
      return
    }
    setBusy(true)
    const supabase = createClient()
    const { data } = await supabase.auth.getUser()
    if (data.user) {
      if (saved) {
        const { error } = await supabase.from('saved_listings').delete().eq('user_id', data.user.id).eq('target_type', 'product').eq('target_id', productId)
        if (!error) setSaved(false)
      } else {
        const { error } = await supabase.from('saved_listings').insert({ user_id: data.user.id, target_type: 'product', target_id: productId })
        if (!error) setSaved(true)
      }
    }
    setBusy(false)
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      aria-pressed={saved}
      aria-label={saved ? 'Remove from saved' : 'Save this item'}
      className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 shadow-sm transition active:scale-90 disabled:opacity-50"
    >
      <Heart size={16} className={saved ? 'fill-red-500 text-red-500' : 'text-slate-600'} />
    </button>
  )
}
