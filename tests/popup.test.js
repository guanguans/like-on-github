'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

test('uses the current page URL and restores a popup removed by the page', () => {
    const source = fs.readFileSync(path.join(__dirname, '../like-on-github.js'), 'utf8');
    const document = {};
    const values = {};
    const handlers = {};
    let shortcut;
    let saved;
    let responseCallback;
    let popupExists = false;
    let nextTimer = 0;
    const timers = new Map();
    function JQuery(selector) {
        this.selector = selector;
        this.length = selector === '.logh' && !popupExists ? 0 : 1;
    }
    JQuery.prototype.ready = function (fn) { fn(); return this; };
    JQuery.prototype.on = function (event, selector, handler) {
        if (typeof handler === 'function') handlers[selector] = handler;
        return this;
    };
    for (const method of ['append', 'show', 'hide', 'focus', 'text', 'html', 'removeClass', 'addClass', 'empty', 'attr']) {
        JQuery.prototype[method] = function () {
            if (method === 'append' && this.selector === 'body') popupExists = true;
            return this;
        };
    }
    JQuery.prototype.val = function (value) {
        if (arguments.length) { values[this.selector] = value; return this; }
        return values[this.selector] || '';
    };
    JQuery.prototype.hasClass = function () { return false; };
    function $(selector) { return selector instanceof JQuery ? selector : new JQuery(selector); }
    const chrome = {runtime: {sendMessage(message, callback) {
        if (message.type === 'getActiveTab') callback({title: 'Example'});
        else { saved = message; responseCallback = callback; }
    }}};
    vm.runInNewContext(source, {
        chrome, document, $, jQuery: JQuery, window: {location: {href: 'https://example.com/page'}},
        key: (keys, handler) => { shortcut = handler; },
        setTimeout: fn => { timers.set(++nextTimer, fn); return nextTimer; },
        clearTimeout: id => timers.delete(id),
        URL
    });
    shortcut();
    assert.equal(values['.logh input[name="title"]'], 'Example');
    assert.equal(values['.logh input[name="url"]'], 'https://example.com/page');
    handlers['.logh #logh_btn_save']();
    assert.equal(saved.type, 'saveLike');
    assert.equal(saved.params.url, 'https://example.com/page');
    responseCallback({ok: true, url: 'https://github.com/example/links/commit/abc'});
    assert.equal(timers.size, 1);
    popupExists = false;
    shortcut();
    assert.equal(popupExists, true);
    assert.equal(timers.size, 0);
});
