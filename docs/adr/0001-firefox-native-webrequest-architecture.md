---
status: accepted
---

# Use Firefox-native `webRequestBlocking` and virtual device fingerprints instead of upstream Chrome's DNR + `MAIN`-world fetch hijacking

Upstream `tjsky/TabulaBili` v1.2.0 targets Chrome MV3, which lacks `webRequestBlocking`, so it intercepts `window.fetch` in `world: "MAIN"` (`content-main.js`), scrapes `buvid3`/`buvid4` from `document.cookie`, and mutates a single global `declarativeNetRequest` session rule per request. We instead implement all four working modes, per-tab Mixed Mode alternation, and cookie sanitization directly inside Firefox's `webRequest.onBeforeSendHeaders` blocking listener, and implement Fingerprint Reset by fetching a fresh anonymous `buvid3`/`buvid4` pair from Bilibili's public SPI endpoint (with a `document.cookie` fallback) under the existing permission set.

## Considered Options

- **Port upstream Chrome's DNR + `content-main.js` fetch hijack**: Rejected because mutating a shared DNR rule ID causes multi-tab races in Mixed Mode, monkey-patching `window.fetch` is brittle against site updates, and scraping `document.cookie` at `document_start` can leave stale fingerprints in storage.
- **Add Firefox `cookies` permission to delete real `buvid3`/`buvid4` cookies from background**: Rejected because adding a new permission triggers an AMO permission-upgrade prompt for existing users, blocking silent auto-updates, and deleting real cookies affects other Bilibili tabs.

## Consequences

- Future maintainers comparing against upstream `tjsky/TabulaBili` will intentionally not find `rules.json` or `content-main.js`; all header rewriting lives in `core.js` + `background.js`.
- Existing AMO users upgrade silently to v1.2.0 with zero new permissions.
- Fingerprint Reset works from any tab without reloading the page or mutating the browser's real Bilibili cookies; if Bilibili ever restricts `/x/frontend/finger/spi`, the extension falls back to clearing `document.cookie` on an active Bilibili homepage tab.
