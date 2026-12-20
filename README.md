# ParcelGuard

ParcelGuard is a static mobile web app for high-value parcel monitoring. The Windows receiver runs separately on a private Wi-Fi network.

## Project layout

| Path | Purpose |
| --- | --- |
| `index.html` | Dashboard, forms, dialogs and ordered script references |
| `css/app.css`, `css/phone.css` | Main styles and mobile layout |
| `js/shared.js` | DOM helpers, icons, status labels and formatting |
| `js/storage.js` | IndexedDB, daily registers, history and demo records |
| `js/register.js`, `js/parcels.js` | Dashboard, search, editing, saving and deletion |
| `js/camera.js`, `js/scan.js` | Stamped photo and video capture, barcode and label recognition |
| `js/navigation.js`, `js/mobile.js` | Mobile sections, drafts, installation and updates |
| `js/import.js`, `js/files.js`, `js/transfer.js` | Spreadsheet import, evidence folders, ZIP creation and PC transfer |
| `js/start.js` | Opens the register after the feature scripts load |
| `vendor/` | Bundled libraries, scanner data and licenses |
| `receiver/` | Go receiver source, tests and [Windows setup guide](receiver/README.txt) |
| `scripts/check.mjs` | Checks local references, offline cache entries, versions and script syntax |

The site root contains the public [Excel template](Waybill-template.xlsx), [Windows receiver](ParcelGuard-Windows.zip), app icons, manifest, service worker and [update page](update.html). Keep these paths stable for installed clients and existing links.

## Local development

Run `python3 -m http.server 8000 --bind 127.0.0.1` from the repository root and open [localhost](http://127.0.0.1:8000/). The static app has no build step. The JavaScript files are classic scripts sharing a browser scope. Preserve their load order in `index.html`.

Use demo mode or a separate browser profile for testing. Parcel records and media live in IndexedDB for the current origin and browser profile. An installation on another origin has separate storage.

Run `node scripts/check.mjs` to check the web files. For receiver tests, run `go test ./...` inside `receiver/` with the Go toolchain specified in `go.mod`.

## Updating the installed app

When publishing a new version, update the build number in `release.json`, `sw.js` and `index.html`, including the visible version labels. List new offline assets in `sw.js` and check the paths in `update.html`. Test a first load and an offline reload on the same origin.
