$('quickScan').onclick = () => {
  if (!db || historical() || $('add').disabled) return
  edit()
  sections.highlight('quickScan')
  $('scanNow').click()
}
$('add').onclick = () => edit()
$('close').onclick = () => $('modal').close()
function edit(p) {
  if (historical() && !p) return
  form.hidden = historical()
  $('deleteParcel').hidden = !p
  current = p
  form.reset()
  $('scanTools').hidden = !!p
  $('scanNotice').textContent = ''
  $('error').textContent = ''
  $('preview').hidden = true
  $('title').textContent = p ? p.way : 'Add parcel'
  $('save').textContent = p ? 'Save update' : 'Register parcel'
  $('trackingFields').hidden = !p
  f.owner.value = p?.owner || ''
  f.address.value = p?.address || ''
  f.status.value = 'Pending'
  form.querySelector('details').open = false
  f.way.disabled = !!p
  f.desc.disabled = !!p?.desc
  f.amount.disabled = p?.amount != null
  if (p) {
    f.way.value = p.way
    f.desc.value = p.desc || ''
    f.amount.value = p.amount == null ? '' : p.amount / 100
  }
  $('detail').innerHTML = historical()
    ? '<b>' +
      esc(p.owner || '') +
      '</b><p>' +
      esc(p.address || '') +
      '</p><p>' +
      esc(p.desc || '') +
      ' · ' +
      money(p.amount) +
      '</p>'
    : p
      ? '<h2>Update parcel</h2>'
      : ''
  $('history').innerHTML = p
    ? '<hr><h2>Tracking history</h2><br>' +
      p.events
        .map(
          (e) =>
            '<div class="event">' +
            tag(e.status) +
            ' <b>' +
            esc(e.place || '—') +
            '</b><small>' +
            stamp(e.time) +
            ' PHT</small><p>' +
            esc(e.note) +
            '</p>' +
            gallery(e.media || []) +
            (e.photo ? '<img alt="Stamped parcel evidence" src="' + e.photo + '">' : '') +
            '</div>',
        )
        .join('')
    : ''
  if (p) {
    const last = p.events.find((e) => e.media?.length)?.media.at(-1)
    if (last) {
      f.town.value = last.address[0] || ''
      f.region.value = last.address[1] || ''
      f.seq.value = Number(last.index) + 1
    }
    f.status.value = p.events[0].status
    f.place.value = p.events[0].place
  }
  sections.show($('modal'), 'home')
  sections.restore(p)
  $('modal').scrollTop = 0
}
const deletion = $('deleteDialog')
let deleting = false
$('deleteParcel').onclick = () => {
  if (!current || deleting || $('save').disabled) return
  let photos = 0,
    videos = 0
  for (const event of current.events) {
    if (event.photo) photos++
    for (const item of event.media || []) {
      if (item.blob.type.startsWith('video/')) videos++
      else photos++
    }
  }
  const count = (n, label) => n + ' ' + label + (n === 1 ? '' : 's')
  $('deleteSummary').textContent = [
    demo ? 'Demo' : activeDay,
    current.way,
    current.owner,
    count(photos, 'photo'),
    count(videos, 'video'),
    clips.length ? 'Unsaved captures will also be discarded.' : '',
  ]
    .filter(Boolean)
    .join(' · ')
  $('deleteError').textContent = ''
  deletion.showModal()
}
$('cancelDelete').onclick = () => deletion.close()
deletion.oncancel = (e) => {
  if (deleting) e.preventDefault()
}
$('confirmDelete').onclick = () => {
  if (deleting || !current || !deletion.open) return
  const target = current,
    k = key()
  const busy = (value) => {
    deleting = $('confirmDelete').disabled = $('cancelDelete').disabled = value
  }
  const failed = () => {
    busy(false)
    $('deleteError').textContent = 'Could not delete the parcel. Please try again.'
  }
  busy(true)
  try {
    const tx = db.transaction('register', 'readwrite'),
      store = tx.objectStore('register'),
      request = store.get(k)
    let removed = false
    request.onsuccess = () => {
      const records = request.result ?? (k === 'demo' ? data : [])
      const index = records.findIndex(
        (p) =>
          p.way === target.way &&
          p.events.length === target.events.length &&
          p.events[0].time === target.events[0].time,
      )
      if (index < 0) return
      records.splice(index, 1)
      store.put(records, k)
      removed = true
    }
    tx.onabort = failed
    tx.oncomplete = () => {
      busy(false)
      deletion.close()
      $('modal').close()
      current = null
      $('history').replaceChildren()
      $('result').textContent = removed
        ? 'Deleted parcel ' + target.way + '.'
        : 'The parcel changed or was already removed. Review the refreshed register.'
      load()
    }
  } catch {
    failed()
  }
}

form.onsubmit = async (ev) => {
  ev.preventDefault()
  if (historical()) return
  const way = current?.way || f.way.value.trim().toUpperCase(),
    desc = current?.desc || f.desc.value.trim(),
    place = current ? f.place.value.trim() : ''
  if (!way || (!place && f.status.value !== 'Pending'))
    return ($('error').textContent = 'Enter the waybill and a hub for active tracking.')
  $('save').disabled = true
  try {
    if (clips.some((c) => c.way !== way || c.status !== f.status.value || c.place !== place)) {
      $('save').disabled = false
      $('error').textContent =
        'Waybill, stage or hub changed after capture. Restore the stamped details or remove the capture.'
      return
    }
    const e = {
      media: clips.slice(),
      place,
      status: f.status.value,
      note: f.note.value.trim(),
      time: Date.now(),
    }
    if ($('photo').files.length) e.photo = await photo(e, way)
    const k = key(),
      tx = db.transaction('register', 'readwrite'),
      store = tx.objectStore('register'),
      r = store.get(k)
    let updated
    r.onsuccess = () => {
      const list = r.result ?? data,
        old = list.find((p) => p.way === way)
      if (!current && old) {
        $('error').textContent = 'This waybill already exists. Open it to add an update.'
        return
      }
      updated = [
        {
          ...old,
          way,
          owner: f.owner.value.trim(),
          address: f.address.value.trim(),
          desc,
          amount: old?.amount ?? (f.amount.value ? Math.round(Number(f.amount.value) * 100) : null),
          events: [e, ...(old?.events || [])],
        },
        ...list.filter((p) => p.way !== way),
      ]
      store.put(updated, k)
    }
    tx.oncomplete = () => {
      $('save').disabled = false
      if (updated) {
        $('modal').close()
        reset()
        load()
      }
    }
    tx.onabort = () => {
      $('save').disabled = false
      $('error').textContent = 'Save failed. Check available browser storage.'
    }
  } catch {
    $('error').textContent = 'Unable to save. Check browser storage or try a smaller JPEG photo.'
    $('save').disabled = false
  }
}
