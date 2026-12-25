const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function loadCore() {
  const listeners = {};
  const document = {
    readyState: 'loading',
    documentElement: { setAttribute() {} },
    addEventListener(name, fn) { listeners[name] = fn; }
  };
  const window = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets/js/core.js'), 'utf8'), {
    document, window, localStorage: { getItem() { return null; } }
  });
  return { core: window.WUS, keydown: listeners.keydown };
}

function keyEvent(overrides = {}) {
  return {
    key: 'Enter', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false,
    target: { tagName: 'TEXTAREA' }, defaultPrevented: false, isComposing: false,
    preventDefault() { this.defaultPrevented = true; }, ...overrides
  };
}

test('composition confirmation does not trigger an application shortcut', () => {
  const { core, keydown } = loadCore();
  let calls = 0;
  core.registerShortcut('mod+enter', () => calls++);
  for (const state of [{ isComposing: true }, { keyCode: 229 }]) {
    const event = keyEvent(state);
    keydown(event);
    assert.equal(calls, 0);
    assert.equal(event.defaultPrevented, false);
  }
});

test('an event consumed by an earlier handler is left alone', () => {
  const { core, keydown } = loadCore();
  let calls = 0;
  core.registerShortcut('mod+enter', () => calls++);
  keydown(keyEvent({ defaultPrevented: true }));
  assert.equal(calls, 0);
});

test('the same shortcut works normally after composition ends', () => {
  const { core, keydown } = loadCore();
  let calls = 0;
  core.registerShortcut('mod+enter', () => calls++);
  keydown(keyEvent({ isComposing: true }));
  const event = keyEvent();
  keydown(event);
  assert.equal(calls, 1);
  assert.equal(event.defaultPrevented, true);
});
