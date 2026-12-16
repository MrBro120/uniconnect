import 'server-only'

// Simple in-memory limiter. It is best-effort: each serverless instance keeps its own counter.
// Before a large public launch, swap this for a shared store (for example Upstash Redis free tier).
const buckets = new Map<string, { count: number; resetAt: number }>()

export function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now()
  const entry = buckets.get(key)
  if (!entry || entry.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return true
  }
  entry.count += 1
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (v.resetAt < now) buckets.delete(k)
  }
  return entry.count <= limit
}
