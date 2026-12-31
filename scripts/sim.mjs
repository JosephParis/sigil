// Play a batch of seeded runs and print how they went.
//
//   npm run sim -- --policy careful --runs 2000
//   npm run sim -- --policy careful --runs 1000 --kit bow:4+arrow:4+arrow:4
//   npm run sim -- --policy careful --runs 1000 --start axe:4+axe:5+potion:4
//
// --kit adds cards to the standard kit; --start replaces it.
//
// Vite loads the modules because the game's imports leave off extensions, which
// node alone refuses. Runs split across processes; the result does not change.

import { fork } from 'node:child_process'
import { availableParallelism } from 'node:os'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const args = Object.fromEntries(
  process.argv.slice(2).join(' ').split('--').filter(Boolean).map(a => a.trim().split(/[ =]+/)))
const policy = args.policy || 'greedy'
const runs = Number(args.runs || 2000)
const seed = Number(args.seed || 1)
const kit = args.kit || ''
const start = args.start || ''
const jobs = Math.min(runs, Number(args.jobs || Math.max(1, availableParallelism() - 1)))

const server = await createServer({
  configFile: false,
  root: fileURLToPath(new URL('..', import.meta.url)),
  server: { middlewareMode: true, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: 'error',
})
const report = await server.ssrLoadModule('/sim/report.js')

if (process.send) {
  process.send(report.shard({ policy, runs, seed, kit, start }))
  await server.close()
  process.disconnect()
} else {
  const size = Math.ceil(runs / jobs)
  const shards = Array.from({ length: jobs }, (_, i) => ({ from: i * size, count: Math.min(size, runs - i * size) }))
    .filter(s => s.count > 0)
  const records = (await Promise.all(shards.map(s => new Promise((resolve, reject) => {
    const child = fork(fileURLToPath(import.meta.url),
      ['--policy', policy, '--runs', String(s.count), '--seed', String(seed + s.from), ...(kit ? ['--kit', kit] : []), ...(start ? ['--start', start] : [])])
    let records = null
    child.on('message', m => { records = m })
    child.on('exit', code => (records ? resolve(records) : reject(new Error(`a shard exited with ${code}`))))
  })))).flat()
  console.log(`${policy}, seeds ${seed}-${seed + runs - 1}${start ? `, start ${start}` : ''}${kit ? `, kit + ${kit}` : ''}`)
  console.log(report.summarize(records))
  await server.close()
}
