const letters = 'abcdefghijklmnopqrstuvwxyz0123456789'

/** A short random id, 12 characters. */
export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  let id = ''
  for (const b of bytes) id += letters[b % 36]
  return id
}
