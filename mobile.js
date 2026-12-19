(()=>{
 const installed=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone
 const storage=navigator.storage
 const persist=async()=>{
  try{if(storage?.persist && !(await storage.persisted()))await storage.persist()}catch{}
 }
 let promptEvent
 const update=async()=>{
  $('installApp').hidden=!promptEvent||installed()
  $('instructions').hidden=!!installed()
  $('device').textContent=installed()?'Storage':'Install app'
  try{
   const estimate=await storage.estimate()
   const granted=await storage.persisted?.()
   const mb=n=>(n/1048576).toLocaleString(undefined,{maximumFractionDigits:1})+' MB'
   $('usage').textContent=mb(estimate.usage)+' used of '+mb(estimate.quota)+' browser quota on this site. '+(granted?'Persistent storage granted.':'Storage may be reclaimed when space runs low.')
   $('protect').hidden=granted||!storage.persist
  }catch{$('usage').textContent='Storage estimate unavailable.'}
 }
 $('device').onclick=()=>{update();$('deviceInfo').showModal()}
 $('protect').onclick=async()=>{await persist();await update();if(!$('protect').hidden)$('protect').textContent='Persistence unavailable · Retry'}
 $('installApp').onclick=async()=>{
  const pending=promptEvent
  if(!pending)return
  promptEvent=null
  await pending.prompt();await pending.userChoice;update()
 }
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptEvent=e;update()})
 window.addEventListener('appinstalled',()=>{promptEvent=null;persist();update()})
 if(installed())persist()
 $('form').addEventListener('submit',persist)
 $('commit').addEventListener('click',persist)
 update()
 if('serviceWorker' in navigator&&location.protocol!=='file:'){
  navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{
   $('offlineState').textContent='Ready offline'
  }).catch(()=>{$('offlineState').textContent='Offline setup failed. Reconnect and reload.'})
 }else $('offlineState').textContent='Open the HTTPS site to enable offline installation.'
})()
