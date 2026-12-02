// "45s", "12m 5s", "3h 12m 5s", "2d 3h 12m". Seconds drop out once there are
// days to report; they only make the number longer.
export function formatDuration(ms) {
  const total = Math.max(0, Math.floor((ms || 0) / 1000))
  const d = Math.floor(total / 86400)
  const h = Math.floor((total % 86400) / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (d > 0) return `${d}d ${h}h ${m}m`
  if (h > 0) return `${h}h ${m}m ${s}s`
  if (m > 0) return `${m}m ${s}s`
  return `${s}s`
}
