// Phone sections share one fixed navigation bar. Desktop keeps modal dialogs.
const sections = (() => {
  const nav = document.querySelector('nav.actions')
  const screens = {
    manageFiles: $('manager'),
    quickScan: $('modal'),
    importExcel: $('importer'),
    download: $('bulkZip'),
  }
  const drafts = new Map()
  const panels = [...new Set(Object.values(screens))]
  const background = [
    document.querySelector('header'),
    document.querySelector('.heading'),
    ...Array.from(document.querySelector('main').children).filter((el) => !el.contains(nav)),
  ]
  const draft = $('modal'),
    bulk = $('bulkZip')
  let active = null,
    dirty = false,
    pcPanel = false
  form.addEventListener('input', () => (dirty = true))
  function highlight(id) {
    for (const button of nav.children) {
      if (button.id === id) button.setAttribute('aria-current', 'page')
      else button.removeAttribute('aria-current')
    }
  }
  function changed() {
    return (
      draft.open &&
      (dirty || clips.length || (!current && (f.way.value || f.owner.value || f.address.value)))
    )
  }
  function draftKey(p) {
    return JSON.stringify([key(), p?.way || null])
  }
  function remember() {
    if (!changed()) return
    const fields = Array.from(form.elements)
      .filter((el) => el.name)
      .map((el) => [el.name, el.value])
    drafts.set(draftKey(current), {
      register: key(),
      way: current?.way,
      fields,
      files: $('photo').files,
      media: clips.slice(),
    })
  }
  function draftNotice() {
    const saved = Array.from(drafts.values()).find(
      (d) => d.register === key() && (!d.way || data.some((p) => p.way === d.way)),
    )
    $('resumeRow').hidden = !saved
    if (!saved) return
    $('draftLabel').textContent = saved.way ? 'Unsaved changes · ' + saved.way : 'Unsaved parcel'
    $('resumeDraft').onclick = () =>
      edit(saved.way ? data.find((p) => p.way === saved.way) : undefined)
  }
  function restore(p) {
    if (historical()) return
    const id = draftKey(p),
      saved = drafts.get(id)
    if (!saved) return
    for (const [name, value] of saved.fields) f[name].value = value
    if (saved.files.length) {
      $('photo').files = saved.files
      $('photo').onchange()
    }
    clips = saved.media
    review()
    dirty = true
    drafts.delete(id)
    draftNotice()
  }
  $('home').onclick = () => {
    if ($('save').disabled || $('importer').inert || transferring()) return
    remember()
    register()
    window.scrollTo(0, 0)
  }
  function transferring() {
    return bulk.open && !$('bulkProgress').hidden
  }
  function show(panel, tab) {
    if (!phoneLayout.matches && !active) {
      if (!panel.open) panel.showModal()
      return
    }
    if (!active) {
      document.body.classList.add('inSection')
      for (const el of background) el.inert = true
    }
    if (active && active !== panel) {
      active.querySelectorAll('video').forEach((video) => video.pause())
      active.hidden = true
    }
    active = panel
    panel.hidden = false
    panel.classList.add('mobilePage')
    highlight(tab)
    if (!panel.open) {
      if (panel === draft) dirty = false
      panel.show()
      panel.scrollTop = 0
    }
    if (panel === bulk) pcPanel = tab === 'manageFiles'
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      panel.animate?.([{ opacity: 0.8 }, { opacity: 1 }], { duration: 130 })
    }
  }
  function register() {
    active = null
    pcPanel = false
    for (const panel of panels) {
      if (panel.open) panel.close()
      panel.hidden = false
      panel.classList.remove('mobilePage')
    }
    highlight('home')
    draftNotice()
    document.body.classList.remove('inSection')
    for (const el of background) el.inert = false
  }
  function leave() {
    if (!active || transferring()) return
    if (active === bulk && pcPanel) {
      bulk.close()
      return
    }
    if (changed() && active !== draft) {
      show(draft, 'home')
      return
    }
    if (changed() && !confirm('Discard the unsaved parcel changes and captures?')) return
    register()
  }
  for (const panel of panels) {
    panel.addEventListener('close', () => {
      if (panel.open || active !== panel) return
      if (panel === bulk && pcPanel && $('manager').open) {
        pcPanel = false
        show($('manager'), 'manageFiles')
      } else if (panel !== draft && changed()) {
        if (panel === $('importer') && $('manager').open) $('manager').close()
        show(draft, 'home')
      } else register()
    })
  }
  // Reuse open sections so switching tabs never resets the form or its photos.
  nav.addEventListener(
    'click',
    (event) => {
      const button = event.target.closest('button')
      if (!button || !active) return
      const tab = button.id,
        target = screens[tab]
      if (!target) return
      if ($('save').disabled || $('importer').inert || transferring()) {
        event.stopImmediatePropagation()
        return
      }
      if (target === bulk && bulk.open && pcPanel) return
      if (!target.open) return
      event.stopImmediatePropagation()
      if (target === draft && current) {
        if (changed() && !confirm('Discard unsaved changes and start a new parcel?')) return
        draft.querySelectorAll('video').forEach((v) => v.pause())
        clearCaptures()
        dirty = false
        edit()
      }
      show(target, tab)
      if (tab === 'quickScan') $('scanNow').click()
    },
    true,
  )
  document.addEventListener('keydown', (e) => {
    if (active && e.key === 'Escape' && !document.querySelector('dialog:modal')) {
      e.preventDefault()
      leave()
    }
  })
  for (const id of ['close', 'dismiss', 'closeFiles']) {
    $(id).addEventListener(
      'click',
      (event) => {
        if (!active) return
        event.stopImmediatePropagation()
        leave()
      },
      true,
    )
  }
  document.addEventListener('register-rendered', draftNotice)
  return { show, highlight, restore }
})()
