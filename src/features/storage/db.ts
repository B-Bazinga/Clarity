import Dexie, { type Table } from 'dexie'
import type { Id, Project } from '@/features/document/types'

/** What the boards page needs, without opening the boards themselves. */
export type BoardRow = {
  id: Id; name: string; created: number; updated: number
  pinned: 0 | 1
  /** When it was thrown away. Kept for 30 days. */
  deleted?: number
  things: number
  pages: { id: Id; name: string }[]
  color: string
  /** A light, plain board: its picture has no background, so it can sit on any light colour. */
  clear?: boolean
  assets: Id[]
}
export type DocumentRow = { id: Id; project: unknown; previous?: unknown; savedAt: number }
export type AssetRow = { id: Id; blob: Blob; mime: string; w: number; h: number; size: number; name: string; added: number }
export type ThumbRow = { id: Id; small: Blob; medium: Blob }
export type PreviewRow = { id: Id; blob: Blob }

class ClarityDB extends Dexie {
  boards!: Table<BoardRow, Id>
  documents!: Table<DocumentRow, Id>
  assets!: Table<AssetRow, Id>
  thumbs!: Table<ThumbRow, Id>
  previews!: Table<PreviewRow, Id>

  constructor() {
    super('clarity')
    this.version(1).stores({
      boards: 'id, updated, *assets',
      documents: 'id',
      assets: 'id, added',
      thumbs: 'id',
      previews: 'id',
    })
  }
}
export const db = new ClarityDB()
export type { Project }
