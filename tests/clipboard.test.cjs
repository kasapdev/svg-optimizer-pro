const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function environment({ commandResult = true, commandThrows = false,
                       selectThrows = false, clipboardRejects = false } = {}) {
  let focusRestores = 0;
  let copiedText;
  const document = { readyState: 'loading', addEventListener() {},
    documentElement: { setAttribute() {} } };
  function element(tag) {
    const node = { tagName: tag.toUpperCase(), style: {}, children: [],
      classList: { add() {} }, setAttribute() {}, parentNode: null,
      appendChild(child) { this.children.push(child); child.parentNode = this; },
      remove() {
        if (this.parentNode) {
          const parent = this.parentNode;
          parent.children.splice(parent.children.indexOf(this), 1);
          this.parentNode = null;
        }
        if (document.activeElement === this) document.activeElement = document.body;
      },
      select() {
        document.activeElement = this;
        if (selectThrows) throw new Error('selection unavailable');
      }
    };
    return node;
  }
  const editor = { focus(options) {
    assert.equal(options.preventScroll, true);
    document.activeElement = editor;
    focusRestores++;
  } };
  document.body = element('body');
  document.activeElement = editor;
  document.createElement = element;
  document.execCommand = command => {
    assert.equal(command, 'copy');
    copiedText = document.activeElement.value;
    if (commandThrows) throw new Error('clipboard denied');
    return commandResult;
  };
  const window = { isSecureContext: clipboardRejects };
  const navigator = clipboardRejects ? { clipboard: {
    writeText() { return Promise.reject(new Error('clipboard denied')); }
  } } : {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets/js/core.js'), 'utf8'), {
    window, document, navigator, localStorage: { getItem() { return null; } }, setTimeout() {}
  });
  return { core: window.WUS, document, editor, get focusRestores() { return focusRestores; },
    get copiedText() { return copiedText; } };
}

for (const [name, options, expected] of [
  ['successful legacy copy', {}, true],
  ['legacy copy returns false', { commandResult: false }, false],
  ['legacy copy throws', { commandThrows: true }, false],
  ['selection throws', { selectThrows: true }, false],
  ['modern clipboard rejects then legacy copy throws',
    { clipboardRejects: true, commandThrows: true }, false]
]) {
  test(name + ' cleans up the temporary field and restores focus', async () => {
    const fixture = environment(options);
    assert.equal(await fixture.core.copy('synthetic clipboard text'), expected);
    assert.equal(fixture.document.body.children.filter(x => x.tagName === 'TEXTAREA').length, 0);
    assert.equal(fixture.document.activeElement, fixture.editor);
    assert.equal(fixture.focusRestores, 1);
    if (!options.selectThrows) assert.equal(fixture.copiedText, 'synthetic clipboard text');
  });
}
