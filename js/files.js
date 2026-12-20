;(() => {
  const manager = $('manager'),
    tiles = $('tiles'),
    zip = $('zipFiles')
  let items = [],
    folder = '',
    links = [],
    generation = 0
  const folderIcon =
    '<svg viewBox="0 0 24 24" fill="#dcf5ee" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M2 6a2 2 0 0 1 2-2h5l3 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2zM2 10h20"/></svg>'
  const addressOf = (p) => p.address?.trim() || 'No address listed'
  const matchesFolder = (p, q) => [p.way, p.owner || ''].some((s) => s.toLowerCase().includes(q))
  function listing() {
    const q = $('folderSearch').value.trim().toLowerCase()
    let count = 0,
      total = 0
    $('folders').innerHTML =
      data
        .map((p, i) => {
          if (!matchesFolder(p, q)) return ''
          const n = mediaCount(p)
          if ($('withFiles').checked && !n) return ''
          count++
          total += n
          return (
            '<button data-folder="' +
            i +
            '">' +
            folderIcon +
            '<span>' +
            esc(p.way) +
            '<small>' +
            esc(p.owner || 'No owner listed') +
            '</small><small class="folderAddress">' +
            esc(addressOf(p)) +
            '</small><small>' +
            n +
            (n === 1 ? ' file' : ' files') +
            '</small></span></button>'
          )
        })
        .join('') || '<p>No matching folders.</p>'
    $('folderCount').textContent =
      (demo ? 'Demo · ' : '') +
      count +
      (count === 1 ? ' folder · ' : ' folders · ') +
      total +
      (total === 1 ? ' file' : ' files')
  }
  function release() {
    generation++
    tiles.querySelectorAll('video').forEach((v) => v.pause())
    tiles.replaceChildren()
    links.forEach((url) => URL.revokeObjectURL(url))
    links = []
    items = []
  }
  function directory() {
    release()
    $('directory').hidden = false
    $('folderInfo').hidden = true
    listing()
    manager.scrollTop = 0
  }
  $('manageFiles').onclick = () => {
    $('folderSearch').value = ''
    $('withFiles').checked = false
    directory()
    sections.show(manager, 'manageFiles')
  }
  $('folderSearch').oninput = $('withFiles').onchange = listing
  $('closeFiles').onclick = () => manager.close()
  manager.onclose = release
  $('backFiles').onclick = directory
  function folderName(way) {
    const safe = way.replace(/[^a-zA-Z0-9_-]/g, '_')
    return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(safe) ? 'WB-' + safe : safe
  }
  function contents(p, root) {
    const entries = []
    const details = [
      'Waybill number: ' + p.way,
      'First recorded: ' + stamp(p.events[p.events.length - 1].time) + ' PHT',
      'Receiver: ' + (p.owner || ''),
      'Address: ' + (p.address || ''),
      'Description: ' + (p.desc || ''),
      'Declared value: ' + (p.amount == null ? '' : money(p.amount)),
      '',
      'Tracking history (newest first)',
    ]
    for (const event of p.events) {
      details.push(
        '',
        stamp(event.time) + ' PHT · ' + event.status,
        'Hub: ' + (event.place || ''),
        'Notes: ' + (event.note || ''),
      )
      function add(blob, time, lines) {
        const video = blob.type.startsWith('video/')
        const ext = video ? (blob.type.includes('mp4') ? 'mp4' : 'webm') : 'jpg'
        const name = root + '-' + fileStamp(time) + '-' + (entries.length + 1) + '.' + ext
        entries.push({ root, blob, name, time, status: event.status, video })
        details.push('File: ' + name, ...(lines || []))
      }
      for (const m of event.media || []) add(m.blob, m.time, m.lines)
      if (event.photo) {
        const bytes = Uint8Array.from(atob(event.photo.split(',')[1]), (s) => s.charCodeAt(0))
        add(new Blob([bytes], { type: 'image/jpeg' }), event.time)
      }
    }
    const info = {
      root,
      name: 'Parcel.txt',
      time: p.events[0].time,
      blob: new Blob([details.join('\r\n')], { type: 'text/plain;charset=utf-8' }),
    }
    return { entries, info }
  }
  $('folders').onclick = (e) => {
    const btn = e.target.closest('button')
    if (!btn) return
    const p = data[btn.dataset.folder]
    folder = folderName(p.way)
    $('directory').hidden = true
    $('folderInfo').hidden = false
    $('folderAddress').textContent = addressOf(p)
    $('folderName').textContent = p.way + ' · ' + (p.owner || 'No owner listed')
    $('zipStatus').textContent = ''
    items = contents(p, folder).entries
    for (const item of items) {
      item.url = URL.createObjectURL(item.blob)
      links.push(item.url)
    }
    const videos = items.filter((i) => i.video).length
    $('fileCount').textContent = items.length
      ? items.length -
        videos +
        ' photos · ' +
        videos +
        ' videos · ' +
        (items.reduce((n, i) => n + i.blob.size, 0) / 1048576).toFixed(2) +
        ' MB'
      : 'No evidence yet. Save a photo or video on this parcel to see it here.'
    zip.disabled = !items.length
    tiles.innerHTML = items
      .map(
        ({ video, url, name, time, status }, i) =>
          '<figure>' +
          (video
            ? '<video controls playsinline preload="metadata" src="' + url + '"></video>'
            : '<img loading="lazy" alt="Parcel evidence" src="' + url + '">') +
          tag(status) +
          '<small>' +
          stamp(time) +
          ' PHT</small><div class="row between">' +
          (video ? '' : '<button data-photo="' + i + '">View</button>') +
          '<a download="' +
          name +
          '" href="' +
          url +
          '">Download ' +
          (video ? 'video' : 'photo') +
          '</a></div></figure>',
      )
      .join('')
    manager.scrollTop = 0
  }
  tiles.onclick = (e) => {
    const item = items[e.target.dataset.photo]
    if (!item) return
    $('bigPhoto').src = $('photoLink').href = item.url
    $('photoLink').download = item.name
    $('fullPhoto').showModal()
  }
  $('closePhoto').onclick = () => $('fullPhoto').close()
  $('fullPhoto').onclose = () => $('bigPhoto').removeAttribute('src')

  // Store media without recompression. Stream each checksum so large videos
  // can be included as Blob parts without copying their entire contents.
  const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
    for (let j = 0; j < 8; j++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0)
    return n
  })
  function words(...values) {
    const bytes = new Uint8Array(values.length * 2),
      view = new DataView(bytes.buffer)
    values.forEach((n, i) => view.setUint16(i * 2, n, true))
    return bytes
  }
  const long = (n) => [n, n >>> 16]
  async function archive(entries, id, progress = () => {}) {
    const parts = [],
      central = []
    let offset = 0,
      dirSize = 0
    if (entries.length >= 65535 || entries.reduce((n, i) => n + i.blob.size + 512, 0) >= 0xffffffff)
      throw Error('Folder too large for ZIP. Download files individually.')
    let doneCount = 0
    for (const { blob, name, time, root } of entries) {
      let crc = -1
      const reader = blob.stream().getReader()
      while (true) {
        if (id !== generation) {
          await reader.cancel()
          return
        }
        const { value, done } = await reader.read()
        if (done) break
        for (const b of value) crc = crcTable[(crc ^ b) & 255] ^ (crc >>> 8)
      }
      const path = new TextEncoder().encode(root + '/' + name)
      const d = new Date(time + 8 * 3600000)
      const clock = d.getUTCHours() * 2048 + d.getUTCMinutes() * 32 + (d.getUTCSeconds() >> 1)
      const date = (d.getUTCFullYear() - 1980) * 512 + (d.getUTCMonth() + 1) * 32 + d.getUTCDate()
      const fields = [
        20,
        0,
        0,
        clock,
        date,
        ...long(~crc),
        ...long(blob.size),
        ...long(blob.size),
        path.length,
        0,
      ]
      const local = words(0x4b50, 0x0403, ...fields)
      const entry = words(0x4b50, 0x0201, 20, ...fields, 0, 0, 0, 0, 0, ...long(offset))
      parts.push(local, path, blob)
      central.push(entry, path)
      progress(++doneCount)
      offset += local.length + path.length + blob.size
      dirSize += entry.length + path.length
    }
    const end = words(
      0x4b50,
      0x0605,
      0,
      0,
      entries.length,
      entries.length,
      ...long(dirSize),
      ...long(offset),
      0,
    )
    return new Blob([...parts, ...central, end], { type: 'application/zip' })
  }
  zip.onclick = async () => {
    const id = generation,
      status = $('zipStatus')
    zip.disabled = true
    status.textContent = 'Preparing folder…'
    try {
      const blob = await archive(items, id)
      if (id !== generation) return
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = fileStamp() + '-' + (historical() ? activeDay + '-' : '') + folder + '.zip'
      a.textContent = 'Save ' + a.download
      status.replaceChildren(a)
      a.click()
      setTimeout(() => {
        URL.revokeObjectURL(a.href)
        a.remove()
      }, 120000)
    } catch (err) {
      if (id === generation)
        status.textContent = 'Unable to create ZIP. Download files individually.'
    } finally {
      if (id === generation) zip.disabled = false
    }
  }
  const bulk = $('bulkZip'),
    save = $('saveBulk'),
    bar = $('bulkProgress'),
    status = $('bulkStatus')
  $('closeBulk').onclick = () => bulk.close()
  bulk.onclose = clearExport
  function clearExport() {
    document.querySelector('nav.actions').inert = false
    generation++
    if (save.hasAttribute('href')) {
      const url = save.href
      setTimeout(() => URL.revokeObjectURL(url), 120000)
      save.removeAttribute('href')
    }
  }
  const filter = $('mediaOnly'),
    start = $('startZip')
  let sendToPC = false,
    folderQuery = ''
  function selected() {
    return data.filter(
      (p) => matchesFolder(p, folderQuery) && (!filter.checked || mediaCount(p) > 0),
    )
  }
  function preview() {
    const count = selected().length
    start.disabled = !count
    status.textContent =
      activeDay +
      ' · ' +
      count +
      ' of ' +
      data.length +
      ' folders selected.' +
      (folderQuery ? ' Search “' + folderQuery + '”.' : '') +
      (count ? '' : ' No matching folders.')
  }
  filter.onchange = preview
  $('download').onclick = () => choose(false)
  $('sendPC').onclick = () => choose(true)
  function choose(toPC) {
    if (!data.length) return
    if (bulk.open) {
      if (toPC === sendToPC) {
        sections.show(bulk, toPC ? 'manageFiles' : 'download')
        return
      }
      clearExport()
      bulk.dispatchEvent(new Event('reset-transfer'))
    }
    sendToPC = toPC
    folderQuery = toPC ? $('folderSearch').value.trim().toLowerCase() : ''
    $('exportTitle').textContent = toPC ? 'Export & Upload to PC' : 'Export ZIP'
    $('pairPanel').hidden = save.hidden = bar.hidden = true
    $('exportOptions').hidden = start.hidden = false
    start.textContent = toPC ? 'Continue to PC' : 'Download ZIP'
    $('closeBulk').textContent = 'Cancel'
    filter.checked = true
    preview()
    sections.show(bulk, toPC ? 'manageFiles' : 'download')
    bulk.scrollTop = 0
  }
  start.onclick = async () => {
    const parcels = selected(),
      toPC = sendToPC
    if (!parcels.length || start.hidden) return
    $('exportOptions').hidden = start.hidden = true
    const id = ++generation
    document.querySelector('nav.actions').inert = true
    const entries = [],
      used = new Set()
    status.textContent = 'Preparing ' + parcels.length + ' folders…'
    save.hidden = true
    bar.hidden = false
    bar.removeAttribute('value')
    $('closeBulk').textContent = 'Cancel'
    try {
      for (const [index, p] of parcels.entries()) {
        if (index % 20 === 0) await new Promise((resolve) => setTimeout(resolve, 0))
        if (id !== generation) return
        const base = folderName(p.way)
        let root = base,
          suffix = 1
        while (used.has(root.toUpperCase())) root = base + '-' + ++suffix
        used.add(root.toUpperCase())
        const group = contents(p, root)
        entries.push(group.info, ...group.entries)
      }
      bar.max = entries.length
      bar.value = 0
      status.textContent = 'Packing ' + entries.length + ' files…'
      const blob = await archive(entries, id, (n) => {
        bar.value = n
      })
      if (id !== generation) return
      const date = fileStamp()
      save.download =
        date +
        '-' +
        (demo ? 'Demo-' : historical() ? 'Register-' + activeDay + '-' : '') +
        'High-Value-Parcels' +
        (filter.checked ? '-With-Files' : '') +
        '.zip'
      save.href = URL.createObjectURL(blob)
      save.hidden = false
      status.textContent =
        parcels.length +
        ' folders · ' +
        entries.length +
        ' files · ' +
        (blob.size / 1048576).toFixed(2) +
        ' MB. If the download does not start, tap Save ZIP.'
      if (toPC) {
        status.textContent = parcels.length + ' folders ready to send.'
        pcTransfer(blob)
      } else save.click()
    } catch (error) {
      if (id === generation)
        status.textContent =
          'Could not create the full ZIP. Check device space. For archives near 4 GB or 65,535 files, download individual folders in File manager.'
    } finally {
      if (id === generation) {
        document.querySelector('nav.actions').inert = false
        bar.hidden = true
        $('closeBulk').textContent = 'Close'
      }
    }
  }
})()
