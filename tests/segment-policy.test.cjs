const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const { test } = require('node:test');

const calls = [];
const window = {
  EduvizeNSPPicker: { contentAllowed: (w, h) => w >= 720 && h >= 720 },
  EduvizeNSPLayouts: {
    interactionAllowed(w, h, app, mode) {
      calls.push({ w, h, app, mode });
      return !(w <= 1280 && h >= 1600);
    },
  },
};
runInNewContext(readFileSync(new URL('../segment-policy.js', `file://${__filename}`), 'utf8'), { window });

test('menu picker excludes tiny and tall narrow segments in both interaction modes', () => {
  const allowed = window.EduvizeMenuSegmentAllowed;
  for (const interaction of ['display', 'interactive']) {
    assert.equal(allowed(872, 1672, 'landscape', 6, 1), false, `${interaction}: style 6 segment 1`);
    assert.equal(allowed(872, 488, 'landscape', 6, 3), false, `${interaction}: tiny segment`);
    assert.equal(allowed(2968, 1672, 'landscape', 6, 2), true, `${interaction}: usable segment`);
  }
  assert.deepEqual(calls[0], { w: 872, h: 1672, app: 'menu', mode: 'nsp' });
  assert.ok(calls.every(call => call.app === 'menu' && call.mode === 'nsp'));
});

test('menu editor loads its rule before mounting the picker', () => {
  const html = readFileSync(new URL('../config.html', `file://${__filename}`), 'utf8');
  const config = readFileSync(new URL('../config.js', `file://${__filename}`), 'utf8');
  assert.ok(html.indexOf('segment-policy.js?') < html.indexOf('config.js?'));
  assert.match(config, /allowed:window\.EduvizeMenuSegmentAllowed/);
});
