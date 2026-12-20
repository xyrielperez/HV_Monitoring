// Run with Node from any directory. No npm dependencies are needed.
import assert from 'node:assert/strict'
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { Script, runInNewContext } from 'node:vm'

const root = new URL('../', import.meta.url)
const read = (path) => readFileSync(new URL(path, root), 'utf8')
const html = read('index.html')
const release = JSON.parse(read('release.json')).build
const manifest = JSON.parse(read('manifest.webmanifest'))
const { build, core, extras } = runInNewContext(read('sw.js') + '\n;({build,core,extras})', {
  self: { addEventListener() {} },
})
assert.equal(build, release, 'Service worker version differs from release.json')
assert.ok(
  html.includes('data-build="' + release + '"'),
  'Dashboard build differs from release.json',
)
assert.ok(html.includes('ParcelGuard · v' + release), 'Check the displayed version')
const cached = new Set([...core, ...extras])
for (const path of cached) assert.ok(existsSync(new URL(path, root)), 'Missing cache file: ' + path)
for (const icon of manifest.icons) assert.ok(cached.has(icon.src), 'Uncached icon: ' + icon.src)
const urls = Array.from(html.matchAll(/(?:src|href)="(?:\.\/)?([^"?]+)/g), (m) => m[1])
for (const path of urls) {
  assert.ok(existsSync(new URL(path, root)), 'Broken reference: ' + path)
  if (!path.endsWith('.zip')) assert.ok(cached.has(path), 'Missing from offline cache: ' + path)
}
for (const dir of ['js', 'css']) {
  for (const file of readdirSync(new URL(dir + '/', root))) {
    const path = dir + '/' + file
    assert.ok(urls.includes(path), 'Missing from index.html: ' + path)
    if (dir === 'js') new Script(read(path), { filename: path })
  }
}
assert.equal(urls.at(-1), 'js/start.js', 'Database initialization should run last')
for (const [i, script] of [
  ...read('update.html').matchAll(/<script>([\s\S]*?)<\/script>/g),
].entries()) {
  new Script(script[1], { filename: 'update.html script ' + i })
}
console.log(
  'ParcelGuard v' +
    build +
    ' passed. Checked ' +
    cached.size +
    ' cached files, page references and script syntax.',
)
