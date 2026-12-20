function reset() {
  page = 0
  $('query').value = ''
  $('filter').selectedIndex = 0
}
$('mode').onclick = () => {
  demo = !demo
  selectDay(lastDay)
}
const mediaCount = (p) =>
  p.events.reduce((sum, e) => sum + (e.media?.length || 0) + Number(!!e.photo), 0)
function render() {
  document.dispatchEvent(new Event('register-rendered'))
  $('daySelect').disabled = demo
  $('returnToday').hidden = !historical()
  $('quickScan').disabled = $('add').disabled = $('importExcel').disabled = historical()
  $('dailyInfo').textContent = historical()
    ? 'History · Viewing, deletion and export apply only to this date.'
    : 'Every day starts empty at midnight PHT. Select a previous date to view or export its parcels and media. History uses device storage.'
  $('emptyPC').hidden = !!data.length
  $('mode').textContent = demo ? 'My register' : 'View demo'
  $('demo').hidden = !demo
  const withFiles = data.filter((p) => mediaCount(p) > 0).length
  $('totalCount').textContent = data.length.toLocaleString()
  $('filesCount').textContent = withFiles.toLocaleString()
  const q = $('query').value.trim().toLowerCase()
  shown = data.filter(
    (p) =>
      (!$('filter').selectedIndex || p.events[0].status === $('filter').value) &&
      [p.way, p.owner, p.address, p.desc, p.events[0].place].some((v) =>
        (v || '').toLowerCase().includes(q),
      ),
  )
  $('registerCount').textContent = shown.length
  page = Math.min(page, Math.max(0, Math.ceil(shown.length / 8) - 1))
  const start = page * 8
  $('rows').innerHTML = shown
    .slice(start, start + 8)
    .map((p, i) => {
      const n = mediaCount(p),
        e = p.events[0],
        [m, d, ...t] = stamp(e.time).split(', ')
      return (
        '<tr data-index="' +
        (start + i) +
        '"><td><button class="way">' +
        esc(p.way) +
        '</button>' +
        '</td><td class="desc">' +
        esc(p.owner || '—') +
        '</td><td class="desc">' +
        '<span class="addressPin">' +
        icon('pin') +
        '</span>' +
        esc(p.address || '—') +
        '</td><td class="desc ' +
        (e.place ? '' : 'noHub') +
        '">' +
        esc(e.place || '—') +
        '</td><td>' +
        tag(e.status) +
        '</td><td>' +
        m +
        ', ' +
        d +
        '<small>' +
        t.join(' ') +
        '</small></td><td><span class="fileBadge">' +
        icon('folder') +
        n +
        (n === 1 ? ' file' : ' files') +
        '</span>' +
        icon('arrow') +
        '</td></tr>'
      )
    })
    .join('')
  $('blank').hidden = !!shown.length
  $('blank').innerHTML = data.length
    ? '<div class="emptySymbol">' +
      icon('search') +
      '</div><h2>No matching parcels</h2><button onclick="reset();render()">Clear filters</button>'
    : '<div class="emptySymbol">' +
      icon('box') +
      '</div><h2>No parcels yet</h2><p>Scan a waybill or import your daily parcel list.</p><div class="row emptyActions"><button class="primary" onclick="edit()">' +
      icon('plus') +
      'Add parcel</button><button onclick="$(&quot;importExcel&quot;).click()">' +
      icon('upload') +
      'Import Excel</button></div>'
  $('count').textContent = shown.length
    ? start + 1 + '–' + Math.min(start + 8, shown.length) + ' of ' + shown.length + ' parcels'
    : '0 parcels'
  $('prev').disabled = !page
  $('next').disabled = start + 8 >= shown.length
  $('page').textContent = page + 1
  $('sendPC').disabled = $('download').disabled = !data.length
}
$('prev').onclick = () => {
  page--
  render()
}
$('next').onclick = () => {
  page++
  render()
}
$('filter').onchange = $('query').oninput = () => {
  page = 0
  render()
}
$('rows').onclick = (e) => edit(shown[e.target.closest('tr').dataset.index])
