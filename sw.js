const prefix='parcelguard-shell-',cacheName=prefix+'7'
const files=['./','./index.html','./import.js','./mobile.js','./files.js','./transfer.js','./scan.js','./vendor/scan/zxing.min.js','./vendor/scan/tesseract.min.js','./vendor/scan/worker.min.js','./vendor/scan/tesseract-core-lstm.wasm.js','./vendor/scan/eng.traineddata.gz','./manifest.webmanifest','./icon-192.png','./icon-512.png','./vendor/xlsx.full.min.js','./Waybill-template.xlsx']
self.addEventListener('install',event=>event.waitUntil(
 caches.open(cacheName).then(cache=>cache.addAll(files.map(path=>{
   const url=new URL(path,self.location)
   url.searchParams.set('build',cacheName)
   return new Request(url,{cache:'reload'})
 }))).then(()=>self.skipWaiting())
))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==cacheName)await caches.delete(name)
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const req=event.request
 if(req.method!=='GET'||!req.url.startsWith(self.registration.scope))return
 event.respondWith((async()=>{
  const cache=await caches.open(cacheName)
  return await cache.match(req,{ignoreSearch:true})||fetch(req)
 })())
})
