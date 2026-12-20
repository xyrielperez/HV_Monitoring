const build = 23
const prefix = 'parcelguard-shell-',
  cacheName = prefix + build
const core = [
  'index.html',
  'css/app.css',
  'css/phone.css',
  'js/shared.js',
  'js/storage.js',
  'js/register.js',
  'js/parcels.js',
  'js/camera.js',
  'js/navigation.js',
  'js/import.js',
  'js/mobile.js',
  'js/transfer.js',
  'js/files.js',
  'js/scan.js',
  'js/start.js',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
  'Waybill-template.xlsx',
]
const extras = [
  'vendor/xlsx.full.min.js',
  'vendor/scan/zxing.min.js',
  'vendor/scan/tesseract.min.js',
  'vendor/scan/worker.min.js',
  'vendor/scan/tesseract-core-lstm.wasm.js',
  'vendor/scan/eng.traineddata.gz',
]
const url = (path) => new URL(path, self.location).href
async function download(cache, path) {
  const response = await fetch(url(path) + '?build=' + build, { cache: 'reload' })
  if (!response.ok) throw Error(path)
  if (
    path === 'index.html' &&
    !(await response.clone().text()).includes('data-build="' + build + '"')
  )
    throw Error('Stale dashboard')
  await cache.put(url(path), response)
}
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName)
      await Promise.all(core.map((path) => download(cache, path)))
      await self.skipWaiting()
    })(),
  ),
)
let pending
async function complete(cache) {
  return (await Promise.all(extras.map((path) => cache.match(url(path))))).every(Boolean)
}
function fill() {
  if (pending) return pending
  pending = (async () => {
    const cache = await caches.open(cacheName)
    const previous = (await caches.keys()).filter((n) => n.startsWith(prefix) && n !== cacheName)
    await Promise.allSettled(
      extras.map(async (path) => {
        if (await cache.match(url(path))) return
        // The scanner and spreadsheet libraries are unchanged since version 4.
        for (const name of previous) {
          const saved = await caches.match(url(path), { cacheName: name, ignoreSearch: true })
          if (saved) {
            await cache.put(url(path), saved)
            return
          }
        }
        await download(cache, path)
      }),
    )
    if (await complete(cache)) for (const name of previous) await caches.delete(name)
    for (const client of await self.clients.matchAll()) client.postMessage('offline-status')
  })().finally(() => {
    pending = null
  })
  return pending
}
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      await self.clients.claim()
      await fill()
    })(),
  ),
)
self.addEventListener('message', (event) => {
  if (event.data === 'version')
    event.waitUntil(
      (async () => {
        event.ports[0].postMessage({
          build,
          complete: await complete(await caches.open(cacheName)),
        })
      })(),
    )
  if (event.data === 'retry') event.waitUntil(fill())
})
self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET' || !req.url.startsWith(self.registration.scope)) return
  const path = req.url.slice(self.registration.scope.length).split('?')[0] || 'index.html'
  if (!core.includes(path) && !extras.includes(path)) return
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName)
      return (await cache.match(url(path))) || fetch(req)
    })(),
  )
})
