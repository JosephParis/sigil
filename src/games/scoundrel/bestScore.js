// The player's best score, kept on its own so that it outlives the 200 runs
// history holds. cloudSync.js syncs the same key.
const BEST_KEY = 'scoundrel:bestScore'

export function readBestScore() {
  try { return Number.parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0 } catch { return 0 }
}

// A run the Dev overrides touched does not count, as it does not on the boards.
export function recordBestScore(record) {
  const total = record.dev ? 0 : record.score?.total || 0
  if (total <= readBestScore()) return
  try { localStorage.setItem(BEST_KEY, String(total)) } catch { /* storage off */ }
}
