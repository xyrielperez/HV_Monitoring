let db,
  data = [],
  shown = [],
  page = 0,
  demo = false,
  current,
  previewURL
const dayPHT = (time = Date.now()) => fileStamp(time).slice(0, 10)
let activeDay = dayPHT(),
  lastDay = activeDay,
  rollTimer,
  loadId = 0
const key = () => (demo ? 'demo' : 'live:' + activeDay)
const historical = () => !demo && activeDay !== lastDay
function samples() {
  return [
    'Mirrorless camera kit',
    '14-inch laptop',
    'Gold bracelet',
    'Smartphone 256 GB',
    'Designer handbag',
    'Professional drone',
    'Swiss wristwatch',
    'Tablet with keyboard',
  ].map((desc, i) => ({
    way: 'HV-2608' + (3412 - i),
    owner: [
      'Ana Cruz',
      'Jose Reyes',
      'Lia Santos',
      'Leo Ramos',
      'Mia Lim',
      'Nico Tan',
      'Ria Garcia',
      'Ben Diaz',
    ][i],
    address:
      12 +
      i +
      ' Sampaguita St, ' +
      ['Pasig', 'Makati', 'Cebu', 'Davao', 'Manila', 'Taguig', 'Clark', 'Quezon City'][i],
    desc,
    amount: [78900, 112500, 48000, 64990, 84500, 92800, 123000, 55600][i] * 100,
    events: [
      {
        time: Date.now() - (i * i + 1) * 810000,
        status: statuses[[1, 0, 3, 2, 1, 2, 1, 0][i]],
        place: [
          'Pasig Hub',
          'Makati Hub',
          'Cebu Hub',
          'Davao City',
          'Manila Hub',
          'Taguig City',
          'Clark Hub',
          'Quezon City',
        ][i],
        note: 'Sample entry',
      },
    ],
  }))
}
function openRegister() {
  const openDB = indexedDB.open('ParcelGuard', 1)
  openDB.onupgradeneeded = () => openDB.result.createObjectStore('register')
  openDB.onerror = () => alert('Browser storage unavailable. Enable IndexedDB to use the register.')
  openDB.onsuccess = () => {
    db = openDB.result
    load()
  }
}
function scheduleDay() {
  clearTimeout(rollTimer)
  rollTimer = setTimeout(rollDay, 86400000 - ((Date.now() + 28800000) % 86400000) + 100)
}
function rollDay() {
  if (!db || lastDay === dayPHT()) {
    scheduleDay()
    return
  }
  // Finish an open capture, import or export in its original register.
  if (document.querySelector('dialog[open]')) return
  lastDay = dayPHT()
  selectDay(lastDay)
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) rollDay()
})
window.addEventListener('pageshow', rollDay)
document.addEventListener('close', rollDay, true)
function selectDay(day) {
  activeDay = day
  data = []
  shown = []
  $('rows').replaceChildren()
  $('blank').hidden = true
  for (const name of ['add', 'sendPC', 'importExcel', 'download', 'manageFiles'])
    $(name).disabled = true
  $('result').textContent = ''
  reset()
  load()
}
$('daySelect').onchange = () => selectDay($('daySelect').value)
$('returnToday').onclick = () => selectDay(lastDay)
function load() {
  const id = ++loadId,
    k = key()
  const tx = db.transaction('register', 'readwrite'),
    store = tx.objectStore('register')
  let records = [],
    days = []
  function readDay() {
    store.get(k).onsuccess = (e) => {
      records = e.target.result ?? (demo ? samples() : [])
    }
    store.getAllKeys().onsuccess = (e) => {
      days = e.target.result
        .filter((x) => /^live:\d{4}-\d{2}-\d{2}$/.test(x))
        .map((x) => x.slice(5))
        .sort()
        .reverse()
    }
  }
  // Move the legacy register atomically, keeping all events with their original waybill.
  store.get('live').onsuccess = (e) => {
    const old = e.target.result
    if (!old) {
      readDay()
      return
    }
    const groups = new Map()
    for (const parcel of old) {
      const time = parcel.events.at(-1)?.time
      const day = Number.isFinite(time) ? dayPHT(time) : lastDay
      if (!groups.has(day)) groups.set(day, [])
      groups.get(day).push(parcel)
    }
    for (const [day, group] of groups) {
      const dest = 'live:' + day
      store.get(dest).onsuccess = (event) => {
        const existing = event.target.result || []
        store.put([...existing, ...group], dest)
      }
    }
    store.delete('live').onsuccess = readDay
  }
  tx.oncomplete = () => {
    if (id !== loadId) return
    data = records
    for (const name of ['add', 'importExcel', 'manageFiles']) $(name).disabled = false
    $('daySelect').replaceChildren(
      new Option('Today · ' + lastDay, lastDay),
      ...days.filter((d) => d !== lastDay).map((d) => new Option('History · ' + d, d)),
    )
    $('daySelect').value = activeDay
    render()
    scheduleDay()
  }
  tx.onabort = () => {
    $('result').textContent =
      'Could not load daily registers. Check storage and reopen the app. Previous records are preserved.'
  }
}
