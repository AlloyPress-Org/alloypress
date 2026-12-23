// One-time IndexNow backfill from the live sitemap (DB thodaadhu).
//   node scripts/indexnow-backfill.mjs                 -> count only, nothing sent
//   node scripts/indexnow-backfill.mjs --send --limit=100  -> test batch
//   node scripts/indexnow-backfill.mjs --send --skip=100   -> the rest
import { appendFileSync } from 'node:fs'

const SITE = 'https://alloypress.com'
const HOSTS = ['alloypress.com', 'media.alloypress.com']
const arg = (n, d) => Number(process.argv.find((a) => a.startsWith(`--${n}=`))?.split('=')[1] ?? d)
const send = process.argv.includes('--send')
const key = process.env.INDEXNOW_KEY
if (send && !key) throw new Error('INDEXNOW_KEY set pannunga')

const decode = (s) => s.trim().replace(/^<!\[CDATA\[|\]\]>$/g, '').replace(/&amp;/g, '&')
const pages = new Set()
const images = new Set()
const seen = new Set()

async function read(url) {
  if (seen.has(url)) return
  seen.add(url)
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url} -> ${res.status}`)
  const xml = await res.text()
  const locs = [...xml.matchAll(/<loc>([\s\S]*?)<\/loc>/g)].map((m) => decode(m[1]))
  if (xml.includes('<sitemapindex')) for (const l of locs) await read(l)
  else locs.forEach((l) => pages.add(l))
  for (const m of xml.matchAll(/<image:loc>([\s\S]*?)<\/image:loc>/g)) images.add(decode(m[1]))
}

await read(`${SITE}/sitemap.xml`)

// news + blogs first, then other pages, images last
const rank = (u) => (/\/(news|blogs)\//.test(u) ? 0 : 1)
const all = [...[...pages].sort((a, b) => rank(a) - rank(b)), ...images].filter(
  (u) => HOSTS.includes(new URL(u).host) && !u.includes('/wp-content/'),
)
console.log(`pages=${pages.size} images=${images.size} eligible=${all.length}`)

const skip = arg('skip', 0)
const batch = all.slice(skip, skip + arg('limit', Infinity))
if (!send) process.exit(0)

for (const host of HOSTS) {
  const list = batch.filter((u) => new URL(u).host === host)
  for (let i = 0; i < list.length; i += 10000) {
    const urlList = list.slice(i, i + 10000)
    const res = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host, key, urlList }),
    })
    const at = new Date().toISOString()
    console.log(`${host}: ${urlList.length} URLs -> ${res.status}`)
    appendFileSync('indexnow-backfill.log', urlList.map((u) => `${at}\t${res.status}\t${u}`).join('\n') + '\n')
    if (!res.ok) process.exit(1)
    await new Promise((r) => setTimeout(r, 5000))
  }
}