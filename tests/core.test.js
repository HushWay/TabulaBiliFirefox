const test = require('node:test');
const assert = require('node:assert/strict');

const Core = require('../core.js');

test('resolveModeFromStorage migrates legacy boolean settings and defaults new installs to explore', () => {
  assert.deepEqual(Core.resolveModeFromStorage({}), {
    mode: Core.MODES.EXPLORE,
    shouldPersist: true,
    migratedFromLegacy: false
  });

  assert.deepEqual(Core.resolveModeFromStorage({ isTabulaBiliEnabled: true }), {
    mode: Core.MODES.PURE,
    shouldPersist: true,
    migratedFromLegacy: true
  });

  assert.deepEqual(Core.resolveModeFromStorage({ isTabulaBiliEnabled: false }), {
    mode: Core.MODES.NATIVE,
    shouldPersist: true,
    migratedFromLegacy: true
  });

  assert.deepEqual(
    Core.resolveModeFromStorage({ bili_mode: 'mixed', isTabulaBiliEnabled: true }),
    {
      mode: Core.MODES.MIXED,
      shouldPersist: false,
      migratedFromLegacy: false
    }
  );

  assert.deepEqual(Core.resolveModeFromStorage({ bili_mode: 'refresh' }), {
    mode: Core.MODES.EXPLORE,
    shouldPersist: true,
    migratedFromLegacy: false
  });

  assert.deepEqual(Core.resolveModeFromStorage({ bili_mode: 'origin' }), {
    mode: Core.MODES.NATIVE,
    shouldPersist: true,
    migratedFromLegacy: false
  });
});

test('extractDeviceFingerprintCookie keeps only buvid3/buvid4 including base64 padding', () => {
  const raw =
    'SESSDATA=secret123; DedeUserID=42; buvid3=AAA-111infoc; bili_jct=csrf; buvid4=BBB-222-NUJruCy3==; sid=xyz';
  assert.equal(
    Core.extractDeviceFingerprintCookie(raw),
    'buvid3=AAA-111infoc; buvid4=BBB-222-NUJruCy3=='
  );

  assert.equal(Core.extractDeviceFingerprintCookie('SESSDATA=abc; buvid3=ONLY3'), 'buvid3=ONLY3');
  assert.equal(Core.extractDeviceFingerprintCookie('SESSDATA=abc; DedeUserID=1'), '');
  assert.equal(Core.extractDeviceFingerprintCookie(''), '');
});

test('buildSpiFingerprint validates SPI payload and formats cookie header', () => {
  assert.deepEqual(
    Core.buildSpiFingerprint({
      code: 0,
      data: { b_3: 'B3-VAL', b_4: 'B4-VAL==' }
    }),
    {
      buvid3: 'B3-VAL',
      buvid4: 'B4-VAL==',
      cookieHeader: 'buvid3=B3-VAL; buvid4=B4-VAL=='
    }
  );

  assert.deepEqual(
    Core.buildSpiFingerprint({
      code: 0,
      data: { b_3: 'B3-ONLY', b_4: '' }
    }),
    {
      buvid3: 'B3-ONLY',
      buvid4: '',
      cookieHeader: 'buvid3=B3-ONLY'
    }
  );

  assert.equal(Core.buildSpiFingerprint({ code: -400, data: { b_3: 'X' } }), null);
  assert.equal(Core.buildSpiFingerprint({ code: 0, data: {} }), null);
});

test('rewriteRequestHeaders enforces pure, explore, mixed, and native policies', () => {
  const baseHeaders = [
    { name: 'Accept', value: 'application/json' },
    { name: 'Cookie', value: 'SESSDATA=secret; buvid3=REAL3; buvid4=REAL4==' },
    { name: 'Referer', value: 'https://www.bilibili.com/' }
  ];

  // Pure strips entire Cookie header
  assert.deepEqual(Core.rewriteRequestHeaders(baseHeaders, { mode: Core.MODES.PURE }), [
    { name: 'Accept', value: 'application/json' },
    { name: 'Referer', value: 'https://www.bilibili.com/' }
  ]);

  // Explore without virtual fingerprint retains only real buvid3/buvid4
  assert.deepEqual(Core.rewriteRequestHeaders(baseHeaders, { mode: Core.MODES.EXPLORE }), [
    { name: 'Accept', value: 'application/json' },
    { name: 'Referer', value: 'https://www.bilibili.com/' },
    { name: 'Cookie', value: 'buvid3=REAL3; buvid4=REAL4==' }
  ]);

  // Explore with virtual fingerprint substitutes the virtual fingerprint
  assert.deepEqual(
    Core.rewriteRequestHeaders(baseHeaders, {
      mode: Core.MODES.EXPLORE,
      virtualFingerprint: 'buvid3=VIRT3; buvid4=VIRT4=='
    }),
    [
      { name: 'Accept', value: 'application/json' },
      { name: 'Referer', value: 'https://www.bilibili.com/' },
      { name: 'Cookie', value: 'buvid3=VIRT3; buvid4=VIRT4==' }
    ]
  );

  // Mixed alternates odd (generalized) and even (native pass-through)
  assert.deepEqual(
    Core.rewriteRequestHeaders(baseHeaders, {
      mode: Core.MODES.MIXED,
      mixedRequestIndex: 1
    }),
    [
      { name: 'Accept', value: 'application/json' },
      { name: 'Referer', value: 'https://www.bilibili.com/' },
      { name: 'Cookie', value: 'buvid3=REAL3; buvid4=REAL4==' }
    ]
  );
  assert.equal(
    Core.rewriteRequestHeaders(baseHeaders, {
      mode: Core.MODES.MIXED,
      mixedRequestIndex: 2
    }),
    null
  );

  // Native passes through unmodified
  assert.equal(Core.rewriteRequestHeaders(baseHeaders, { mode: Core.MODES.NATIVE }), null);
});

test('isBilibiliHomeUrl strictly matches homepage only', () => {
  assert.equal(Core.isBilibiliHomeUrl('https://www.bilibili.com/'), true);
  assert.equal(Core.isBilibiliHomeUrl('https://www.bilibili.com/?spm_id_from=333.1007'), true);
  assert.equal(Core.isBilibiliHomeUrl('https://www.bilibili.com/video/BV1xx411c7mD/'), false);
  assert.equal(Core.isBilibiliHomeUrl('https://search.bilibili.com/all?keyword=foo'), false);
  assert.equal(Core.isBilibiliHomeUrl('https://notbilibili.com/'), false);
  assert.equal(Core.isBilibiliHomeUrl('about:debugging'), false);
});
