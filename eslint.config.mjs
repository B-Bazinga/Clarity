import next from 'eslint-config-next/core-web-vitals'
import ts from 'eslint-config-next/typescript'

const forbid = (files, patterns, message) => ({
  files,
  rules: { 'no-restricted-imports': ['error', { patterns: [{ group: patterns, message }] }] },
})

export default [
  { ignores: ['.next', 'out', 'design', 'node_modules', 'public'] },
  ...next,
  ...ts,
  { rules: { '@next/next/no-img-element': 'off' } },
  // The borders that keep the parts independent.
  forbid(['src/features/document/**'], ['react*', 'konva*', 'dexie*', 'zustand*', '@/features/s*', '@/features/e*', '@/components/*'], 'The document model stands on its own.'),
  forbid(['src/features/scene/**', 'src/features/export/**'], ['react*', 'konva*', '@/components/*', '@/features/editor/*'], 'Drawing works from the document, never from the screen.'),
  forbid(['src/components/**'], ['dexie*', '@/features/storage/db'], 'Screens talk to the storage functions, not to the database.'),
]
