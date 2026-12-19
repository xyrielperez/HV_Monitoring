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
  const sw=navigator.serviceWorker
  const status=$('updateStatus'),button=$('checkUpdate')
  let controller=sw.controller
  function available(){
   $('upgradeBanner').hidden=false
   status.textContent='Update ready. Close this panel and tap Reload app.'
   $('offlineState').textContent='Update ready'
  }
  sw.addEventListener('controllerchange',()=>{
   if(controller&&controller!==sw.controller)available()
   controller=sw.controller
  })
  const registration=sw.register('./sw.js',{updateViaCache:'none'})
  registration.then(()=>sw.ready).then(()=>{
   if($('upgradeBanner').hidden)$('offlineState').textContent='Ready offline'
  }).catch(()=>{$('offlineState').textContent='Offline setup failed. Reconnect and reload.'})
  async function check(){
   if(button.disabled)return
   button.disabled=true
   status.textContent='Checking for updates…'
   try{
    const reg=await registration
    await reg.update()
    if(!$('upgradeBanner').hidden)return available()
    const worker=reg.installing||reg.waiting
    if(!worker){status.textContent='Up to date.';return}
    status.textContent='Downloading update…'
    worker.addEventListener('statechange',()=>{
     if(worker.state==='activated')available()
     if(worker.state==='redundant')status.textContent='Update failed. Reconnect and try again.'
    })
   }catch{status.textContent='Unable to check. Connect to the internet and try again.'}
   finally{button.disabled=false}
  }
  button.onclick=check
  window.addEventListener('online',check)
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&navigator.onLine)check()})
 }else{
  $('checkUpdate').hidden=true
  $('offlineState').textContent='Open the HTTPS site to enable offline installation.'
 }
})()
