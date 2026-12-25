'use strict';

chrome.runtime.onMessage.addListener(function (req, sender, sendResponse) {
    if (sender.id !== chrome.runtime.id || !sender.tab || !req) {
        return;
    }

    if (req.type === 'getActiveTab') {
        sendResponse(sender.tab);
        return;
    }

    if (req.type === 'saveLike') {
        saveLike(req.params).then(function (url) {
            sendResponse({ok: true, url: url});
        }).catch(function (error) {
            sendResponse({ok: false, error: error.message});
        });
        return true;
    }
});

async function saveLike(params) {
    var items = await chrome.storage.sync.get([
        'owner', 'repo', 'path', 'token', 'committer_name', 'committer_email'
    ]);

    if (!params || !params.title || !params.url || !params.message ||
        !items.owner || !items.repo || !items.path || !items.token ||
        !items.committer_name || !items.committer_email) {
        throw new Error('Complete the extension settings and all required fields before saving.');
    }

    var path = items.path.split('/').map(encodeURIComponent).join('/');
    var repoUrl = 'https://api.github.com/repos/' + encodeURIComponent(items.owner) +
        '/' + encodeURIComponent(items.repo) + '/contents/' + path;
    var headers = {Authorization: 'token ' + items.token};
    var file = await githubRequest(repoUrl, {headers: headers});

    if (!file.sha || typeof file.content !== 'string' || file.encoding !== 'base64') {
        throw new Error('GitHub did not return a readable file.');
    }

    var bytes = Uint8Array.from(atob(file.content.replace(/\s/g, '')), function (char) {
        return char.charCodeAt(0);
    });
    var content = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(bytes);
    content = appendDataBefore('- [' + params.title + '](' + params.url + ') \n', content);

    var encoded = new TextEncoder().encode(content);
    var binary = '';
    for (var i = 0; i < encoded.length; i++) {
        binary += String.fromCharCode(encoded[i]);
    }

    var result = await githubRequest(repoUrl, {
        method: 'PUT',
        headers: {
            Authorization: headers.Authorization,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            sha: file.sha,
            content: btoa(binary),
            message: params.message,
            committer: {name: items.committer_name, email: items.committer_email}
        })
    });

    if (!result.commit || !result.commit.html_url) {
        throw new Error('GitHub did not return a commit URL.');
    }
    return result.commit.html_url;
}

async function githubRequest(url, options) {
    var response = await fetch(url, options);
    var data = await response.json();
    if (!response.ok) {
        throw new Error(data.message || 'GitHub request failed (' + response.status + ').');
    }
    return data;
}

function appendDataBefore(dataToAppend, content) {
    if (content.trim().length === 0) {
        content += '# today-i-liked \nContent that I liked. Saved using https://goo.gl/Wj595G \n';
    }
    var date = new Date();
    var months = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'
    ];
    var currentDate = months[date.getMonth()] + ' ' + date.getDate() + ', ' + date.getFullYear();
    var sections = content.split('###');
    if (sections.length === 1 || content.indexOf(currentDate) === -1) {
        sections[0] += '\n### ' + currentDate + ' \n' + dataToAppend;
    } else {
        sections[1] += dataToAppend;
    }
    return sections.join('###');
}
