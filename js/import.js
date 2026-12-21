'use strict'
const importer = $('importer'),
  sheet = $('sheet'),
  commit = $('commit')
let workbook,
  batch = [],
  requestId = 0
const normalize = (value) =>
  String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
const headings = [
  [
    'waybill',
    'waybillno',
    'waybillnumber',
    'waybillid',
    'awb',
    'awbno',
    'awbnumber',
    'tracking',
    'trackingno',
    'trackingnumber',
    'trackingid',
    'airwaybill',
    'airwaybillno',
  ],
  [
    'nameoftheowner',
    'nameofowner',
    'ownername',
    'owner',
    'name',
    'recipient',
    'recipientname',
    'consignee',
    'consigneename',
    'receivername',
  ],
  [
    'address',
    'owneraddress',
    'deliveryaddress',
    'recipientaddress',
    'consigneeaddress',
    'receiveraddress',
    'fulladdress',
  ],
]
function clearPreview(message = '') {
  batch = []
  $('batch').replaceChildren()
  $('previewTable').hidden = true
  $('summary').textContent = message
  commit.disabled = true
  commit.textContent = 'Import selected'
}
$('importExcel').onclick = () => {
  $('workbook').value = ''
  $('sheetLabel').hidden = true
  clearPreview()
  $('importTitle').textContent = demo ? 'Import into demo' : 'Import waybills'
  sections.show(importer, 'importExcel')
  importer.querySelector('.importBody').scrollTop = 0
}
$('dismiss').onclick = () => importer.close()
importer.onclose = () => {
  requestId++
  workbook = null
  clearPreview()
}
$('workbook').onchange = async () => {
  const file = $('workbook').files[0],
    id = ++requestId
  $('sheetLabel').hidden = true
  clearPreview()
  if (!file) return
  try {
    const bytes = await file.arrayBuffer()
    if (id !== requestId) return
    workbook = XLSX.read(bytes, {
      type: 'array',
      raw: true,
      codepage: /\.csv$/i.test(file.name) ? 65001 : undefined,
    })
    sheet.replaceChildren(...workbook.SheetNames.map((name) => new Option(name, name)))
    $('sheetLabel').hidden = sheet.length < 2
    previewSheet()
  } catch {
    clearPreview('Cannot read this spreadsheet. Choose an unencrypted Excel or CSV file.')
  }
}
sheet.onchange = previewSheet
function previewSheet() {
  clearPreview()
  try {
    const ws = workbook.Sheets[sheet.value]
    if (!ws?.['!ref']) return clearPreview('Empty worksheet.')
    const lines = new Map()
    for (const key of Object.keys(ws)) {
      if (!/^[A-Z]+[0-9]+$/.test(key)) continue
      const { r, c } = XLSX.utils.decode_cell(key)
      if (!lines.has(r)) lines.set(r, [])
      lines.get(r)[c] = ws[key]
    }
    const numbers = [...lines.keys()].sort((a, b) => a - b)
    const header = numbers.find((r) =>
      lines.get(r).some((cell) => headings[0].includes(normalize(cell.v))),
    )
    if (header === undefined)
      return clearPreview(
        'Add a Waybill, AWB or Tracking Number column header, then choose the file again.',
      )
    const cols = headings.map((names) =>
      lines.get(header).findIndex((cell) => cell && names.includes(normalize(cell.v))),
    )
    const seen = new Set(data.map((p) => p.way.toUpperCase()))
    for (const r of numbers) {
      if (r <= header) continue
      const cells = cols.map((c) => lines.get(r)[c])
      const values = cells.map((cell) => (cell ? String(XLSX.utils.format_cell(cell)).trim() : ''))
      if (!values.some(Boolean)) continue
      const [id, owner, address] = values
      const way = id.toUpperCase(),
        cell = cells[0]
      let issue = ''
      if (!way || way.length > 70 || cell.t === 'e') issue = 'Invalid waybill'
      else if (
        cell.t === 'n' &&
        (!Number.isInteger(cell.v) || Math.abs(cell.v) >= 1e15 || !/^[0-9]+$/.test(way))
      )
        issue = 'Use Text in Excel'
      else if (seen.has(way)) issue = 'Duplicate'
      else if (owner.length > 200 || address.length > 500) issue = 'Text too long'
      else if (cells.some((c) => c?.t === 'e')) issue = 'Excel error'
      if (!issue) seen.add(way)
      batch.push({
        number: r + 1,
        issue,
        parcel: { way, owner, address, events: [{ status: 'Pending', place: '', note: '' }] },
        values: [way, owner, address, issue || 'Ready'],
      })
    }
    if (!batch.length) return clearPreview('No parcel rows found under the header.')
    $('batch').innerHTML = batch
      .map(
        (row, i) =>
          '<tr><td><input type="checkbox" aria-label="Row ' +
          row.number +
          '" value="' +
          i +
          '" ' +
          (row.issue ? 'disabled' : 'checked') +
          '></td><td>' +
          row.number +
          '</td>' +
          row.values.map((v) => '<td class="desc">' + esc(v) + '</td>').join('') +
          '</tr>',
      )
      .join('')
    $('previewTable').hidden = false
    countSelected()
  } catch {
    clearPreview('Unable to preview worksheet. Check the column headers and data.')
  }
}
function selectedRows() {
  return Array.from($('batch').querySelectorAll('input:checked'), (box) => batch[box.value].parcel)
}
function countSelected() {
  const n = selectedRows().length,
    valid = batch.filter((r) => !r.issue).length
  $('allRows').checked = n === valid && n > 0
  $('allRows').indeterminate = n > 0 && n < valid
  $('summary').textContent =
    n + ' selected · ' + (batch.length - valid) + ' skipped · Existing parcels stay unchanged.'
  if (!valid)
    $('summary').textContent = 'No rows to import. Check for duplicates or invalid waybills.'
  else if (!n) $('summary').textContent = 'Select at least one valid row to import.'
  commit.disabled = !n
  commit.textContent = 'Import selected (' + n + ')'
}
$('batch').onchange = countSelected
$('allRows').onchange = () => {
  for (const box of $('batch').querySelectorAll('input:enabled')) box.checked = $('allRows').checked
  countSelected()
}
commit.onclick = () => {
  const chosen = selectedRows(),
    k = key()
  if (!chosen.length || !db) return
  commit.disabled = true
  importer.inert = true
  const tx = db.transaction('register', 'readwrite'),
    store = tx.objectStore('register'),
    get = store.get(k)
  let added = 0
  get.onsuccess = () => {
    const existing = get.result ?? data,
      known = new Set(existing.map((p) => p.way))
    const fresh = chosen.filter((p) => !known.has(p.way))
    const time = Date.now()
    fresh.forEach((p) => (p.events[0].time = time))
    added = fresh.length
    if (added) store.put([...fresh, ...existing], k)
  }
  tx.oncomplete = () => {
    importer.inert = false
    importer.close()
    reset()
    load()
    $('result').textContent =
      added + ' waybills imported. ' + (chosen.length - added) + ' additional duplicates skipped.'
  }
  tx.onabort = () => {
    importer.inert = false
    commit.disabled = false
    $('summary').textContent = 'Import failed. No records added. Check browser storage.'
  }
}
