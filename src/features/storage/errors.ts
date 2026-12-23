/** Is the browser out of room? The name differs between browsers. */
export function isFull(e: unknown): boolean {
  for (let x = e as { name?: string; inner?: unknown; cause?: unknown } | undefined, i = 0; x && i < 5; i++) {
    if (x.name === 'QuotaExceededError' || x.name === 'NS_ERROR_DOM_QUOTA_REACHED') return true
    x = (x.inner ?? x.cause) as typeof x
  }
  return false
}
/** For messages a person should read as they are. */
export class PlainError extends Error {}
export const message = (e: unknown, fallback: string) => (e instanceof PlainError ? e.message : isFull(e) ? 'There is no room left on this device for that.' : fallback)
