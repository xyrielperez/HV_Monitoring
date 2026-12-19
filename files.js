(()=>{
 const manager=$('manager'), tiles=$('tiles'), zip=$('zipFiles')
 let items=[],folder='',links=[],generation=0
 const folderIcon='<svg viewBox="0 0 24 24" fill="#dcf5ee" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M2 6a2 2 0 0 1 2-2h5l3 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2zM2 10h20"/></svg>'
 function listing(){
  const q=$('folderSearch').value.trim().toLowerCase()
  let count=0,total=0
  $('folders').innerHTML=data.map((p,i)=>{
   if(![p.way,p.owner||''].some(s=>s.toLowerCase().includes(q)))return ''
   const n=p.events.reduce((sum,e)=>sum+(e.media?.length||0)+Number(!!e.photo),0)
   if($('withFiles').checked&&!n)return ''
   count++;total+=n
   return '<button data-folder="'+i+'">'+folderIcon+'<span>'+esc(p.way)+'<small>'+esc(p.owner||'No owner listed')+' · '+n+(n===1?' file':' files')+'</small></span></button>'
  }).join('')||'<p>No matching folders.</p>'
  $('folderCount').textContent=(demo?'Demo · ':'')+count+' folders · '+total+' files'
 }
 function release(){
  generation++
  tiles.querySelectorAll('video').forEach(v=>v.pause())
  tiles.replaceChildren()
  links.forEach(url=>URL.revokeObjectURL(url));links=[];items=[]
 }
 function directory(){
  release();$('directory').hidden=false;$('folderInfo').hidden=true;listing();manager.scrollTop=0
 }
 $('manageFiles').onclick=()=>{
  $('folderSearch').value='';$('withFiles').checked=false;directory();manager.showModal()
 }
 $('folderSearch').oninput=$('withFiles').onchange=listing
 $('closeFiles').onclick=()=>manager.close()
 manager.onclose=release
 $('backFiles').onclick=directory
 function add(blob,time,status){
  const video=blob.type.startsWith('video/')
  const ext=video?(blob.type.includes('mp4')?'mp4':'webm'):'jpg'
  const name=folder+'-'+time+'-'+(items.length+1)+'.'+ext
  const url=URL.createObjectURL(blob)
  links.push(url);items.push({blob,name,url,time,status,video})
 }
 $('folders').onclick=e=>{
  const btn=e.target.closest('button')
  if(!btn)return
  const p=data[btn.dataset.folder]
  folder=p.way.replace(/[^a-zA-Z0-9_-]/g,'_')
  if(/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(folder))folder='WB-'+folder
  $('directory').hidden=true;$('folderInfo').hidden=false
  $('folderName').textContent=p.way+' · '+(p.owner||'No owner listed')
  $('zipStatus').textContent=''
  for(const event of p.events){
   for(const m of event.media||[])add(m.blob,m.time,event.status)
   if(event.photo){
    const bytes=Uint8Array.from(atob(event.photo.split(',')[1]),s=>s.charCodeAt(0))
    add(new Blob([bytes],{type:'image/jpeg'}),event.time,event.status)
   }
  }
  const videos=items.filter(i=>i.video).length
  $('fileCount').textContent=items.length?(items.length-videos)+' photos · '+videos+' videos · '+(items.reduce((n,i)=>n+i.blob.size,0)/1048576).toFixed(2)+' MB':'No evidence yet. Save a photo or video on this parcel to see it here.'
  zip.disabled=!items.length
  tiles.innerHTML=items.map(({video,url,name,time,status},i)=>'<figure>'+(video?'<video controls playsinline preload="metadata" src="'+url+'"></video>':'<img loading="lazy" alt="Parcel evidence" src="'+url+'">')+tag(status)+'<small>'+stamp(time)+' PHT</small><div class="row between">'+(video?'':'<button data-photo="'+i+'">View</button>')+'<a download="'+name+'" href="'+url+'">Download '+(video?'video':'photo')+'</a></div></figure>').join('')
  manager.scrollTop=0
 }
 tiles.onclick=e=>{
  const item=items[e.target.dataset.photo]
  if(!item)return
  $('bigPhoto').src=$('photoLink').href=item.url;$('photoLink').download=item.name
  $('fullPhoto').showModal()
 }
 $('closePhoto').onclick=()=>$('fullPhoto').close()
 $('fullPhoto').onclose=()=>$('bigPhoto').removeAttribute('src')

 // Store media without recompression. Stream each checksum so large videos
 // can be included as Blob parts without copying their entire contents.
 const crcTable=Uint32Array.from({length:256},(_,n)=>{
  for(let j=0;j<8;j++)n=(n>>>1)^((n&1)?0xedb88320:0)
  return n
 })
 function words(...values){
  const bytes=new Uint8Array(values.length*2),view=new DataView(bytes.buffer)
  values.forEach((n,i)=>view.setUint16(i*2,n,true))
  return bytes
 }
 const long=n=>[n,n>>>16]
 async function archive(entries,root,id){
  const parts=[],central=[]
  let offset=0,dirSize=0
  if(entries.length>=65535||entries.reduce((n,i)=>n+i.blob.size+512,0)>=0xffffffff)throw Error('Folder too large for ZIP. Download files individually.')
  for(const {blob,name,time} of entries){
   let crc=-1
   const reader=blob.stream().getReader()
   while(true){
    if(id!==generation){await reader.cancel();return}
    const {value,done}=await reader.read()
    if(done)break
    for(const b of value)crc=crcTable[(crc^b)&255]^(crc>>>8)
   }
   const path=new TextEncoder().encode(root+'/'+name)
   const d=new Date(time+8*3600000)
   const clock=d.getUTCHours()*2048+d.getUTCMinutes()*32+(d.getUTCSeconds()>>1)
   const date=(d.getUTCFullYear()-1980)*512+(d.getUTCMonth()+1)*32+d.getUTCDate()
   const fields=[20,0,0,clock,date,...long(~crc),...long(blob.size),...long(blob.size),path.length,0]
   const local=words(0x4b50,0x0403,...fields)
   const entry=words(0x4b50,0x0201,20,...fields,0,0,0,0,0,...long(offset))
   parts.push(local,path,blob);central.push(entry,path)
   offset+=local.length+path.length+blob.size;dirSize+=entry.length+path.length
  }
  const end=words(0x4b50,0x0605,0,0,entries.length,entries.length,...long(dirSize),...long(offset),0)
  return new Blob([...parts,...central,end],{type:'application/zip'})
 }
 zip.onclick=async()=>{
  const id=generation,status=$('zipStatus')
  zip.disabled=true;status.textContent='Preparing folder…'
  try{
   const blob=await archive(items,folder,id)
   if(id!==generation)return
   const a=document.createElement('a')
   a.href=URL.createObjectURL(blob);a.download=folder+'.zip';a.textContent='Save '+a.download
   status.replaceChildren(a);a.click()
   setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},120000)
  }catch(err){if(id===generation)status.textContent='Unable to create ZIP. Download files individually.'}
  finally{if(id===generation)zip.disabled=false}
 }
})()
