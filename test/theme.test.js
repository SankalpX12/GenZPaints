const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const script = fs.readFileSync(path.join(__dirname, '../public/js/theme.js'), 'utf8');

function createPage(initialTheme, storageUnavailable) {
    const root = { dataset: {} };
    const listeners = {};
    const windowListeners = {};
    const attributes = {};
    const toggle = {
        setAttribute: function (name, value) { attributes[name] = value; },
        addEventListener: function (name, callback) { listeners[name] = callback; }
    };
    const navigation = { appendChild: function () {} };
    const storage = {
        value: initialTheme,
        getItem: function () {
            if (storageUnavailable) throw new Error('Storage unavailable');
            return this.value;
        },
        setItem: function (key, value) {
            if (storageUnavailable) throw new Error('Storage unavailable');
            this.value = value;
        }
    };
    const document = {
        documentElement: root,
        addEventListener: function (name, callback) { listeners[name] = callback; },
        querySelector: function () { return navigation; },
        createElement: function () { return toggle; }
    };

    vm.runInNewContext(script, {
        document: document,
        localStorage: storage,
        window: { addEventListener: function (name, callback) { windowListeners[name] = callback; } }
    });
    listeners.DOMContentLoaded();

    return { root: root, listeners: listeners, windowListeners: windowListeners, attributes: attributes, storage: storage };
}

test('theme switch restores, toggles, and persists the preference', function () {
    const page = createPage('dark', false);
    assert.equal(page.root.dataset.theme, 'dark');
    assert.equal(page.attributes['aria-checked'], 'true');

    page.listeners.click();
    assert.equal(page.root.dataset.theme, 'light');
    assert.equal(page.attributes['aria-checked'], 'false');
    assert.equal(page.storage.value, 'light');

    page.windowListeners.storage({ key: 'genzpaints-theme', newValue: 'dark' });
    assert.equal(page.root.dataset.theme, 'dark');
    assert.equal(page.attributes['aria-checked'], 'true');
});

test('theme switch still works when browser storage is unavailable', function () {
    const page = createPage(null, true);
    assert.equal(page.root.dataset.theme, 'light');
    page.listeners.click();
    assert.equal(page.root.dataset.theme, 'dark');
    assert.equal(page.attributes['aria-checked'], 'true');
});