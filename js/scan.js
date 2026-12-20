;(() => {
  const progress = $('scanProgress'),
    note = $('scanNotice'),
    message = $('scanMessage')
  const path = new URL('vendor/scan/', document.baseURI).href
  const cleanWay = (s) =>
    /^(?=.{5,70}$)(?=.*\d)[A-Z0-9][A-Z0-9_-]+$/i.test(s) ? s.toUpperCase() : ''
  const lookup = (way) => way && data.find((p) => p.way === way)
  function parse(text) {
    const lines = text
      .split(/\r?\n/)
      .map((s) => s.trim().replace(/^[|:•\s]+/, ''))
      .filter(Boolean)
    let way = '',
      owner = '',
      address = ''
    const tracking =
      /^(?:tracking|way\s*bill|awb|air\s*waybill|consignment|shipment)\s*(?:number|no\.?|id|#)?\s*[:#-]?\s*/i
    for (const [i, line] of lines.entries()) {
      if (!tracking.test(line)) continue
      const id = (line.replace(tracking, '') || lines[i + 1] || '').split(
        /\s{2,}|\s+(?=[a-z]+:)/i,
      )[0]
      way = cleanWay(id.replace(/\s/g, '')) || cleanWay(id.split(' ')[0])
      if (way) break
    }
    if (!way)
      way =
        lines
          .map((s) => cleanWay(s))
          .find((s) => s.length >= 9 && !/^(09\d{9}|639\d{9})$/.test(s)) || ''
    const recipient =
      /^(?:(?:receiver|recipient|consignee|buyer|customer|owner)(?:'s)?(?:\s*name)?\b(?!\s*(?:address|phone|mobile|contact))|(?:ship|deliver|send)\s*to\b|to\s*:|name of (?:the )?owner\b)\s*[:#-]?\s*/i
    const addr =
      /^(?:shipping |delivery |receiver(?:'s)? |recipient |consignee |destination |full )?addr(?:ess)?\b[.:\s-]*/i
    const sender = /^(?:seller|sender|shipper|return|from\b|pickup|pick up)/i
    const stop =
      /^(?:cod\b|cash on|amount|total|order|weight|qty|quantity|product|item|contents|description|payment|remarks|note|parcel|delivery date|sorting|route|date|signature|declared)/i
    const phone = /^(?:(?:mobile|tel|phone|contact|cell|number)\b|\+?63\s*9|09[\d*x -]{8,})/i
    const trimName = (s) =>
      s
        .replace(/\s+(?:(?:tel|phone|contact|mobile)\b|\+?63\s*9|09[\d*x -]{8,}|\(09).*$/i, '')
        .replace(/^name\s*[:.-]?\s*/i, '')
        .trim()
    let start = lines.findIndex((s) => recipient.test(s))
    if (start < 0)
      start = lines.findIndex((s) => /^(receiver|recipient|consignee) address/i.test(s))
    if (start < 0 && !lines.some((s) => sender.test(s)))
      start = lines.findIndex((s) => /^name\s*:/i.test(s) || addr.test(s))
    if (start >= 0) {
      const parts = []
      for (let i = start; i < lines.length && i < start + 9; i++) {
        let line = lines[i]
        if (sender.test(line) || stop.test(line) || tracking.test(line) || line === way) break
        if (phone.test(line)) continue
        line = line.replace(recipient, '').trim()
        if (!line) continue
        if (addr.test(line)) {
          line = line.replace(addr, '')
          if (line) parts.push(line)
          else if (!parts.length) parts.push('')
        } else if (!owner && !parts.length && !/^\d/.test(line)) {
          const [name, ...tail] = line.split(/\s+address\s*:\s*/i)
          owner = trimName(name)
          if (tail.length) parts.push(tail.join(' '))
        } else parts.push(line)
      }
      address = parts.filter(Boolean).join(', ').replace(/,\s*,/g, ',')
    }
    return { way, owner: owner.slice(0, 200), address: address.slice(0, 500) }
  }
  async function barcode(canvas) {
    if (window.BarcodeDetector)
      try {
        const results = await new BarcodeDetector().detect(canvas)
        const ids = results.map((r) => cleanWay(r.rawValue.trim())).filter(Boolean)
        if (ids.length) return ids.find(lookup) || ids[0]
      } catch {}
    try {
      const z = ZXing,
        reader = new z.MultiFormatReader()
      const source = new z.HTMLCanvasElementLuminanceSource(canvas)
      const bitmap = new z.BinaryBitmap(new z.HybridBinarizer(source))
      return cleanWay(
        reader
          .decode(bitmap, new Map([[z.DecodeHintType.TRY_HARDER, true]]))
          .getText()
          .trim(),
      )
    } catch {
      return ''
    }
  }
  let active
  function end() {
    const job = active
    active = null
    clearTimeout(job?.timer)
    job?.worker?.terminate()
    progress.close()
  }
  $('cancelScan').onclick = end
  progress.oncancel = (e) => {
    e.preventDefault()
    end()
  }
  function apply(way, fields, warning) {
    const match = lookup(way)
    if (match) {
      edit(match)
      if (!match.owner) f.owner.value = fields.owner || ''
      if (!match.address) f.address.value = fields.address || ''
      $('detail').textContent =
        'Matching waybill found. Review the existing parcel before saving an update.'
      return
    }
    f.way.value = way
    f.owner.value = fields.owner || ''
    f.address.value = fields.address || ''
    const missing = [
      !way && 'waybill',
      !fields.owner && 'receiver name',
      !fields.address && 'address',
    ].filter(Boolean)
    note.textContent =
      warning +
      (missing.length
        ? ' Check or enter the ' + missing.join(', ') + '.'
        : ' Review all three fields against the label before saving.')
  }
  async function scan(file) {
    if (!file || active || current) return
    if (clips.length) {
      note.textContent = 'Remove unsaved captures before scanning another waybill.'
      return
    }
    if (
      [f.way, f.owner, f.address, f.note, f.desc, f.amount, $('photo')].some(
        (input) => input.value,
      ) &&
      !confirm('Scanning can replace unsaved details or open an existing parcel. Continue?')
    )
      return
    const job = (active = {})
    message.textContent = 'Reading barcode…'
    progress.showModal()
    let code = '',
      stage = 'image'
    const url = URL.createObjectURL(file)
    job.timer = setTimeout(() => {
      if (active === job) {
        end()
        note.textContent = 'Scan timed out. Try a closer, clearer photo.'
      }
    }, 60000)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      if (active !== job) return
      const canvas = document.createElement('canvas'),
        ctx = canvas.getContext('2d', { willReadFrequently: true })
      const scale = Math.min(2, 2100 / Math.max(img.naturalWidth, img.naturalHeight))
      canvas.width = Math.round(img.naturalWidth * scale)
      canvas.height = Math.round(img.naturalHeight * scale)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      code = await barcode(canvas)
      if (active !== job) return
      const existing = lookup(code)
      if (existing?.owner && existing.address) {
        end()
        apply(code, {}, '')
        return
      }
      stage = 'ocr'
      message.textContent = 'Reading receiver and address…'
      const worker = await Tesseract.createWorker('eng', 1, {
        workerPath: path + 'worker.min.js',
        corePath: path + 'tesseract-core-lstm.wasm.js',
        langPath: path,
        workerBlobURL: false,
        cacheMethod: 'none',
        logger: (m) => {
          if (active === job && m.status === 'recognizing text')
            message.textContent = 'Reading label · ' + Math.round(m.progress * 100) + '%'
        },
      })
      if (active !== job) {
        worker.terminate()
        return
      }
      job.worker = worker
      await worker.setParameters({ tessedit_pageseg_mode: '6' })
      const result = await worker.recognize(canvas)
      if (active !== job) return
      const fields = parse(result.data.text)
      end()
      if (code && fields.way && fields.way !== code) {
        note.textContent =
          'The barcode and printed number differ. Check the waybill and scan a closer photo of the correct section.'
        return
      }
      if (!code && !fields.way && !fields.owner && !fields.address) {
        note.textContent = 'No readable fields found. Try a clear close-up of the label.'
        return
      }
      apply(code || fields.way, fields, '')
    } catch {
      if (active !== job) return
      end()
      if (code) apply(code, {}, 'Only the barcode was readable.')
      else
        note.textContent =
          stage === 'image'
            ? 'Could not read this image. Try a JPEG or PNG.'
            : 'Text scan unavailable. Open the HTTPS app online once, then try again.'
    } finally {
      URL.revokeObjectURL(url)
    }
  }
  for (const [button, input] of [
    ['scanNow', 'scanCapture'],
    ['scanExisting', 'scanUpload'],
  ]) {
    $(button).onclick = () => $(input).click()
    $(input).onchange = () => {
      const file = $(input).files[0]
      $(input).value = ''
      scan(file)
    }
  }
})()
