const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '../../app/assets/javascript/rft-sprint-6-back-links.js'), 'utf8');

function openPage(storage, url, referrer, heading) {
  const parsedUrl = new URL(url);
  const listeners = {};
  const link = {
    href: 'fallback.html',
    textContent: 'Back to fallback',
    addEventListener(name, callback) { this[name] = callback; }
  };
  let backCalls = 0;
  const window = {
    location: { href: url, origin: parsedUrl.origin, pathname: parsedUrl.pathname },
    sessionStorage: {
      getItem: (key) => storage.get(key) || null,
      setItem: (key, value) => storage.set(key, value)
    },
    history: { back() { backCalls++; } },
    addEventListener(name, callback) { listeners[name] = callback; }
  };
  const document = {
    referrer,
    querySelector: () => ({ textContent: heading }),
    querySelectorAll: () => [link]
  };
  vm.runInNewContext(script, { window, document, console });
  return { link, listeners, backCalls: () => backCalls };
}

test('Sprint 6 back link uses the actual previous heading and browser history', () => {
  const storage = new Map();
  const previousUrl = 'http://localhost:3000/mpr/rft-sprint-6/queue/awaiting-review';
  const previous = openPage(storage, previousUrl, '', ' Awaiting\n review ');
  previous.listeners.pagehide();
  const current = openPage(storage, 'http://localhost:3000/mpr/rft-sprint-6/patient-detail-parvati-srivastava.html', previousUrl, 'Parvati Srivastava');
  assert.equal(current.link.textContent, 'Back to Awaiting review');
  assert.equal(current.link.href, previousUrl);
  let prevented = false;
  current.link.click({ button: 0, preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(current.backCalls(), 1);
  current.link.click({ button: 0, ctrlKey: true, preventDefault() { assert.fail('Modified clicks should keep their normal behaviour'); } });
  assert.equal(current.backCalls(), 1);
});

test('Sprint 6 keeps the fallback when the previous page cannot be verified', () => {
  const storage = new Map();
  const previous = openPage(storage, 'http://localhost:3000/mpr/rft-sprint-6/dashboard.html', '', 'Registration overview');
  previous.listeners.pagehide();
  const current = openPage(storage, 'http://localhost:3000/mpr/rft-sprint-6/patient-detail-chana-wofsheimer.html', '', 'Chana Wofsheimer');
  assert.equal(current.link.href, 'fallback.html');
  assert.equal(current.link.textContent, 'Back to fallback');
  assert.equal(current.link.click, undefined);
});
