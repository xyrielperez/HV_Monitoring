const pcTransfer = (() => {
  const msg = $('pcMessage'),
    send = $('sendNow'),
    ip = $('pcIP'),
    code = $('pcCode'),
    bar = $('bulkProgress')
  let currentJob
  const bytes = (s) => Uint8Array.from(s.match(/../g) || [], (v) => parseInt(v, 16))
  const text = (s) => new TextEncoder().encode(s)
  function privateIP(s) {
    const parts = s.split('.')
    if (parts.length !== 4 || parts.some((n) => !/^([1-9]\d{0,2}|0)$/.test(n) || Number(n) > 255))
      return false
    const [a, b] = parts.map(Number)
    return a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31)
  }
  function clearFallback() {
    const a = $('savePG')
    if (a.hasAttribute('href')) {
      URL.revokeObjectURL(a.href)
      a.removeAttribute('href')
    }
    $('manualPC').hidden = true
  }
  function reset() {
    document.querySelector('nav.actions').inert = false
    const old = currentJob
    currentJob = null
    old?.xhr?.abort()
    code.value = ''
    clearFallback()
  }
  $('bulkZip').addEventListener('close', reset)
  $('bulkZip').addEventListener('reset-transfer', reset)
  $('pairScan').onclick = () => $('pairImage').click()
  $('pairImage').onchange = async () => {
    const job = currentJob,
      file = $('pairImage').files[0]
    if (!file) return
    $('pairImage').value = ''
    const url = URL.createObjectURL(file)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      if (job !== currentJob) return
      const c = document.createElement('canvas'),
        scale = Math.min(1, 1600 / Math.max(img.width, img.height))
      c.width = img.width * scale
      c.height = img.height * scale
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      const z = ZXing,
        bitmap = new z.BinaryBitmap(
          new z.HybridBinarizer(new z.HTMLCanvasElementLuminanceSource(c)),
        )
      const result = new z.QRCodeReader().decode(bitmap).getText()
      const match = /^PG1:([\d.]+):([a-f0-9]{32})$/.exec(result)
      if (!match || !privateIP(match[1])) throw Error()
      ip.value = match[1]
      code.value = match[2]
      msg.textContent = 'PC details scanned. Confirm the address before uploading.'
    } catch {
      msg.textContent = 'Could not read the QR. Frame just one code or enter the details manually.'
    } finally {
      URL.revokeObjectURL(url)
    }
  }
  async function encrypt(job, token) {
    const blob = job.blob,
      header = new Uint8Array(20)
    crypto.getRandomValues(header.subarray(0, 16))
    new DataView(header.buffer).setUint32(16, blob.size)
    const api = crypto.subtle
    const master = await api.importKey('raw', bytes(token), 'HKDF', false, ['deriveBits'])
    const keys = await api.deriveBits(
      { name: 'HKDF', hash: 'SHA-256', salt: header.slice(0, 16), info: text('ParcelGuard-v1') },
      master,
      384,
    )
    const key = await api.importKey('raw', keys.slice(0, 16), 'AES-GCM', false, ['encrypt'])
    job.proof = await api.importKey(
      'raw',
      keys.slice(16),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify'],
    )
    const chunks = [header],
      size = 2 * 1024 * 1024
    bar.max = blob.size
    for (let offset = 0; offset < blob.size; offset += size) {
      if (job !== currentJob) return
      const iv = new Uint8Array(12)
      new DataView(iv.buffer).setUint32(8, offset / size)
      const plain = await blob.slice(offset, offset + size).arrayBuffer()
      const sealed = await api.encrypt({ name: 'AES-GCM', iv, additionalData: header }, key, plain)
      chunks.push(new Blob([sealed]))
      bar.value = offset + plain.byteLength
    }
    return new Blob(chunks, { type: 'application/octet-stream' })
  }
  function upload(job, url, body) {
    return new Promise((resolve, reject) => {
      const x = (job.xhr = new XMLHttpRequest())
      x.open('POST', url + 'receive')
      x.timeout = 2700000
      x.upload.onprogress = (e) => {
        bar.value = e.loaded
        msg.textContent =
          e.loaded === body.size
            ? 'Waiting for PC confirmation…'
            : 'Uploading ' + Math.round((e.loaded * 100) / body.size) + '%'
      }
      x.onload = () =>
        x.status === 200 ? resolve(x.responseText) : reject(new Error(String(x.status)))
      x.onerror = x.ontimeout = x.onabort = () => reject(new Error('connection'))
      x.send(body)
    })
  }
  send.onclick = async () => {
    const job = currentJob,
      addr = ip.value.trim(),
      token = code.value.replace(/[\s-]/g, '').toLowerCase()
    if (!privateIP(addr) || !/^[a-f0-9]{32}$/.test(token)) {
      msg.textContent = 'Enter a private IPv4 address and the 32-character code from the PC.'
      return
    }
    clearFallback()
    send.disabled = ip.disabled = code.disabled = $('pairScan').disabled = true
    document.querySelector('nav.actions').inert = true
    bar.hidden = false
    bar.value = 0
    const url = 'http://' + addr + ':8765/'
    let body
    try {
      msg.textContent = 'Encrypting ZIP on this device…'
      body = await encrypt(job, token)
      if (job !== currentJob) return
      bar.max = body.size
      bar.value = 0
      msg.textContent = 'Connecting to the PC… Allow local network access if asked.'
      const receipt = JSON.parse(await upload(job, url, body))
      if (
        !/^[a-f0-9]{64}$/.test(receipt.proof) ||
        !(await crypto.subtle.verify('HMAC', job.proof, bytes(receipt.proof), text(receipt.name)))
      )
        throw Error('receipt')
      if (job !== currentJob) return
      msg.textContent = 'PC confirmed backup in HV Monitoring / ' + receipt.name
      msg.style.overflowWrap = 'anywhere'
      send.hidden = true
    } catch (err) {
      if (job !== currentJob) return
      if (!body) {
        msg.textContent = 'Encryption failed. Use the HTTPS app and check available storage.'
        return
      }
      if (err.message === '400' || err.message === '409') {
        msg.textContent =
          err.message === '409'
            ? 'PC busy. Retry after the current transfer.'
            : 'PC rejected the file. Check the pairing code and PC storage.'
        return
      }
      msg.textContent =
        'Upload not confirmed. Check the PC, Wi-Fi and firewall. If your browser blocks direct upload, use the encrypted file below.'
      $('savePG').download = 'ParcelGuard-Exported-' + fileStamp() + '.pg'
      $('savePG').href = URL.createObjectURL(body)
      $('pcURL').textContent = url
      $('manualPC').hidden = false
    } finally {
      if (job === currentJob) {
        document.querySelector('nav.actions').inert = false
        bar.hidden = true
        send.disabled = ip.disabled = code.disabled = $('pairScan').disabled = false
      }
    }
  }
  return (blob) => {
    reset()
    currentJob = { blob }
    $('pairPanel').hidden =
      send.hidden =
      send.disabled =
      ip.disabled =
      code.disabled =
      $('pairScan').disabled =
        false
    msg.textContent = ''
  }
})()
