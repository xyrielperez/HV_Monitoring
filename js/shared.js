const $ = (id) => document.getElementById(id),
  paths = {
    calendar: 'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 14h2m4 0h2M8 17h2',
    down: 'm6 9 6 6 6-6',
    device: 'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2ZM11 18h2',
    camera: 'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
    photo: 'M3 4h18v16H3zM3 17l6-6 5 5 3-3 4 4M15 8h1',
    pin: 'M12 22S4 14 4 10a8 8 0 0 1 16 0c0 4-8 12-8 12ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    home: 'M3 11 12 3l9 8v10h-6v-7H9v7H3z',
    scan: 'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5M7 8v8m3-8v8m4-8v8m3-8v8',
    upload: 'M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5',
    folder: 'M3 5h6l3 3h9v12H3z M3 11h18',
    box: 'M12 2 22 7v11l-10 5-10-5V7z M2 7l10 5 10-5 M12 12v11 M7 4.5l10 5V14',
    download: 'M12 3v12m-5-5 5 5 5-5 M4 16v5h16v-5',
    plus: 'M5 12h14M12 5v14',
    search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6',
    x: 'M5 5l14 14M19 5 5 19',
    cash: 'M2 5h20v14H2z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M5 12h.1 M19 12h.1',
    truck:
      'M3 17V5h12v12H8m7-9h4l3 5v4h-2M7 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M20 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
    alert: 'M12 3 2 21h20z M12 10v4m0 3v.2',
    arrow: 'M9 6l6 6-6 6',
  }
const phoneLayout = matchMedia('(max-width:850px),(pointer:coarse) and (max-width:1024px)')
function searchHint() {
  $('query').placeholder = phoneLayout.matches
    ? 'Search parcels'
    : 'Search waybill, owner, address…'
}
phoneLayout.addEventListener('change', searchHint)
searchHint()
const icon = (k) =>
  '<svg aria-hidden="true" viewBox="0 0 24 25" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  paths[k] +
  '"/></svg>'
document.querySelectorAll('[data-i]').forEach((i) => (i.outerHTML = icon(i.dataset.i)))
const statuses = ['Received', 'In transit', 'Delivered', 'On hold', 'Dispatched', 'Pending'],
  colors = ['orange', 'blue', 'green', 'red', 'blue', 'orange'],
  form = $('form'),
  f = form.elements
for (const s of ['All statuses', ...statuses]) $('filter').add(new Option(s, s))
statuses.forEach((s) => f.status.add(new Option(s, s)))
const esc = (s) =>
  String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const fileStamp = (time = Date.now()) =>
  new Date(time + 8 * 3600000).toISOString().slice(0, 19).replace('T', '_').replaceAll(':', '-') +
  '_PHT'
const money = (n) =>
  n == null
    ? '—'
    : '₱' + (n / 100).toLocaleString('en-PH', { minimumFractionDigits: n % 100 ? 2 : 0 })
const stamp = (t) =>
  new Date(t).toLocaleString('en-US', {
    timeZone: 'Asia/Manila',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  })
const tag = (s) => '<span class="tag ' + colors[statuses.indexOf(s)] + '">' + s + '</span>'
