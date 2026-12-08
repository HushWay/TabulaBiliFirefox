(function initTabulaBiliCore(root) {
  const MODES = Object.freeze({
    PURE: 'pure',
    EXPLORE: 'explore',
    MIXED: 'mixed',
    NATIVE: 'native'
  });

  const VALID_MODES = Object.freeze([
    MODES.PURE,
    MODES.EXPLORE,
    MODES.MIXED,
    MODES.NATIVE
  ]);

  const MODE_ALIASES = Object.freeze({
    pure: MODES.PURE,
    explore: MODES.EXPLORE,
    refresh: MODES.EXPLORE,
    mixed: MODES.MIXED,
    native: MODES.NATIVE,
    origin: MODES.NATIVE
  });

  const DEFAULT_NEW_INSTALL_MODE = MODES.EXPLORE;

  const STORAGE_KEYS = Object.freeze({
    MODE: 'bili_mode',
    LEGACY_ENABLED: 'isTabulaBiliEnabled',
    VIRTUAL_FINGERPRINT: 'bili_virtual_fingerprint'
  });

  const MESSAGES = Object.freeze({
    REFRESH_FEED: 'TABULABILI_REFRESH_FEED',
    RESET_FINGERPRINT: 'TABULABILI_RESET_FINGERPRINT',
    CLEAR_DOCUMENT_FINGERPRINT: 'TABULABILI_CLEAR_DOCUMENT_FINGERPRINT'
  });

  const FEED_REQUEST_PATTERN = /\/x\/web-interface\/(?:wbi\/)?index\/top\/.*rcmd/i;
  const SPI_ENDPOINT = 'https://api.bilibili.com/x/frontend/finger/spi';

  function normalizeMode(value) {
    if (typeof value !== 'string') {
      return null;
    }

    return MODE_ALIASES[value.trim().toLowerCase()] ?? null;
  }

  function resolveModeFromStorage(stored = {}) {
    const rawMode = stored[STORAGE_KEYS.MODE];
    const normalized = normalizeMode(rawMode);
    if (normalized) {
      return {
        mode: normalized,
        shouldPersist: rawMode !== normalized,
        migratedFromLegacy: false
      };
    }

    if (typeof stored[STORAGE_KEYS.LEGACY_ENABLED] === 'boolean') {
      return {
        mode: stored[STORAGE_KEYS.LEGACY_ENABLED] ? MODES.PURE : MODES.NATIVE,
        shouldPersist: true,
        migratedFromLegacy: true
      };
    }

    return {
      mode: DEFAULT_NEW_INSTALL_MODE,
      shouldPersist: true,
      migratedFromLegacy: false
    };
  }

  function extractDeviceFingerprintCookie(cookieHeader) {
    if (typeof cookieHeader !== 'string' || !cookieHeader.trim()) {
      return '';
    }

    let buvid3 = '';
    let buvid4 = '';

    const parts = cookieHeader.split(';');
    for (const part of parts) {
      const separatorIndex = part.indexOf('=');
      if (separatorIndex <= 0) {
        continue;
      }

      const name = part.slice(0, separatorIndex).trim();
      const value = part.slice(separatorIndex + 1).trim();
      if (!value) {
        continue;
      }

      if (name === 'buvid3') {
        buvid3 = value;
      } else if (name === 'buvid4') {
        buvid4 = value;
      }
    }

    const pairs = [];
    if (buvid3) {
      pairs.push(`buvid3=${buvid3}`);
    }
    if (buvid4) {
      pairs.push(`buvid4=${buvid4}`);
    }

    return pairs.join('; ');
  }

  function buildSpiFingerprint(spiPayload) {
    if (!spiPayload || spiPayload.code !== 0 || !spiPayload.data) {
      return null;
    }

    const buvid3 = typeof spiPayload.data.b_3 === 'string' ? spiPayload.data.b_3.trim() : '';
    const buvid4 = typeof spiPayload.data.b_4 === 'string' ? spiPayload.data.b_4.trim() : '';

    if (!buvid3 || /[\s;,\x00-\x1f\x7f]/.test(buvid3 + buvid4)) {
      return null;
    }

    const cookieHeader = buvid4 ? `buvid3=${buvid3}; buvid4=${buvid4}` : `buvid3=${buvid3}`;
    return { buvid3, buvid4, cookieHeader };
  }

  function shouldSanitizeMixedRequest(requestIndex) {
    return Number.isInteger(requestIndex) && requestIndex > 0 && requestIndex % 2 === 1;
  }

  function rewriteRequestHeaders(requestHeaders = [], options = {}) {
    const mode = normalizeMode(options.mode) ?? DEFAULT_NEW_INSTALL_MODE;
    if (mode === MODES.NATIVE) {
      return null;
    }

    if (mode === MODES.MIXED && !shouldSanitizeMixedRequest(options.mixedRequestIndex ?? 1)) {
      return null;
    }

    const filteredHeaders = [];
    const existingCookies = [];

    for (const header of requestHeaders) {
      if (header && typeof header.name === 'string' && header.name.toLowerCase() === 'cookie') {
        if (typeof header.value === 'string' && header.value.trim()) {
          existingCookies.push(header.value.trim());
        }
      } else if (header) {
        filteredHeaders.push(header);
      }
    }

    if (mode === MODES.PURE) {
      return filteredHeaders;
    }

    const virtualFingerprint =
      typeof options.virtualFingerprint === 'string' ? options.virtualFingerprint.trim() : '';
    const targetCookie = extractDeviceFingerprintCookie(
      virtualFingerprint || existingCookies.join('; ')
    );

    if (!targetCookie) {
      return filteredHeaders;
    }

    return [...filteredHeaders, { name: 'Cookie', value: targetCookie }];
  }

  function isBilibiliHomeUrl(urlString) {
    if (typeof urlString !== 'string' || !urlString) {
      return false;
    }

    try {
      const parsed = new URL(urlString);
      return (
        (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
        parsed.hostname === 'www.bilibili.com' &&
        parsed.pathname === '/'
      );
    } catch {
      return false;
    }
  }

  function isBilibiliSiteUrl(urlString) {
    if (typeof urlString !== 'string' || !urlString) {
      return false;
    }

    try {
      const parsed = new URL(urlString);
      return (
        (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
        (parsed.hostname === 'bilibili.com' || parsed.hostname.endsWith('.bilibili.com'))
      );
    } catch {
      return false;
    }
  }

  const api = Object.freeze({
    MODES,
    VALID_MODES,
    DEFAULT_NEW_INSTALL_MODE,
    STORAGE_KEYS,
    MESSAGES,
    FEED_REQUEST_PATTERN,
    SPI_ENDPOINT,
    normalizeMode,
    resolveModeFromStorage,
    extractDeviceFingerprintCookie,
    buildSpiFingerprint,
    shouldSanitizeMixedRequest,
    rewriteRequestHeaders,
    isBilibiliHomeUrl,
    isBilibiliSiteUrl
  });

  root.TabulaBiliCore = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(globalThis);
