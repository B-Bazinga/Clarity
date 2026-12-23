import type { StyleId } from '@/features/document/types'
/** Names only, so pages that just show the templates do not load what is in them. */
export const TEMPLATES: { id: string; name: string; style: StyleId; bg: string }[] = [
  { id: 'annual', name: 'Annual Vision Board', style: 'editorial', bg: '#FFFFFF' },
  { id: 'travel', name: 'Travel Dreams', style: 'scrapbook', bg: '#BCDDE3' },
  { id: 'career', name: 'Career and Growth', style: 'minimalist', bg: '#F4F4F2' },
  { id: 'money', name: 'Financial Freedom', style: 'own', bg: '#1D3557' },
  { id: 'fitness', name: 'Fitness and Health', style: 'colourful', bg: '#E2604A' },
  { id: 'home', name: 'Dream Home', style: 'own', bg: '#EFE4CF' },
  { id: 'growth', name: 'Personal Development', style: 'editorial', bg: '#F1B5AB' },
  { id: 'lifestyle', name: 'Lifestyle Goals', style: 'own', bg: '#FCFBF7' },
  { id: 'bucket', name: 'Bucket List', style: 'scrapbook', bg: '#142238' },
]
