/** Optional Spark writeToken. Prefer the env var; otherwise copy from an existing doc at runtime. */
export function getWriteToken(): string | null {
  const t = import.meta.env.VITE_FIREBASE_WRITE_TOKEN as string | undefined
  if (!t || t.includes('YOUR_') || t.length < 8) return null
  return t
}
