// datetime-local gives "YYYY-MM-DDTHH:mm" in the browser's local zone.
// The backend needs UTC with an explicit offset, which toISOString() gives.
export function localInputToIso(value: string): string {
  return new Date(value).toISOString()
}

export function isoToLocalInput(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function formatLocal(iso: string | null, lang: 'en' | 'ar'): string {
  return iso ? new Date(iso).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' }) : ''
}
