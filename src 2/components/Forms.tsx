'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Heart, Star } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import ImageUploader from './ImageUploader'
import type { PreparedImage } from '@/lib/image'
import { uploadImage } from '@/lib/upload'
import { DEFAULT_CURRENCY, JOB_TYPES, MAX_IMAGES_PER_POST, MAX_IMAGES_PER_SERVICE, SERVICE_CATEGORIES } from '@/lib/constants'
import { inputCls, btnPrimary } from '@/lib/ui'

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">{label}</label>
      {children}
    </div>
  )
}

function FormShell({ onSubmit, error, status, busy, submitLabel, children }: { onSubmit: (e: React.FormEvent) => void; error: string; status: string; busy: boolean; submitLabel: string; children: React.ReactNode }) {
  return (
    <form onSubmit={onSubmit} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6">
      {children}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {status && <p className="text-sm text-slate-600">{status}</p>}
      <button disabled={busy} className={`${btnPrimary} w-full min-h-[48px]`}>{busy ? 'Please wait…' : submitLabel}</button>
    </form>
  )
}

interface Common { userId: string; universityId: string | null }

// ---------- Gig ----------
export function GigForm({ userId, universityId }: Common) {
  const router = useRouter()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [budget, setBudget] = useState('')
  const [deadline, setDeadline] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const b = budget ? Number(budget) : null
    if (b !== null && (!Number.isFinite(b) || b < 0)) {
      setError('Enter a valid budget.')
      setBusy(false)
      return
    }
    const { data, error } = await createClient()
      .from('gigs')
      .insert({ poster_id: userId, university_id: universityId, title: title.trim(), description: description.trim() || null, budget: b, currency: DEFAULT_CURRENCY, deadline: deadline ? new Date(deadline).toISOString() : null })
      .select('id')
      .single()
    if (error || !data) {
      setError(`Could not save: ${error?.message ?? 'unknown error'}`)
      setBusy(false)
      return
    }
    router.push(`/gigs/${data.id}`)
  }

  return (
    <FormShell onSubmit={submit} error={error} status="" busy={busy} submitLabel="Post gig">
      <Field id="title" label="Title"><input id="title" required minLength={3} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} /></Field>
      <Field id="desc" label="What needs to be done?"><textarea id="desc" rows={4} maxLength={3000} value={description} onChange={(e) => setDescription(e.target.value)} className={`${inputCls} py-3`} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="budget" label={`Budget (${DEFAULT_CURRENCY})`}><input id="budget" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} className={inputCls} /></Field>
        <Field id="deadline" label="Deadline"><input id="deadline" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className={inputCls} /></Field>
      </div>
    </FormShell>
  )
}

// ---------- Service ----------
export function ServiceForm({ userId, universityId }: Common) {
  const router = useRouter()
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<string>(SERVICE_CATEGORIES[0])
  const [price, setPrice] = useState('')
  const [description, setDescription] = useState('')
  const [images, setImages] = useState<PreparedImage[]>([])
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const p = price ? Number(price) : null
    if (p !== null && (!Number.isFinite(p) || p < 0)) {
      setError('Enter a valid price.')
      setBusy(false)
      return
    }
    setStatus('Saving…')
    const { data, error } = await createClient()
      .from('services')
      .insert({ provider_id: userId, university_id: universityId, title: title.trim(), description: description.trim() || null, category, starting_price: p, currency: DEFAULT_CURRENCY })
      .select('id')
      .single()
    if (error || !data) {
      setError(`Could not save: ${error?.message ?? 'unknown error'}`)
      setBusy(false)
      setStatus('')
      return
    }
    for (let i = 0; i < images.length; i++) {
      setStatus(`Uploading image ${i + 1} of ${images.length}…`)
      try {
        await uploadImage(images[i], 'service', { type: 'service', id: data.id, position: i })
      } catch (err) {
        setError(`Saved, but an image failed: ${err instanceof Error ? err.message : 'upload error'}`)
        setBusy(false)
        setStatus('')
        return
      }
    }
    router.push(`/services/${data.id}`)
  }

  return (
    <FormShell onSubmit={submit} error={error} status={status} busy={busy} submitLabel="Publish service">
      <Field id="title" label="Service title"><input id="title" required minLength={3} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="cat" label="Category">
          <select id="cat" value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>{SERVICE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
        </Field>
        <Field id="price" label={`Starting price (${DEFAULT_CURRENCY})`}><input id="price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className={inputCls} /></Field>
      </div>
      <Field id="desc" label="Describe what you offer"><textarea id="desc" rows={4} maxLength={3000} value={description} onChange={(e) => setDescription(e.target.value)} className={`${inputCls} py-3`} /></Field>
      <div>
        <span className="mb-2 block text-sm font-semibold">Portfolio photos</span>
        <ImageUploader value={images} onChange={setImages} max={MAX_IMAGES_PER_SERVICE} />
      </div>
    </FormShell>
  )
}

// ---------- Job ----------
export function JobForm({ userId }: { userId: string }) {
  const router = useRouter()
  const [title, setTitle] = useState('')
  const [company, setCompany] = useState('')
  const [location, setLocation] = useState('')
  const [jobType, setJobType] = useState('part_time')
  const [description, setDescription] = useState('')
  const [deadline, setDeadline] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { data, error } = await createClient()
      .from('jobs')
      .insert({ poster_id: userId, title: title.trim(), company: company.trim() || null, location: location.trim() || null, job_type: jobType, description: description.trim() || null, apply_deadline: deadline ? new Date(deadline).toISOString() : null })
      .select('id')
      .single()
    if (error || !data) {
      setError(`Could not save: ${error?.message ?? 'unknown error'}`)
      setBusy(false)
      return
    }
    router.push(`/jobs/${data.id}`)
  }

  return (
    <FormShell onSubmit={submit} error={error} status="" busy={busy} submitLabel="Post job">
      <Field id="title" label="Job title"><input id="title" required minLength={3} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="company" label="Company or employer"><input id="company" maxLength={120} value={company} onChange={(e) => setCompany(e.target.value)} className={inputCls} /></Field>
        <Field id="loc" label="Location"><input id="loc" maxLength={120} value={location} onChange={(e) => setLocation(e.target.value)} className={inputCls} /></Field>
        <Field id="type" label="Type">
          <select id="type" value={jobType} onChange={(e) => setJobType(e.target.value)} className={inputCls}>{JOB_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select>
        </Field>
        <Field id="deadline" label="Apply by"><input id="deadline" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className={inputCls} /></Field>
      </div>
      <Field id="desc" label="Description"><textarea id="desc" rows={5} maxLength={5000} value={description} onChange={(e) => setDescription(e.target.value)} className={`${inputCls} py-3`} /></Field>
    </FormShell>
  )
}

// ---------- Lost & Found ----------
export function LostFoundForm({ userId, universityId }: Common) {
  const router = useRouter()
  const [kind, setKind] = useState('lost')
  const [title, setTitle] = useState('')
  const [location, setLocation] = useState('')
  const [description, setDescription] = useState('')
  const [images, setImages] = useState<PreparedImage[]>([])
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setStatus('Saving…')
    const { data, error } = await createClient()
      .from('lost_found_reports')
      .insert({ reporter_id: userId, university_id: universityId, kind, title: title.trim(), location: location.trim() || null, description: description.trim() || null })
      .select('id')
      .single()
    if (error || !data) {
      setError(`Could not save: ${error?.message ?? 'unknown error'}`)
      setBusy(false)
      setStatus('')
      return
    }
    if (images[0]) {
      setStatus('Uploading photo…')
      try {
        await uploadImage(images[0], 'lostfound', { type: 'lostfound', id: data.id })
      } catch (err) {
        setError(`Saved, but the photo failed: ${err instanceof Error ? err.message : 'upload error'}`)
        setBusy(false)
        setStatus('')
        return
      }
    }
    router.push('/lost-found')
    router.refresh()
  }

  return (
    <FormShell onSubmit={submit} error={error} status={status} busy={busy} submitLabel="Submit report">
      <Field id="kind" label="Did you lose it or find it?">
        <select id="kind" value={kind} onChange={(e) => setKind(e.target.value)} className={inputCls}>
          <option value="lost">I lost something</option>
          <option value="found">I found something</option>
        </select>
      </Field>
      <Field id="title" label="What is it?"><input id="title" required minLength={3} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} /></Field>
      <Field id="loc" label="Where?"><input id="loc" maxLength={120} value={location} onChange={(e) => setLocation(e.target.value)} className={inputCls} /></Field>
      <Field id="desc" label="Details"><textarea id="desc" rows={3} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} className={`${inputCls} py-3`} /></Field>
      <div><span className="mb-2 block text-sm font-semibold">Photo (optional)</span><ImageUploader value={images} onChange={setImages} max={1} /></div>
    </FormShell>
  )
}

// ---------- Event ----------
export function EventForm({ userId, universityId }: Common) {
  const router = useRouter()
  const [title, setTitle] = useState('')
  const [venue, setVenue] = useState('')
  const [startsAt, setStartsAt] = useState('')
  const [description, setDescription] = useState('')
  const [images, setImages] = useState<PreparedImage[]>([])
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setStatus('Saving…')
    const { data, error } = await createClient()
      .from('campus_events')
      .insert({ organizer_id: userId, university_id: universityId, title: title.trim(), venue: venue.trim() || null, description: description.trim() || null, starts_at: new Date(startsAt).toISOString() })
      .select('id')
      .single()
    if (error || !data) {
      setError(`Could not save the event: ${error?.message ?? 'unknown error'}`)
      setBusy(false)
      setStatus('')
      return
    }
    if (images[0]) {
      setStatus('Uploading poster…')
      try {
        await uploadImage(images[0], 'event', { type: 'event', id: data.id })
      } catch (err) {
        setError(`Saved, but the poster failed: ${err instanceof Error ? err.message : 'upload error'}`)
        setBusy(false)
        setStatus('')
        return
      }
    }
    router.push('/events')
    router.refresh()
  }

  return (
    <FormShell onSubmit={submit} error={error} status={status} busy={busy} submitLabel="Create event">
      <Field id="title" label="Event name"><input id="title" required minLength={3} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="when" label="Date and time"><input id="when" type="datetime-local" required value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className={inputCls} /></Field>
        <Field id="venue" label="Venue"><input id="venue" maxLength={120} value={venue} onChange={(e) => setVenue(e.target.value)} className={inputCls} /></Field>
      </div>
      <Field id="desc" label="Details"><textarea id="desc" rows={3} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} className={`${inputCls} py-3`} /></Field>
      <div><span className="mb-2 block text-sm font-semibold">Poster (optional)</span><ImageUploader value={images} onChange={setImages} max={1} /></div>
    </FormShell>
  )
}

// ---------- Community post ----------
export function NewPostForm({ userId, universityId }: Common) {
  const router = useRouter()
  const [body, setBody] = useState('')
  const [images, setImages] = useState<PreparedImage[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { data, error } = await createClient()
      .from('community_posts')
      .insert({ author_id: userId, university_id: universityId, body: body.trim() })
      .select('id')
      .single()
    if (error || !data) {
      setError(`Could not post: ${error?.message ?? 'unknown error'}`)
      setBusy(false)
      return
    }
    for (let i = 0; i < images.length; i++) {
      try {
        await uploadImage(images[i], 'post', { type: 'post', id: data.id, position: i })
      } catch (err) {
        setError(`Posted, but an image failed: ${err instanceof Error ? err.message : 'upload error'}`)
      }
    }
    setBody('')
    setImages([])
    setBusy(false)
    router.refresh()
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
      <label htmlFor="post" className="sr-only">Share something with your campus</label>
      <textarea id="post" required rows={3} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Share something with your campus…" className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500" />
      <ImageUploader value={images} onChange={setImages} max={MAX_IMAGES_PER_POST} />
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button disabled={busy} className={btnPrimary}>{busy ? 'Posting…' : 'Post'}</button>
    </form>
  )
}

// ---------- Like ----------
export function LikeButton({ postId, initialCount, initialLiked, loggedIn }: { postId: string; initialCount: number; initialLiked: boolean; loggedIn: boolean }) {
  const [count, setCount] = useState(initialCount)
  const [liked, setLiked] = useState(initialLiked)
  const [busy, setBusy] = useState(false)

  async function toggle() {
    if (!loggedIn) {
      window.location.href = '/login'
      return
    }
    setBusy(true)
    const supabase = createClient()
    const { data } = await supabase.auth.getUser()
    if (data.user) {
      if (liked) {
        await supabase.from('reactions').delete().eq('user_id', data.user.id).eq('target_type', 'post').eq('target_id', postId).eq('kind', 'like')
        setLiked(false)
        setCount((c) => Math.max(0, c - 1))
      } else {
        const { error } = await supabase.from('reactions').insert({ user_id: data.user.id, target_type: 'post', target_id: postId, kind: 'like' })
        if (!error) {
          setLiked(true)
          setCount((c) => c + 1)
        }
      }
    }
    setBusy(false)
  }

  return (
    <button onClick={toggle} disabled={busy} aria-pressed={liked} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100">
      <Heart size={18} className={liked ? 'fill-red-500 text-red-500' : ''} />
      {count}
    </button>
  )
}

// ---------- Comment ----------
export function CommentForm({ postId, userId }: { postId: string; userId: string }) {
  const router = useRouter()
  const [body, setBody] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await createClient().from('comments').insert({ post_id: postId, author_id: userId, body: body.trim() })
    setBusy(false)
    if (error) setError('Could not post your comment.')
    else {
      setBody('')
      router.refresh()
    }
  }

  return (
    <form onSubmit={submit} className="flex gap-2">
      <label htmlFor="comment" className="sr-only">Write a comment</label>
      <input id="comment" required maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a comment…" className={inputCls} />
      <button disabled={busy} className={btnPrimary}>Send</button>
      {error && <p role="alert" className="sr-only">{error}</p>}
    </form>
  )
}

// ---------- Review ----------
export function ReviewForm({ reviewerId, revieweeId }: { reviewerId: string; revieweeId: string }) {
  const router = useRouter()
  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await createClient().from('reviews').insert({ reviewer_id: reviewerId, reviewee_id: revieweeId, rating, comment: comment.trim() || null })
    setBusy(false)
    if (error) setError('You may have already reviewed this person.')
    else {
      setComment('')
      router.refresh()
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="font-extrabold">Leave a review</h2>
      <div className="flex gap-1" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => setRating(n)} className="flex h-11 w-11 items-center justify-center">
            <Star size={26} className={n <= rating ? 'fill-gold-500 text-gold-500' : 'text-slate-300'} />
          </button>
        ))}
      </div>
      <label htmlFor="rc" className="sr-only">Comment</label>
      <textarea id="rc" rows={2} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="How was your experience? (optional)" className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500" />
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button disabled={busy} className={btnPrimary}>{busy ? 'Sending…' : 'Submit review'}</button>
    </form>
  )
}

// ---------- Profile settings ----------
export function ProfileForm({ userId, initial, universities }: { userId: string; initial: { full_name: string; username: string; bio: string; phone: string; university_id: string }; universities: { id: string; name: string }[] }) {
  const router = useRouter()
  const [v, setV] = useState(initial)
  const [images, setImages] = useState<PreparedImage[]>([])
  const [error, setError] = useState('')
  const [ok, setOk] = useState(false)
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setOk(false)
    const { error } = await createClient()
      .from('profiles')
      .update({ full_name: v.full_name.trim() || null, username: v.username.trim().toLowerCase() || null, bio: v.bio.trim() || null, phone: v.phone.trim() || null, university_id: v.university_id || null })
      .eq('id', userId)
    if (error) {
      setError(error.message.includes('username') ? 'That username is taken.' : 'Could not save your profile.')
      setBusy(false)
      return
    }
    if (images[0]) {
      try {
        await uploadImage(images[0], 'profile', { type: 'avatar' })
        setImages([])
      } catch (err) {
        setError(`Saved, but the picture failed: ${err instanceof Error ? err.message : 'upload error'}`)
        setBusy(false)
        return
      }
    }
    setOk(true)
    setBusy(false)
    router.refresh()
  }

  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value })

  return (
    <FormShell onSubmit={submit} error={error} status={ok ? 'Saved ✔' : ''} busy={busy} submitLabel="Save profile">
      <div><span className="mb-2 block text-sm font-semibold">Profile picture</span><ImageUploader value={images} onChange={setImages} max={1} /></div>
      <Field id="name" label="Full name"><input id="name" maxLength={80} value={v.full_name} onChange={set('full_name')} className={inputCls} /></Field>
      <Field id="username" label="Username"><input id="username" maxLength={30} pattern="[a-zA-Z0-9_]*" value={v.username} onChange={set('username')} className={inputCls} /></Field>
      <Field id="uni" label="University">
        <select id="uni" value={v.university_id} onChange={set('university_id')} className={inputCls}>
          <option value="">Choose</option>
          {universities.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
      </Field>
      <Field id="phone" label="Phone (optional)"><input id="phone" maxLength={30} value={v.phone} onChange={set('phone')} className={inputCls} /></Field>
      <Field id="bio" label="About you"><textarea id="bio" rows={3} maxLength={500} value={v.bio} onChange={set('bio')} className={`${inputCls} py-3`} /></Field>
    </FormShell>
  )
}
