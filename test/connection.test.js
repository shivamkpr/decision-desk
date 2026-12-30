'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { begin, complete } = require('../connector/auth.js');
const connector = require('../connector/server.js');
const { graph } = require('../connector/graph.js');
const Connection = require('../docs/connection.js');
const Workspace = require('../docs/workspace.js');
const Intake = require('../docs/intake.js');
const FollowUp = require('../docs/followup.js');

const clientId = '10000000-0000-0000-0000-000000000001';
const account = { homeAccountId: 'example', tenantId: 'school', username: 'pm@example.invalid' };
const desk = () => ({ name: 'My desk', ideas: [], notes: [], decisions: [] });
const profile = { identity: 'example', access: async feature => feature };
const date = '2026-01-01T18:45:00Z';

function fakeClient() {
  let initial;
  return {
    crypto: { generatePkceCodes: async () => ({ verifier: 'test-only', challenge: 'example' }) },
    client: {
      async getAuthCodeUrl(input) {
        initial = input;
        assert.equal(input.codeChallengeMethod, 'S256');
        return 'https://login.microsoftonline.com/organizations/oauth2/v2.0/authorize?state=' + input.state;
      },
      async acquireTokenByCode(input, payload) {
        assert.ok(input.codeVerifier && input.code === 'approved');
        assert.equal(payload.state, initial.state);
        assert.equal(input.nonce, initial.nonce);
        assert.equal(input.redirectUri, initial.redirectUri);
        return { account };
      },
      async acquireTokenSilent({ scopes }) {
        assert.equal(scopes.length, 1);
        assert.ok(initial.scopes.includes(scopes[0]));
        return { account, accessToken: 'fixture-only' };
      }
    }
  };
}

test('sign-in binds a short-lived response to the selected features and account', async () => {
  const start = () => begin({ clientId, features: { inbox: true, drive: true } },
    'http://localhost:43127', {}, fakeClient);
  const { pending } = await start();
  assert.deepEqual(pending.request.scopes, ['Mail.ReadBasic', 'Files.ReadWrite.AppFolder']);
  const params = new URLSearchParams({ code: 'approved', state: 'other' });
  await assert.rejects(complete(pending, params), /cancelled/);
  params.set('state', pending.request.state);
  await assert.rejects(complete({ ...pending, expires: 1 }, params), /expired/);
  const session = await complete(pending, params);
  assert.equal(await session.access('inbox'), 'fixture-only');
  await assert.rejects(session.access('calendar'), /Disconnect/);
  assert.doesNotMatch(JSON.stringify(session.info), /fixture-only|test-only|homeAccountId/);
  await assert.rejects(begin({ clientId, features: {} }, '', {}, fakeClient), /Choose/);
});

test('local sign-in, cancellation and disconnect leave the static desk independent and other browser sessions isolated', async t => {
  const started = Promise.withResolvers(), release = Promise.withResolvers();
  let uploads = 0, pause = false;
  const service = connector({ create: fakeClient, request: async (url, options) => {
    if (url.includes('/approot')) return Response.json({ id: 'folder' });
    if (url.includes('/children')) {
      if (pause) { started.resolve(options.signal); await release.promise; }
      return Response.json({ value: [] });
    }
    if (options.method === 'PUT') { uploads++; return Response.json({}); }
    assert.ok(url.includes('/mailFolders/inbox'));
    assert.equal(options.headers.Authorization, 'Bearer fixture-only');
    return Response.json({ value: [{ id: 'id', subject: 'Intake' }] });
  } }).listen(0, '127.0.0.1');
  await once(service, 'listening');
  t.after(() => service.close());
  const base = 'http://localhost:' + service.address().port;
  const page = await (await fetch(base)).text();
  assert.match(page, /data-connector="local"/);
  assert.match(page, /connect-src 'self'/);
  const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'docs', 'index.html'), 'utf8');
  assert.match(html, /connect-src 'none'/);
  assert.doesNotMatch(html, /data-connector/);
  const post = (method, body = {}, cookie = '', origin = base) => fetch(base + '/m365/' + method, {
    method: 'POST', headers: { origin, cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  assert.equal((await post('status', {}, '', 'https://example.invalid')).status, 403);
  const res = await post('status');
  const cookie = res.headers.get('set-cookie').split(';')[0];
  const start = async () => new URL((await (await post('signin', { clientId, features: { inbox: true, drive: true } }, cookie)).json()).url);
  const redirect = async params => {
    const callback = await fetch(base + '/m365/callback?' + params, { headers: { cookie }, redirect: 'manual' });
    return callback.headers.get('location');
  };
  const denied = await start();
  assert.equal(await redirect(denied.searchParams + '&error=access_denied'), '/?m365=failed#today-own');
  const next = await start();
  assert.equal(await redirect(next.searchParams + '&code=approved'), '/?m365=ready#today-own');
  const status = await (await post('status', {}, cookie)).json();
  assert.equal(status.account.label, account.username);
  assert.equal((await (await post('status')).json()).account, undefined);
  const input = { connection: status.account.connection, source: 'inbox' };
  const result = await (await post('preview', input, cookie)).json();
  assert.equal(result[0].title, 'Intake');
  assert.equal((await post('preview', { ...input, connection: 'previous account' }, cookie)).ok, false);
  const { stamp } = await (await post('compare', input, cookie)).json();
  pause = true;
  const uploading = post('publish', { ...input, stamp, backup: JSON.parse(Workspace.backup(desk())) }, cookie);
  const signal = await started.promise;
  assert.equal((await post('disconnect', input, cookie)).ok, true);
  release.resolve();
  assert.equal(signal.aborted, true);
  assert.equal((await uploading).ok, false);
  assert.equal(uploads, 0);
  assert.equal((await post('preview', input, cookie)).ok, false);
});

test('mail, calendar and selected chats yield unchecked, deduplicated tasks, never message excerpts or attendees', async () => {
  const api = graph(profile, async (url, options) => {
    const { pathname, searchParams } = new URL(url);
    if (pathname.endsWith('/inbox/messages')) {
      assert.equal(searchParams.get('$select'), 'id,subject,from,receivedDateTime');
      assert.match(options.headers.Prefer, /ImmutableId/);
      return Response.json({ value: ['a', 'b'].map(id => ({ id, subject: 'Follow up', receivedDateTime: date,
        body: { content: 'private' }, from: { emailAddress: { name: 'Private name' } } })) });
    }
    if (pathname.endsWith('/calendarView')) {
      assert.ok(searchParams.get('startDateTime').endsWith('Z'));
      return Response.json({ value: [{ id: '1', subject: 'Sync', start: { dateTime: date.slice(0, -1) + '.0000000' },
        attendees: ['Private name'] }, { id: '2', isCancelled: true, start: { dateTime: date } }] });
    }
    if (pathname.endsWith('/chats')) return Response.json({ value: [{ id: 'chat:one', members: [{ displayName: 'PM' }] }] });
    assert.match(pathname, /chats\/chat%3Aone\/messages$/);
    return Response.json({ value: [{ id: '1', messageType: 'message', createdDateTime: date,
      body: { contentType: 'html', content: '<p>Private message</p>' } },
    { id: '2', messageType: 'message', deletedDateTime: date }, { id: '3', messageType: 'systemEventMessage' }] });
  });
  const p = desk();
  const [{ key }] = await api.preview('chats');
  const records = [];
  for (const name of ['inbox', 'calendar', 'teams']) {
    records.push(...Connection.candidates(name, await api.preview(name, name === 'teams' ? key : undefined), 'Me'));
  }
  assert.equal(records.length, 4);
  assert.equal(records[2].due, FollowUp.currentDate(new Date(date)));
  assert.match(records[3].hint, /Private message/);
  const preview = Intake.preview(p, records);
  assert.equal(preview.some(r => r.include || r.duplicate), false);
  for (const row of preview) { row.due ||= '2027-01-06'; row.include = true; }
  assert.equal(Intake.merge(p, preview), 4);
  assert.doesNotMatch(Workspace.backup(p), /private|attendees|chat:one/i);
  p.tasks[0].title = 'Renamed';
  assert.ok(Intake.preview(p, records).every(row => row.duplicate));
});

test('one missing deadline stops the whole batch, and a deleted import is not offered again', () => {
  const p = desk();
  const [first, second] = ['a', 'b'].map(id => ({ title: 'Follow up ' + id, owner: 'Me', priority: 2,
    due: '2027-01-06', sourceKey: 'm365:inbox:' + id }));
  const choose = records => Intake.preview(p, records).map(row => ({ ...row, include: true }));
  assert.throws(() => Intake.merge(p, choose([first, { ...second, due: '' }])), /deadline for “Follow up b”/);
  assert.deepEqual(p, desk());
  assert.equal(Intake.merge(p, choose([first, first])), 1);
  Workspace.remove(p, 'task', p.tasks[0].id);
  assert.deepEqual(Intake.preview(p, [first, second]).map(row => row.duplicate), ['In Deleted items', '']);
  assert.equal(Intake.merge(p, choose([first, second])), 1);
  assert.deepEqual(p.tasks.map(task => task.title), ['Follow up b']);
});

test('OneDrive snapshots keep both concurrent publishes, reject stale actions and validate every downloaded copy', async () => {
  const files = [];
  const headers = [];
  const drive = graph(profile, async (url, options) => {
    const { pathname, hostname, searchParams } = new URL(url);
    if (hostname === 'example.sharepoint.com') {
      headers.push(options.headers?.Authorization);
      return Response.json(files[Number(pathname.slice(1))].data);
    }
    assert.equal(options.headers.Authorization, 'Bearer drive');
    if (pathname.endsWith('/approot')) return Response.json({ id: 'folder' });
    if (pathname.endsWith('/children')) {
      const second = searchParams.has('page');
      return Response.json({ value: files.slice(second ? 1 : 0, second ? undefined : 1).map(f => f.info),
        ...(!second && files.length > 1 && { '@odata.nextLink': 'https://graph.microsoft.com' + pathname + '?page=2' }) });
    }
    if (options.method === 'PUT') {
      assert.equal(searchParams.get('@microsoft.graph.conflictBehavior'), 'fail');
      const name = pathname.split(':/')[1];
      const info = { name, id: String(files.length), eTag: 'v1', lastModifiedDateTime: date };
      files.push({ info, data: JSON.parse(options.body) });
      return Response.json(info);
    }
    return Response.redirect('https://example.sharepoint.com/' + pathname.split('/').at(-2));
  });
  const { stamp } = await drive.sync('compare', {});
  const local = desk();
  const other = desk();
  Workspace.putTask(other, null, { title: 'Pilot', owner: 'Pat', due: '2026-01-06', status: 'Open' });
  const publish = p => drive.sync('publish', { stamp, backup: JSON.parse(Workspace.backup(p)) });
  await assert.rejects(publish({ ...desk(), name: 'Kiln Club' }), /workspace/);
  const versions = await Promise.all([publish(local), publish(other)]);
  assert.equal(versions[0].number, versions[1].number);
  assert.notEqual(files[0].info.name, files[1].info.name);
  assert.deepEqual(files[0].data.workspace, local);
  await assert.rejects(publish(local), /changed/);
  await assert.rejects(drive.sync('check', { stamp }), /changed/);
  const listing = await drive.sync('compare', {});
  assert.equal(listing.history.length, 2);
  assert.match(Connection.comparison('a', 'b', null, listing), /Concurrent/);
  const query = { stamp: listing.stamp, version: versions[1].version };
  const copy = await drive.sync('open', query);
  assert.deepEqual(copy.backup.workspace, other);
  assert.deepEqual(headers, [undefined, undefined]);
  files[1].data.workspace.tasks[0].due = '';
  const unreadable = await drive.sync('open', query);
  assert.match(unreadable.unavailable, /valid My desk/);
  assert.equal(unreadable.backup, undefined);
  assert.equal(unreadable.history.length, 2);
  const older = await drive.sync('open', { ...query, version: versions[0].version });
  assert.deepEqual(older.backup.workspace, local);
  files[1].info.eTag = 'v2';
  await assert.rejects(drive.sync('check', query), /changed/);
  assert.equal(files.length, 2);
});

test('change detection distinguishes local edits, remote edits and conflicts, not an ID watermark', async () => {
  const local = desk();
  const hash = await Connection.digest(local);
  assert.equal(hash, await Connection.digest({ ...local, lastId: 42 }));
  const same = { views: [], tasks: [], ...desk() };
  Workspace.replace(same, { ...local, tasks: [], views: [] });
  assert.equal(await Connection.digest(same), await Connection.digest({ ...local, tasks: [], views: [] }));
  const previous = { digest: hash, version: 'a' };
  const snapshot = { history: [{ version: 'b', number: 2 }], version: 'b' };
  assert.match(Connection.comparison(hash, hash, previous, snapshot), /match/);
  assert.match(Connection.comparison(hash, 'new', previous, snapshot), /OneDrive has changed/);
  assert.match(Connection.comparison('edit', 'new', previous, snapshot), /Conflict/);
  assert.match(Connection.comparison('edit', hash, { ...previous, version: 'b' }, snapshot), /Local changes/);
});
