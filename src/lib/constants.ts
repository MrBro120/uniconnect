export const CATEGORIES = [
  'Electronics',
  'Books & Notes',
  'Fashion',
  'Rooms & Hostels',
  'Furniture',
  'Sports & Fitness',
  'Food & Drinks',
  'Other',
] as const

export const SERVICE_CATEGORIES = [
  'Tutoring',
  'Graphic Design',
  'Photography',
  'Writing & Editing',
  'Tech & Coding',
  'Beauty & Hair',
  'Repairs',
  'Other',
] as const

export const CONDITIONS = [
  { value: 'new', label: 'New' },
  { value: 'like_new', label: 'Like new' },
  { value: 'good', label: 'Good' },
  { value: 'fair', label: 'Fair' },
] as const

export const JOB_TYPES = [
  { value: 'part_time', label: 'Part time' },
  { value: 'internship', label: 'Internship' },
  { value: 'full_time', label: 'Full time' },
  { value: 'contract', label: 'Contract' },
] as const

// Upload rules (also enforced on the server in /api/uploads/sign and /complete)
export const ALLOWED_IMAGE_TYPES = ['image/webp', 'image/jpeg', 'image/png'] as const
export const MAX_IMAGE_BYTES = 1_500_000 // after compression
export const MAX_RAW_IMAGE_BYTES = 12_000_000 // what a user may pick from their phone
export const MAX_IMAGE_DIMENSION = 1600
export const MAX_IMAGES_PER_PRODUCT = 6
export const MAX_IMAGES_PER_SERVICE = 5
export const MAX_IMAGES_PER_POST = 4
export const MAX_PDF_BYTES = 3_000_000

export const UPLOAD_PREFIX = {
  product: 'products',
  profile: 'users/profile',
  post: 'community/posts',
  lostfound: 'lost-found',
  event: 'events/posters',
  service: 'services/portfolios',
  resume: 'documents/resumes',
} as const

export type UploadPurpose = keyof typeof UPLOAD_PREFIX

export const DEFAULT_CURRENCY = process.env.NEXT_PUBLIC_CURRENCY || 'UGX'

export const CONDITION_LABEL: Record<string, string> = Object.fromEntries(CONDITIONS.map((c) => [c.value, c.label]))
