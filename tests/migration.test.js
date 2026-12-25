'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const settings = {
    owner: 'example',
    repo: 'links',
    path: 'notes/我的 links.md',
    token: 'test-token',
    committer_name: 'Example',
    committer_email: 'example@example.com'
};
const params = {title: '新链接', url: 'https://example.com/', message: 'New link'};
const sender = {id: 'extension-id', tab: {id: 1, title: 'Example', url: params.url}};

function createWorker(fetch, stored = settings) {
    let listener;
    class FixedDate extends Date {
        constructor() {
            super(2024, 0, 2, 12);
        }
    }
    const context = {
        chrome: {
            runtime: {
                id: 'extension-id',
                onMessage: {addListener(fn) { listener = fn; }}
            },
            storage: {sync: {async get() { return stored; }}}
        },
        fetch, TextDecoder, TextEncoder, Uint8Array, atob, btoa, Date: FixedDate
    };
    vm.runInNewContext(fs.readFileSync(path.join(root, 'background.js'), 'utf8'), context);
    return {
        context,
        send(request, from = sender) {
            return new Promise((resolve, reject) => {
                const keepOpen = listener(request, from, resolve);
                if (request.type === 'saveLike' && keepOpen !== true) {
                    reject(new Error('Asynchronous response channel was not kept open'));
                }
            });
        },
        listener
    };
}

function response(data, status = 200) {
    return {ok: status >= 200 && status < 300, status, async json() { return data; }};
}

test('manifest declares ordered MV3 content scripts and existing host access', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
    assert.equal(manifest.manifest_version, 3);
    assert.equal(manifest.background.service_worker, 'background.js');
    assert.deepEqual(manifest.content_scripts[0].matches, ['http://*/*', 'https://*/*']);
    assert.deepEqual(manifest.content_scripts[0].css, ['assets/css/inject.css']);
    assert.deepEqual(manifest.content_scripts[0].js,
        ['assets/lib/jquery.js', 'assets/lib/keymaster.js', 'like-on-github.js']);
    assert.equal(manifest.content_scripts[0].run_at, 'document_start');
    assert.deepEqual(manifest.host_permissions, ['http://*/*', 'https://*/*']);
    for (const file of [manifest.background.service_worker, ...manifest.content_scripts[0].css,
        ...manifest.content_scripts[0].js]) {
        assert.ok(fs.existsSync(path.join(root, file)), file);
    }
});

test('messages use the sender tab and reject unknown senders', async () => {
    const worker = createWorker(() => { throw new Error('unexpected fetch'); });
    assert.equal(await worker.send({type: 'getActiveTab'}), sender.tab);
    let called = false;
    assert.equal(worker.listener({type: 'getActiveTab'}, {id: 'other', tab: sender.tab},
        () => { called = true; }), undefined);
    assert.equal(called, false);
    assert.equal(worker.listener({type: 'saveLike'}, {id: 'extension-id'},
        () => { called = true; }), undefined);
    assert.equal(called, false);
});

test('saves Unicode content through the GitHub API using existing sync settings', async () => {
    const calls = [];
    const worker = createWorker(async (url, options) => {
        calls.push({url, options});
        if (calls.length === 1) {
            return response({sha: 'existing-sha', encoding: 'base64',
                content: Buffer.from('\ufeff# 收藏\n### January 2, 2024 \n- [旧](https://old.example/) \n').toString('base64')});
        }
        return response({commit: {html_url: 'https://github.com/example/links/commit/abc'}});
    });
    const result = await worker.send({type: 'saveLike', params});
    assert.equal(result.ok, true);
    assert.equal(result.url, 'https://github.com/example/links/commit/abc');
    assert.equal(calls.length, 2);
    assert.equal(calls[0].url, 'https://api.github.com/repos/example/links/contents/notes/%E6%88%91%E7%9A%84%20links.md');
    assert.equal(calls[1].options.method, 'PUT');
    assert.equal(calls[1].options.headers.Authorization, 'token test-token');
    const body = JSON.parse(calls[1].options.body);
    assert.equal(body.sha, 'existing-sha');
    assert.equal(body.message, params.message);
    assert.deepEqual(body.committer, {name: settings.committer_name, email: settings.committer_email});
    assert.equal(Buffer.from(body.content, 'base64').toString('utf8'),
        '\ufeff# 收藏\n### January 2, 2024 \n- [旧](https://old.example/) \n- [新链接](https://example.com/) \n');
});

test('defaults a missing or blank file path to README.md for reads and updates', async () => {
    for (const path of [undefined, null, '', '   ']) {
        const calls = [];
        const worker = createWorker(async (url, options) => {
            calls.push({url, options});
            return options.method === 'PUT' ?
                response({commit: {html_url: 'https://github.com/example/links/commit/abc'}}) :
                response({sha: 'abc', encoding: 'base64', content: ''});
        }, {...settings, path});
        const result = await worker.send({type: 'saveLike', params});
        assert.equal(result.ok, true);
        assert.equal(calls.length, 2);
        assert.equal(calls[0].url, 'https://api.github.com/repos/example/links/contents/README.md');
        assert.equal(calls[1].url, calls[0].url);
    }
});

test('rejects invalid non-string paths instead of using the default', async () => {
    const worker = createWorker(async () => { throw new Error('unexpected fetch'); },
        {...settings, path: 123});
    const result = await worker.send({type: 'saveLike', params});
    assert.equal(result.ok, false);
    assert.match(result.error, /Relative File Path/);
});

test('adds a new date heading and preserves older entries and empty-file defaults', () => {
    const {context} = createWorker(() => {});
    assert.equal(context.appendDataBefore('- new\n', '# Links\n### January 1, 2024 \n- old\n'),
        '# Links\n\n### January 2, 2024 \n- new\n### January 1, 2024 \n- old\n');
    assert.equal(context.appendDataBefore('- new\n', ''),
        '# today-i-liked \nContent that I liked. Saved using https://goo.gl/Wj595G \n\n### January 2, 2024 \n- new\n');
});

test('reports GitHub, network, and invalid-file errors', async () => {
    for (const [worker, expected] of [
        [createWorker(async () => response({message: 'Bad credentials'}, 401)), 'Bad credentials'],
        [createWorker(async () => { throw new Error('Network failed'); }), 'Network failed'],
        [createWorker(async () => response({sha: 'abc', encoding: 'none', content: ''})), 'GitHub did not return a readable file.']
    ]) {
        const result = await worker.send({type: 'saveLike', params});
        assert.equal(result.ok, false);
        assert.equal(result.error, expected);
    }
});

test('identifies missing fields without exposing settings or form values', async () => {
    const worker = createWorker(async () => { throw new Error('unexpected fetch'); },
        {...settings, committer_email: ''});
    const result = await worker.send({type: 'saveLike', params: {...params, url: ''}});
    assert.equal(result.ok, false);
    assert.match(result.error, /Committer Email/);
    assert.match(result.error, /Page URL/);
    assert.doesNotMatch(result.error, /test-token|example@example.com|新链接/);
});

test('identifies extension storage read failures', async () => {
    const worker = createWorker(() => { throw new Error('unexpected fetch'); });
    worker.context.chrome.storage.sync.get = async () => { throw new Error('storage unavailable'); };
    const result = await worker.send({type: 'saveLike', params});
    assert.equal(result.ok, false);
    assert.match(result.error, /settings/i);
    assert.match(result.error, /Chrome storage/);
    assert.doesNotMatch(result.error, /storage unavailable/);
});

test('reports a failed GitHub update', async () => {
    let call = 0;
    const worker = createWorker(async () => {
        call++;
        return call === 1 ? response({sha: 'abc', encoding: 'base64', content: ''}) :
            response({message: 'Conflict'}, 409);
    });
    const result = await worker.send({type: 'saveLike', params});
    assert.equal(result.ok, false);
    assert.equal(result.error, 'Conflict');
});
