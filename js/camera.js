const camera = $('camera'),
  live = $('live'),
  canvas = $('frame'),
  ctx = canvas.getContext('2d')
let clips = [],
  urls = [],
  stream,
  watch,
  fix,
  bearing,
  animation,
  session = 0,
  recorder,
  started,
  base
function gallery(items) {
  return items
    .map((item, i) => {
      const url = URL.createObjectURL(item.blob)
      urls.push(url)
      const video = item.blob.type.startsWith('video'),
        ext = video ? (item.blob.type.includes('mp4') ? 'mp4' : 'webm') : 'jpg'
      return (
        '<figure>' +
        (video
          ? '<video controls playsinline src="' + url + '"></video>'
          : '<img alt="Parcel evidence" src="' + url + '">') +
        '<small>' +
        esc(item.lines.join(' · ')) +
        '</small><div class="row between"><a href="' +
        url +
        '" download="parcel-' +
        fileStamp(item.time) +
        '-' +
        (i + 1) +
        '.' +
        ext +
        '">Download ' +
        ext.toUpperCase() +
        '</a>' +
        (items === clips ? '<button type="button" data-remove="' + i + '">Remove</button>' : '') +
        '</div></figure>'
      )
    })
    .join('')
}
let reviewUrls = []
function review() {
  reviewUrls.forEach((url) => URL.revokeObjectURL(url))
  const start = urls.length
  $('captures').innerHTML = gallery(clips)
  reviewUrls = urls.splice(start)
}
$('captures').onclick = (e) => {
  if (e.target.dataset.remove !== undefined) {
    clips.splice(+e.target.dataset.remove, 1)
    review()
  }
}
function clearCaptures() {
  $('modal')
    .querySelectorAll('video')
    .forEach((v) => v.pause())
  urls.forEach((url) => URL.revokeObjectURL(url))
  urls = []
  clips = []
  review()
}
$('modal').addEventListener('close', clearCaptures)
function orientation(e) {
  if (Number.isFinite(e.webkitCompassHeading)) bearing = e.webkitCompassHeading
  else if (e.absolute && Number.isFinite(e.alpha)) bearing = 360 - e.alpha
}
let finishing = false,
  pendingPhotos = 0
function captureCount() {
  const photos = clips.filter((c) => c.blob?.type.startsWith('image/')).length
  const videos = clips.length - photos - pendingPhotos
  $('captureCount').textContent =
    photos +
    ' photos · ' +
    videos +
    ' videos · ' +
    (finishing
      ? 'Finishing…'
      : pendingPhotos
        ? 'Processing ' + pendingPhotos
        : 'Next #' + base.index)
}
function nextIndex() {
  base.index = String(Number(base.index) + 1)
  f.seq.value = base.index
}
function stopCamera() {
  if (recorder || pendingPhotos) {
    finishing = true
    $('snap').disabled = $('cancelCam').disabled = true
    if (recorder?.state === 'recording') $('record').click()
    captureCount()
    return
  }
  if (!camera.open) return
  session++
  cancelAnimationFrame(animation)
  stream?.getTracks().forEach((t) => t.stop())
  stream = null
  live.srcObject = null
  if (watch != null) navigator.geolocation.clearWatch(watch)
  watch = null
  fix = null
  bearing = null
  for (const name of ['deviceorientationabsolute', 'deviceorientation'])
    window.removeEventListener(name, orientation)
  camera.close()
  review()
  if ($('cameraError').textContent) $('error').textContent = $('cameraError').textContent
}
function draw() {
  const time = Date.now(),
    w = canvas.width,
    h = canvas.height
  ctx.drawImage(live, 0, 0, w, h)
  const lines = [stamp(time) + ' PHT']
  const gps = fix && Math.abs(time - fix.timestamp) < 30000 ? fix.coords : null
  if (gps)
    lines.push(
      Math.abs(gps.latitude).toFixed(6) +
        (gps.latitude < 0 ? 'S' : 'N') +
        ' ' +
        Math.abs(gps.longitude).toFixed(6) +
        (gps.longitude < 0 ? 'W' : 'E'),
    )
  if (bearing != null) {
    const deg = Math.round(bearing + (screen.orientation?.angle ?? 0) + 360) % 360
    lines.push(deg + '° ' + ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8])
  }
  lines.push(...base.address.filter(Boolean))
  if (Number.isFinite(gps?.altitude)) lines.push('Altitude: ' + gps.altitude.toFixed(1) + ' m')
  if (base.place) lines.push(base.place)
  lines.push('Index number: ' + base.index, base.way + ' · ' + base.status)
  const size = Math.min(w / 28, h / 26),
    gap = size * 1.24
  ctx.save()
  ctx.textAlign = 'right'
  ctx.fillStyle = 'white'
  ctx.shadowColor = 'black'
  ctx.shadowBlur = 5
  ctx.shadowOffsetY = 1
  ctx.font = '500 ' + size + 'px Arial'
  lines.forEach((s, i) =>
    ctx.fillText(s, w - size * 0.55, h - size * 0.6 - gap * (lines.length - i - 1), w * 0.95),
  )
  ctx.restore()
  $('sensors').textContent =
    (gps ? 'GPS ±' + Math.round(gps.accuracy) + ' m' : 'GPS unavailable or pending') +
    ' · ' +
    (bearing == null ? 'Compass unavailable' : 'Compass active')
  return { time, lines }
}
function loop() {
  if (!stream) return
  if (live.readyState >= 2) draw()
  if (recorder && recorder.state === 'recording')
    $('record').textContent = 'Stop · ' + Math.floor((Date.now() - started) / 1000) + 's'
  animation = requestAnimationFrame(loop)
}
$('launch').onclick = async () => {
  const way = current?.way || f.way.value.trim().toUpperCase(),
    place = current ? f.place.value.trim() : ''
  if (!f.seq.reportValidity()) return
  if (!way) {
    f.way.focus()
    $('error').textContent = 'Enter the waybill before capture.'
    return
  }
  $('error').textContent = ''
  base = {
    way,
    place,
    status: f.status.value,
    address: [f.town.value.trim(), f.region.value.trim()],
    index: f.seq.value,
  }
  const id = ++session
  finishing = false
  $('cancelCam').disabled = false
  $('cameraError').textContent = ''
  captureCount()
  camera.showModal()
  $('sensors').textContent = 'Opening camera…'
  canvas.hidden = true
  $('snap').disabled = $('record').disabled = true
  try {
    const perm = window.DeviceOrientationEvent?.requestPermission?.().catch(() => null)
    const source = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    })
    if (id !== session) {
      source.getTracks().forEach((t) => t.stop())
      return
    }
    stream = source
    live.srcObject = source
    await live.play()
    if (id !== session) return
    canvas.width = live.videoWidth
    canvas.height = live.videoHeight
    canvas.hidden = false
    for (const name of ['deviceorientationabsolute', 'deviceorientation'])
      window.addEventListener(name, orientation)
    watch = navigator.geolocation?.watchPosition(
      (p) => {
        if (id === session) fix = p
      },
      () => {
        if (id === session) fix = null
      },
      { enableHighAccuracy: true, maximumAge: 0 },
    )
    $('snap').disabled = false
    $('record').disabled = !(window.MediaRecorder && canvas.captureStream)
    loop()
  } catch (err) {
    if (id === session) {
      stopCamera()
      $('error').textContent = 'Camera unavailable. Allow camera access and use HTTPS or localhost.'
    }
  }
}
function completeCapture() {
  captureCount()
  if (finishing || document.hidden) {
    stopCamera()
    return
  }
  $('snap').disabled = false
  $('record').disabled = pendingPhotos > 0 || !(window.MediaRecorder && canvas.captureStream)
}
$('snap').onclick = () => {
  // Reserve the stamp and position before JPEG encoding so rapid taps retain their order.
  const item = { ...base, ...draw() }
  clips.push(item)
  pendingPhotos++
  nextIndex()
  captureCount()
  $('record').disabled = true
  canvas.animate?.([{ opacity: 0.45 }, { opacity: 1 }], { duration: 120 })
  const ready = (blob) => {
    pendingPhotos--
    if (blob?.size) item.blob = blob
    else {
      clips.splice(clips.indexOf(item), 1)
      $('cameraError').textContent = 'Photo #' + item.index + ' failed. Please retake it.'
    }
    completeCapture()
  }
  try {
    canvas.toBlob(ready, 'image/jpeg', 0.92)
  } catch {
    ready(null)
  }
}
$('record').onclick = () => {
  if (recorder) {
    $('record').disabled = true
    if (recorder.state === 'recording') recorder.stop()
    return
  }
  let output
  try {
    const item = { ...base, ...draw() },
      chunks = []
    output = canvas.captureStream(24)
    const video = new MediaRecorder(output, { videoBitsPerSecond: 2500000 })
    recorder = video
    let failed = false
    video.onerror = () => {
      failed = true
    }
    video.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data)
    }
    video.onstop = () => {
      output.getTracks().forEach((t) => t.stop())
      const blob = new Blob(chunks, { type: chunks[0]?.type || video.mimeType })
      if (!failed && blob.size) {
        clips.push({ ...item, blob })
        nextIndex()
      } else $('cameraError').textContent = 'Video #' + item.index + ' failed. Please retake it.'
      recorder = null
      $('record').textContent = 'Record video'
      completeCapture()
    }
    video.start(1000)
    started = item.time
    $('snap').disabled = true
    $('record').textContent = 'Stop · 0s'
  } catch {
    output?.getTracks().forEach((t) => t.stop())
    recorder = null
    $('cameraError').textContent = 'Recording unavailable on this browser.'
    $('record').disabled = true
  }
}
$('cancelCam').onclick = stopCamera
camera.oncancel = (e) => {
  e.preventDefault()
  stopCamera()
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden && camera.open) stopCamera()
})

$('photo').onchange = () => {
  URL.revokeObjectURL(previewURL)
  const file = $('photo').files[0]
  $('preview').hidden = !file
  if (file) $('preview').src = previewURL = URL.createObjectURL(file)
}
async function photo(e, way) {
  const img = $('preview')
  await img.decode()
  const c = document.createElement('canvas'),
    ctx = c.getContext('2d')
  c.width = 1200
  c.height = Math.round((1200 * img.naturalHeight) / img.naturalWidth) + 144
  ctx.fillStyle = '#112540'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(img, 0, 0, c.width, c.height - 144)
  ctx.fillStyle = 'white'
  ctx.font = 'bold 30px sans-serif'
  ;[way + ' · ' + e.status, e.place, stamp(e.time) + ' PHT'].forEach((s, i) =>
    ctx.fillText(s, 24, c.height - 102 + i * 42, 1152),
  )
  const url = c.toDataURL('image/jpeg', 0.84)
  if (url === 'data:,') throw Error()
  return url
}
