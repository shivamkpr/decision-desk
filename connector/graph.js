'use strict';

const { randomUUID } = require('node:crypto');
const { fingerprint, ConnectorError } = require('./auth.js');
const Workspace = require('../docs/workspace.js');
const root = 'https://graph.microsoft.com/v1.0';
const maxBytes = 32 * 1024 * 1024;
const drivePattern = /^desk-(\d{10})-([0-9a-f-]{36})\.json$/;
const changed = 'OneDrive changed. Compare again before choosing a version. Both copies are safe.';

async function readJson(stream, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > limit) throw new ConnectorError('This request is too large. Use a smaller desk or a local backup.');
    chunks.push(chunk);
  }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
}

function check(response) {
  if (response.ok) return;
  if ([409, 412].includes(response.status)) throw new ConnectorError(changed);
  if ([401, 403].includes(response.status)) throw new ConnectorError('Microsoft denied access. Check consent for this feature or reconnect.');
  if (response.status === 429) throw new ConnectorError('Microsoft is limiting requests. Wait a moment, then try again.');
  throw new ConnectorError('Microsoft could not complete the request. Try again or check access with your administrator.');
}

const clean = value => String(value || '').replace(/[\s\0]+/g, ' ').trim();
function excerpt(body) {
  const text = body?.content || '';
  if (body?.contentType !== 'html') return clean(text).slice(0, 220);
  return clean(text.replace(/<[^>]*>/g, ' ').replaceAll('&nbsp;', ' ').replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&')).slice(0, 220);
}

function graph(account, request = fetch, session) {
  const chats = new Map();

  function signal() {
    if (!session) return AbortSignal.timeout(30_000);
    const left = session.until - Date.now();
    if (session.stop.signal.aborted || left <= 0) throw new ConnectorError('Session ended. Reopen Microsoft 365.');
    return AbortSignal.any([session.stop.signal, AbortSignal.timeout(Math.min(left, 30_000))]);
  }

  async function call(feature, path, options = {}) {
    session?.stop.signal.throwIfAborted();
    const token = await account.access(feature);
    // Disconnect can race with token renewal or any page of a snapshot listing.
    const response = await request(root + path, {
      method: options.body ? 'PUT' : 'GET', redirect: 'manual', signal: signal(),
      headers: { Authorization: 'Bearer ' + token,
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(feature === 'inbox' || feature === 'calendar' ? { Prefer: 'IdType="ImmutableId", outlook.timezone="UTC"' } : {}) },
      body: options.body
    });
    if (options.download && response.status === 302) {
      // A content redirect is preauthenticated. Never forward the Graph token or expose the URL.
      const url = new URL(response.headers.get('location'));
      if (url.protocol !== 'https:' || url.port || url.username || url.password ||
          !/\.(sharepoint\.com|1drv\.com|onedrive\.com|storage\.live\.com)$/.test(url.hostname)) {
        throw new ConnectorError('Unexpected OneDrive download location.');
      }
      const file = await request(url.href, { redirect: 'error', signal: signal() });
      check(file);
      return readJson(file.body, maxBytes);
    }
    check(response);
    return readJson(response.body, options.download ? maxBytes : 8 * 1024 * 1024);
  }

  async function preview(source, chatKey) {
    const sourceKey = id => 'm365:' + source + ':' + fingerprint(account.identity, source, chatKey, id);
    if (source === 'inbox') {
      const page = await call('inbox', '/me/mailFolders/inbox/messages?$top=20&$orderby=receivedDateTime%20desc&$select=id,subject,from,receivedDateTime');
      return page.value.filter(m => m.id).map(m => ({
        sourceKey: sourceKey(m.id), title: clean(m.subject) || 'Follow up on email',
        preview: clean(m.from?.emailAddress?.name), at: m.receivedDateTime
      }));
    }
    if (source === 'calendar') {
      const now = Date.now();
      const range = new URLSearchParams({ startDateTime: new Date(now).toISOString(),
        endDateTime: new Date(now + 14 * 86400000).toISOString() });
      const page = await call('calendar', '/me/calendar/calendarView?' + range +
        '&$top=20&$select=id,subject,start,isCancelled&$orderby=start/dateTime');
      return page.value.filter(e => e.id && !e.isCancelled && e.start?.dateTime).map(e => ({
        sourceKey: sourceKey(e.id), title: clean(e.subject) || 'Prepare for meeting',
        at: e.start.dateTime.replace(/Z?$/, 'Z')
      }));
    }
    if (source === 'chats') {
      const page = await call('teams', '/me/chats?$top=15&$expand=members&$orderby=lastMessagePreview/createdDateTime%20desc');
      chats.clear();
      return page.value.filter(c => c.id).map((c, i) => {
        const key = fingerprint(c.id);
        chats.set(key, c.id);
        const members = c.members?.map(m => clean(m.displayName)).filter(Boolean).slice(0, 4);
        return { key, title: clean(c.topic) || members?.join(', ') || 'Chat ' + (i + 1) };
      });
    }
    if (source === 'teams' && chats.has(chatKey)) {
      const page = await call('teams', '/me/chats/' + encodeURIComponent(chats.get(chatKey)) +
        '/messages?$top=20&$orderby=createdDateTime%20desc');
      return page.value.filter(m => m.id && m.messageType === 'message' && !m.deletedDateTime).map(m => ({
        sourceKey: sourceKey(m.id), title: 'Follow up on Teams',
        preview: [clean(m.from?.user?.displayName), excerpt(m.body)].filter(Boolean).join(' · '), at: m.createdDateTime
      }));
    }
    throw new ConnectorError('Reopen Teams and choose a chat.');
  }

  async function versions() {
    const folder = await call('drive', '/me/drive/special/approot?$select=id');
    const parent = '/me/drive/items/' + encodeURIComponent(folder.id);
    const entries = [];
    let path = parent + '/children?$select=id,name,eTag,lastModifiedDateTime,size&$top=200';
    for (let page = 0; path; page++) {
      if (page >= 25) throw new ConnectorError('Too many OneDrive items. Archive older snapshots outside the app folder.');
      const data = await call('drive', path);
      for (const item of data.value) {
        const match = drivePattern.exec(item.name);
        if (!match || !item.id || !item.eTag) continue;
        entries.push({ id: item.id, number: Number(match[1]), at: item.lastModifiedDateTime,
          version: fingerprint(item.id, item.eTag, item.name), size: item.size });
      }
      const next = data['@odata.nextLink'];
      if (next && !next.startsWith(root + '/')) throw new ConnectorError('Could not verify the OneDrive listing.');
      path = next?.slice(root.length);
    }
    entries.sort((a, b) => b.number - a.number || b.at.localeCompare(a.at) || b.version.localeCompare(a.version));
    const stamp = fingerprint(entries.map(item => item.version));
    return { parent, entries, stamp };
  }

  async function sync(action, { stamp, version, backup }) {
    const listing = await versions();
    const { entries, parent } = listing;
    if (action !== 'compare' && listing.stamp !== stamp) throw new ConnectorError(changed);
    if (action === 'check') return { stamp };
    if (action === 'publish') {
      const workspace = Workspace.restore(JSON.stringify(backup), 'My desk');
      const body = Workspace.backup(workspace);
      if (Buffer.byteLength(body) > maxBytes) throw new ConnectorError('Use a local backup for desks larger than 32 MB.');
      // Unique files keep simultaneous writers intact, even when both observed the same head.
      const number = (entries[0]?.number || 0) + 1;
      const name = 'desk-' + String(number).padStart(10, '0') + '-' + randomUUID() + '.json';
      const saved = await call('drive', parent + ':/' + name + ':/content?@microsoft.graph.conflictBehavior=fail', { body });
      if (!saved.id || !saved.eTag || saved.name !== name) throw new ConnectorError('Check OneDrive again to confirm this upload.');
      return { version: fingerprint(saved.id, saved.eTag, saved.name), number };
    }
    if (!['compare', 'open'].includes(action)) throw new ConnectorError('Unknown OneDrive action.');
    const file = action === 'open' ? entries.find(item => item.version === version) : entries[0];
    if (!file && action === 'open') throw new ConnectorError(changed);
    const result = { stamp: listing.stamp, history: entries.map(({ number, at, version }) => ({ number, at, version })) };
    if (!file) return result;
    result.version = file.version;
    try {
      if (file.size > maxBytes) throw new ConnectorError('That OneDrive backup exceeds 32 MB.');
      const contents = await call('drive', '/me/drive/items/' + encodeURIComponent(file.id) + '/content', { download: true });
      result.backup = JSON.parse(Workspace.backup(Workspace.restore(JSON.stringify(contents), 'My desk')));
    } catch (error) {
      result.unavailable = (error instanceof ConnectorError ? error.message : 'Could not read a valid My desk backup.') +
        ' Local copy unchanged. Try another snapshot or compare again.';
    }
    return result;
  }

  return { preview, sync };
}

module.exports = { graph, readJson, maxBytes };
