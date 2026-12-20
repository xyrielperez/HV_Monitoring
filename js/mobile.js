;(() => {
  const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone
  const storage = navigator.storage
  const persist = async () => {
    try {
      if (storage?.persist && !(await storage.persisted())) await storage.persist()
    } catch {}
  }
  let promptEvent
  const update = async () => {
    $('installApp').hidden = !promptEvent || installed()
    $('instructions').hidden = !!installed()
    $('device').textContent = installed() ? 'Storage' : 'Install app'
    try {
      const estimate = await storage.estimate()
      const granted = await storage.persisted?.()
      const mb = (n) =>
        (n / 1048576).toLocaleString(undefined, { maximumFractionDigits: 1 }) + ' MB'
      $('usage').textContent =
        mb(estimate.usage) +
        ' used of ' +
        mb(estimate.quota) +
        ' browser quota on this site. ' +
        (granted ? 'Persistent storage granted.' : 'Storage may be reclaimed when space runs low.')
      $('protect').hidden = granted || !storage.persist
    } catch {
      $('usage').textContent = 'Storage estimate unavailable.'
    }
  }
  $('device').onclick = () => {
    update()
    $('deviceInfo').showModal()
  }
  $('versionInfo').onclick = () => $('device').click()
  $('protect').onclick = async () => {
    await persist()
    await update()
    if (!$('protect').hidden) $('protect').textContent = 'Persistence unavailable · Retry'
  }
  $('installApp').onclick = async () => {
    const pending = promptEvent
    if (!pending) return
    promptEvent = null
    await pending.prompt()
    await pending.userChoice
    update()
  }
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    promptEvent = e
    update()
  })
  window.addEventListener('appinstalled', () => {
    promptEvent = null
    persist()
    update()
  })
  if (installed()) persist()
  $('form').addEventListener('submit', persist)
  $('commit').addEventListener('click', persist)
  update()
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    const sw = navigator.serviceWorker
    const status = $('updateStatus'),
      button = $('checkUpdate')
    const build = Number(document.documentElement.dataset.build)
    const report = async () => {
      const worker = sw.controller
      if (!worker) return null
      return new Promise((resolve) => {
        const channel = new MessageChannel()
        const timer = setTimeout(() => {
          channel.port1.close()
          resolve(null)
        }, 2500)
        channel.port1.onmessage = (e) => {
          clearTimeout(timer)
          channel.port1.close()
          resolve(e.data)
        }
        worker.postMessage('version', [channel.port2])
      })
    }
    async function refresh() {
      const info = await report()
      if (!info) return false
      if (info.build !== build) {
        $('upgradeBanner').hidden = false
        $('offlineState').textContent = 'Update ready'
        status.textContent = 'Save your work, close this panel and tap Reload app.'
      } else {
        $('offlineState').textContent = info.complete ? 'Ready offline' : 'Scanner download pending'
        if (typeof pcTransfer !== 'function' || !$('sendPC').onclick) {
          status.textContent = 'Transfer files incomplete. Open the mobile update link.'
          return false
        }
        status.textContent = 'Version ' + build + ' loaded · PC transfer available.'
      }
      return true
    }
    const registration = sw.register('./sw.js?release=' + build, { updateViaCache: 'none' })
    sw.addEventListener('controllerchange', refresh)
    sw.addEventListener('message', (e) => {
      if (e.data === 'offline-status') refresh()
    })
    registration
      .then(() => sw.ready)
      .then(refresh)
      .catch(() => {
        $('offlineState').textContent = 'Offline setup failed'
      })
    async function check() {
      if (button.disabled) return
      button.disabled = true
      status.textContent = 'Checking for updates…'
      try {
        const reg = await registration
        const response = await fetch('./release.json?t=' + Date.now(), { cache: 'no-store' })
        if (!response.ok) throw Error()
        const latest = (await response.json()).build
        if (!Number.isInteger(latest)) throw Error()
        if (latest > build) {
          status.textContent = 'Downloading version ' + latest + '…'
          await sw.register('./sw.js?release=' + latest, { updateViaCache: 'none' })
        } else await reg.update()
        if (!(await refresh())) throw Error()
        if (latest > build && $('upgradeBanner').hidden)
          status.textContent = 'Downloading update. Watch for Reload app.'
        sw.controller?.postMessage('retry')
      } catch {
        status.textContent = 'Could not verify the latest version. Check your connection and retry.'
      } finally {
        button.disabled = false
      }
    }
    button.onclick = check
    window.addEventListener('online', check)
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && navigator.onLine) check()
    })
    if (navigator.onLine) check()
  } else {
    $('checkUpdate').hidden = true
    $('offlineState').textContent = 'Open the HTTPS site to enable offline installation.'
  }
})()
