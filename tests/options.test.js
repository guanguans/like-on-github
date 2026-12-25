'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../assets/lib/options.js'), 'utf8');

function createOptions(loadError) {
    const values = {
        token: 'test-token', path: 'README.md', committer_name: 'Example',
        committer_email: 'example@example.com', repo: 'links', owner: 'example'
    };
    const messages = [];
    let click;
    let callback;
    let writes = [];
    const runtime = {};
    const document = {};
    function $(selector) {
        if (typeof selector === 'function') {
            selector();
            return;
        }
        if (selector === document) {
            return {on(event, target, handler) { click = handler; }};
        }
        return {
            val(value) {
                const key = selector.slice(1);
                if (arguments.length) values[key] = value;
                return values[key];
            },
            html(value) { messages.push(value); return this; },
            text(value) { messages.push(value); return this; }
        };
    }
    $.each = (items, fn) => items.forEach((value, index) => fn(index, value));
    const chrome = {runtime, storage: {sync: {
        get(key, done) {
            runtime.lastError = loadError ? {message: loadError} : undefined;
            done({});
            runtime.lastError = undefined;
        },
        set(value, done) { writes.push(value); callback = done; }
    }}};
    vm.runInNewContext(source, {chrome, document, $, window: {scrollTo() {}}});
    return {
        messages, writes, runtime, values,
        save() { click({preventDefault() {}}); },
        finish(error) {
            runtime.lastError = error ? {message: error} : undefined;
            callback();
            runtime.lastError = undefined;
        }
    };
}

test('waits for one settings write before reporting success', () => {
    const options = createOptions();
    options.save();
    assert.equal(options.writes.length, 1);
    options.save();
    assert.equal(options.writes.length, 1);
    assert.equal(options.messages.length, 0);
    options.finish();
    assert.match(options.messages.at(-1), /saved/i);
});

test('clearing a custom path saves the README.md default', () => {
    const options = createOptions();
    for (const field of Object.keys(options.values)) options.values[field] = '';
    options.save();
    assert.equal(options.writes[0].path, 'README.md');
    options.finish();
    assert.equal(options.values.path, 'README.md');
});

test('preserves a custom path when saving options', () => {
    const options = createOptions();
    options.values.path = 'notes/links.md';
    options.save();
    options.finish();
    assert.equal(options.writes[0].path, 'notes/links.md');
    assert.equal(options.values.path, 'notes/links.md');
});

test('reports settings load failure', () => {
    const options = createOptions('Storage unavailable');
    assert.match(options.messages.at(-1), /Could not load settings from Chrome storage/);
});

test('reports a storage write failure rather than claiming success', () => {
    const options = createOptions();
    options.save();
    options.finish('Storage quota exceeded');
    assert.match(options.messages.at(-1), /Could not save settings to Chrome storage/);
    assert.doesNotMatch(options.messages.at(-1), /test-token|example@example.com/);
});
