// How long ago a time was, in the largest whole unit.
export default function ago (at, now = Date.now()) {
  const minutes = Math.floor(Math.max(0, now - at) / 60000)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)

  if (minutes < 1) return 'just now'
  if (hours < 1) return `${minutes} min ago`
  if (days < 1) return `${hours} hour${hours === 1 ? '' : 's'} ago`

  return `${days} day${days === 1 ? '' : 's'} ago`
}
