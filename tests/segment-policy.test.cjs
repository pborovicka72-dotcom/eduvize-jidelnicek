const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');

const html = readFileSync(new URL('../config.html', `file://${__filename}`), 'utf8');
const config = readFileSync(new URL('../config.js', `file://${__filename}`), 'utf8');

test('menu selects the same NSP segments as documents', () => {
  assert.match(config, /allowed:window\.EduvizeNSPPicker\.contentAllowed/);
  assert.doesNotMatch(html, /segment-policy\.js/);
});

test('shared output mode can identify the menu editor', () => {
  assert.match(html, /<html\s+lang="cs"\s+data-kiosk-app="menu">/);
});
