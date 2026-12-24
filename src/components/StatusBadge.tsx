import { STATUS_LABEL, STATUS_STYLE } from '@/lib/orders'

export default function StatusBadge({ status }: { status: string }) {
  return <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-bold ${STATUS_STYLE[status] ?? 'bg-slate-100 text-slate-700'}`}>{STATUS_LABEL[status] ?? status}</span>
}
