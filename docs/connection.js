'use strict';

const Connection = (() => {
  const follow = typeof module !== 'undefined' ? require('./followup.js') : FollowUp;
  const workspace = typeof module !== 'undefined' ? require('./workspace.js') : Workspace;

  function candidates(source, messages, owner) {
    return messages.map(({ title, sourceKey, at, preview }) => {
      const date = new Date(at);
      const valid = Number.isFinite(date.getTime());
      const meeting = source === 'calendar';
      const hint = [valid && date.toLocaleString(), preview].filter(Boolean).join(' · ');
      return { title: meeting ? 'Prepare: ' + title : title, owner, priority: 2,
        due: meeting && valid ? follow.currentDate(date) : '', hint, sourceKey };
    });
  }

  // Keys can arrive in a different order, and restore keeps the higher local ID watermark.
  const ordered = data => JSON.stringify(data, (_, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]])) : value);
  function digest(project) {
    return workspace.fingerprint(ordered({ ...project, lastId: undefined }));
  }

  function comparison(local, remote, prior, { version, history, unavailable }) {
    if (unavailable) return unavailable;
    const current = history[0];
    if (!current) return 'No snapshots in this OneDrive app folder.';
    if (version !== current.version) return 'Viewing a different snapshot. It will not change the latest version in OneDrive.';
    if (history[1]?.number === current.number) return 'Concurrent versions. Review each snapshot before choosing one.';
    if (local === remote) return 'These copies match.';
    if (!prior) return 'Different copies. No shared comparison point on this device.';
    if (prior.version === version) return 'Local changes since the last sync.';
    if (prior.digest === local) return 'OneDrive has changed since the last sync.';
    return 'Conflict: this device and OneDrive both changed. Choose a copy to keep working from.';
  }

  return { candidates, digest, ordered, comparison };
})();

const connectorAvailable = () => document.documentElement.dataset.connector === 'local';

async function connectorRequest(action, data = {}) {
  let response, value;
  try {
    response = await fetch('./m365/' + action, { method: 'POST', mode: 'same-origin', redirect: 'error',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data), signal: AbortSignal.timeout(60_000) });
    value = await response.json();
  } catch {
    throw new Error('Connector unavailable. Start it again and reopen Microsoft 365. Check OneDrive before retrying a publish.');
  }
  if (!response.ok) throw new Error(value.error || 'The connector could not finish. Try again.');
  return value;
}

// A delayed response must not replace another dialog, an edited desk or a different account.
async function connectionStep(label, operation, renderResult) {
  const parent = modal.firstElementChild;
  if (!modal.open || app.active !== 'own' || parent.hasAttribute('aria-busy')) return;
  const controls = modal.querySelectorAll('button:enabled:not(.close), input:enabled, select:enabled');
  controls.forEach(control => { control.disabled = true; });
  modal.querySelector('[role=alert]')?.remove();
  const progress = document.createElement('p');
  progress.setAttribute('role', 'status');
  progress.className = 'note';
  progress.textContent = label;
  modal.append(progress);
  parent.setAttribute('aria-busy', 'true');
  const current = () => modal.open && parent.isConnected && app.active === 'own';
  try {
    const data = await operation();
    if (current()) await renderResult(data);
  } catch (error) {
    if (current()) reportError(error.message);
  } finally {
    progress.remove();
    controls.forEach(control => { control.disabled = false; });
    parent.removeAttribute('aria-busy');
  }
}

function resumeConnection() {
  if (!connectorAvailable() || app.active !== 'own') return;
  const status = new URLSearchParams(location.search).get('m365');
  if (!status) return;
  history.replaceState(null, '', location.pathname + location.hash);
  connectionDialog(status === 'failed');
}

function connectionDialog(failed = false) {
  if (app.active !== 'own') return;
  if (!connectorAvailable()) {
    show('Connect Microsoft 365', `<p>Microsoft sign-in runs only in the optional local connector. This page doesn’t connect to your account.</p>
      <h3>From the Decision Desk repository</h3>
      <p class="setup-code"><code>cd connector<br>npm ci<br>npm start</code></p>
      <p>Use Node.js 22 or newer. Open <b>http://localhost:43127/</b>, then My desk → Connect Microsoft 365. You’ll need an approved public client ID with the redirect <code>http://localhost:43127/m365/callback</code>.</p>
      <p class="note">Different addresses have separate browser storage. Download a backup here, then restore it in the local app. Inspect both desks before replacing either one.</p>
      <div class="actions"><button class="secondary" data-action="workspace">Manage My desk</button>
        <a class="link" href="https://github.com/shivamkpr/decision-desk#connect-microsoft-365" rel="noreferrer" target="_blank">Setup guide ↗</a></div>`);
    return;
  }
  show('Microsoft 365', '<button class="secondary" id="retry-connection">Retry</button>');
  $('#retry-connection').onclick = () => connectionDialog();
  connectionStep('Checking local sign-in…', () => connectorRequest('status'), ({ clientId, tenant, account }) => {
    if (account) return connectedDialog(account);
    if (memoryOnly) return show('Microsoft 365', '<p>Back up this temporary desk. Enable browser storage and reload before signing in.</p>');
    const form = deskEditor('Connect Microsoft 365', `
      ${failed ? '<p role="alert">Sign-in was cancelled or failed. Check the registration, redirect address and consent, then retry.</p>' : ''}
      <p>Choose the access you need. Microsoft sign-in opens in this tab. It won’t import or publish anything.</p>
      <label>Application (client) ID<input name="clientId" required maxlength="36" autocomplete="off" ${clientId ? 'readonly' : ''} value="${esc(clientId || '')}"></label>
      <label>Directory (tenant) ID · optional<input name="tenant" maxlength="36" autocomplete="off" ${tenant ? 'readonly' : ''} value="${esc(tenant || '')}" placeholder="Work or school accounts"></label>
      <details><summary>Registration and data access</summary>
        <p class="note">Use a public client registered for Mobile and desktop with redirect <code>${esc(location.origin)}/m365/callback</code>. Never enter a client secret. Credentials stay in connector memory, for up to one hour. Microsoft may remember your sign-in.</p></details>
      <fieldset class="permissions"><legend>Enable for this session</legend>
        <label class="check"><input type="checkbox" name="inbox">Outlook inbox · Read basic mail details</label>
        <label class="check"><input type="checkbox" name="calendar">Calendar · Read basic events</label>
        <label class="check"><input type="checkbox" name="teams">Teams · Read your chats and messages</label>
        <label class="check"><input type="checkbox" name="drive">OneDrive · Read and write the app folder</label>
      </fieldset>
      <button class="primary">Sign in with Microsoft</button>`, data => {
      const features = Object.fromEntries(['inbox', 'calendar', 'teams', 'drive'].map(key => [key, data.has(key)]));
      if (!Object.values(features).some(Boolean)) return reportError('Choose at least one feature.');
      connectionStep('Opening Microsoft sign-in…', () => connectorRequest('signin', {
        clientId: data.get('clientId'), tenant: data.get('tenant'), features
      }), ({ url }) => {
        if (new URL(url).origin !== 'https://login.microsoftonline.com') throw new Error('Unexpected sign-in address.');
        location.assign(url);
      });
    });
    form.querySelector('input:not([readonly])')?.focus({ preventScroll: true });
  });
}

function connectedDialog(account) {
  const { connection, label, features } = account;
  const sources = { inbox: 'Outlook inbox', calendar: 'Upcoming meetings', teams: 'Teams chats', drive: 'Compare OneDrive' };
  show('Microsoft 365', `<div class="connected">
    <p class="caption">Connected as</p><b>${esc(label)}</b>
    ${memoryOnly ? '<p>Temporary desk. Enable browser storage and reload before importing or syncing.</p>' :
      (features.some(key => key !== 'drive') ? '<p>Preview up to 20 emails, calendar events in the next 14 days or recent messages in one chat. Only checked tasks will be added.</p>' : '')}
    <div class="actions">${memoryOnly ? '' : features.map(key => `<button class="secondary" data-source="${key}">${sources[key]}</button>`).join('')}</div>
    ${features.includes('drive') ? '<p class="note">OneDrive sync is manual. Compare first, then choose whether to download or publish a full My desk backup.</p>' : ''}
    <div class="manage"><button id="disconnect" class="link">Disconnect</button>
      <p class="note">Disconnect to change access. This ends the local session, not your Microsoft browser sign-in. Imported work and OneDrive snapshots remain.</p></div></div>`);
  const load = (source, chat) => {
    if (source === 'drive') return compareDrive(account);
    connectionStep('Reading ' + (sources[source] || 'messages') + '…',
      () => connectorRequest('preview', { connection, source: source === 'teams' && !chat ? 'chats' : source, chat }),
      records => {
        if (source === 'teams' && !chat) {
          show('Choose a Teams chat', `<div class="batch-sheet">
            <p class="note">Up to 15 recently active chats. Select one to read recent messages.</p>
            <div class="sheet-list chat-list">${records.map(r => `<button class="link" data-chat="${esc(r.key)}">${esc(r.title)}</button>`).join('') ||
              '<p>No recent chats.</p>'}</div>
            <button class="secondary" data-action="connect">Back</button></div>`);
          for (const button of modal.querySelectorAll('[data-chat]')) button.onclick = () => load('teams', button.dataset.chat);
          return;
        }
        const rows = Connection.candidates(source, records, settings().owner);
        reviewIntake(sources[source], rows, records.length ? [] : ['No matching items in this preview.'], () => connectionDialog());
      });
  };
  for (const button of modal.querySelectorAll('[data-source]')) button.onclick = () => load(button.dataset.source);
  $('#disconnect').onclick = () => connectionStep('Disconnecting…',
    () => connectorRequest('disconnect', { connection }), () => {
      modal.close();
      flash('Disconnected. Local work and OneDrive files unchanged.');
    });
}

function compareDrive(account, choiceOfVersion) {
  const { connection, driveKey } = account;
  const project = board();
  connectionStep('Comparing with your OneDrive app folder…', async () => {
    const local = store.read();
    requireCurrent(project, local.own);
    const snapshot = choiceOfVersion ?
      await connectorRequest('open', { connection, stamp: choiceOfVersion.stamp, version: choiceOfVersion.version }) :
      await connectorRequest('compare', { connection });
    const copy = snapshot.backup && Workspace.restore(JSON.stringify(snapshot.backup), 'My desk');
    const [digest, remote] = await Promise.all([Connection.digest(project), copy && Connection.digest(copy)]);
    const prior = local.drive?.key === driveKey ? local.drive : null;
    return { snapshot, copy, digest, remote, prior, switched: Boolean(local.drive && !prior) };
  }, result => driveDialog(account, result));
}

function driveDialog(account, { snapshot, copy, digest, remote, prior, switched }) {
  const { connection, label, driveKey } = account;
  const { history, version, stamp } = snapshot;
  const local = board();
  const same = digest === remote;
  const conflict = history.length > 1 && history[0].number === history[1].number;
  const older = version !== history[0]?.version;
  const hasWork = ['ideas', 'notes', 'tasks', 'decisions', 'goals', 'initiatives', 'meetings', 'drafts', 'deleted', 'formats', 'views']
    .some(key => local[key]?.length) || local.preferences || local.report;
  const option = (file, i) => choice(file.version, 'v' + file.number + ' · ' + new Date(file.at).toLocaleString() +
    ' · ' + file.version.slice(0, 6) + (!i && !conflict ? ' · Latest' : ''), version);
  const differences = [];
  if (copy && !same) {
    for (const [key, title] of [['initiatives','Initiative'], ['goals','Goal'], ['tasks','Task'], ['decisions','Decision'],
      ['ideas','Idea'], ['notes','Note'], ['meetings','Meeting'], ['drafts','Draft'], ['formats','Format'], ['views','View']]) {
      const index = desk => new Map((desk[key] || []).map(r => [key === 'decisions' ? r.uid || r.date : r.id, r]));
      const here = index(local), there = index(copy);
      const name = row => row.title || row.name || row.session?.title || '#' + row.id;
      for (const [id, row] of here) {
        if (!there.has(id)) differences.push('Local only · ' + title + ': ' + name(row));
        else if (Connection.ordered(there.get(id)) !== Connection.ordered(row)) {
          const other = name(there.get(id));
          differences.push('Different · ' + title + ': ' + name(row) + (name(row) === other ? '' : ' → ' + other));
        }
      }
      for (const [id, row] of there) if (!here.has(id)) differences.push('OneDrive only · ' + title + ': ' + name(row));
    }
    for (const [key, title] of [['preferences','Preferences'], ['lastPlan','Daily plan'], ['deleted','Deleted items'], ['report','Leadership checkpoint']]) {
      if (Connection.ordered(local[key]) !== Connection.ordered(copy[key])) differences.push('Different · ' + title);
    }
  }
  show('OneDrive sync', `<div class="batch-sheet drive">
    <p class="caption">${esc(label)} · My desk only</p>
    <b>${esc(Connection.comparison(digest, remote, prior, snapshot))}</b>
    ${switched ? '<p class="danger">Your last sync used another account or app. Verify the destination before publishing.</p>' : ''}
    ${history.length ? `<label>OneDrive snapshot<select id="drive-version">${history.map(option).join('')}</select></label>` : ''}
    <div class="fields">
      <div><h3>This device</h3><p class="caption">${inventory(local)}</p></div>
      ${copy ? `<div><h3>OneDrive</h3><p class="caption">${inventory(copy)}</p></div>` : ''}
    </div>
    ${differences.length ? `<details><summary>Review ${count(differences.length, 'difference')}</summary>
      <ul class="sheet-list">${differences.map(d => '<li>' + esc(d) + '</li>').join('')}</ul></details>` : ''}
    <p class="note">Each publish creates a full backup, including private notes, deleted items, quotes, schedules and preferences. No browser alerts, credentials or Kiln Club data. Older versions stay in OneDrive. Copies are not merged.</p>
    <div class="actions">
      ${copy ? '<button class="link" id="drive-download">Download snapshot</button>' : ''}
      <button class="link" id="drive-refresh">Compare again</button>
      <button class="link" data-action="connect">Back to Microsoft 365</button>
    </div>
    <div class="actions">
      ${copy && !same ? '<button class="secondary" id="drive-use">Use this snapshot…</button>' : ''}
      ${!snapshot.unavailable && !older && (!same || conflict) ? '<button class="primary" id="drive-publish">Publish this device…</button>' : ''}
    </div></div>`);
  const marker = selected => ({ key: driveKey, version: selected, digest: selected === version ? remote : digest });
  const back = () => compareDrive(account);
  $('#drive-refresh').onclick = back;
  if (history.length) {
    const select = $('#drive-version');
    select.onchange = () => {
      const next = select.value;
      select.value = version;
      compareDrive(account, { stamp, version: next });
    };
  }
  if (copy) $('#drive-download').onclick = () =>
    download('decision-desk-' + version.slice(0, 8) + '.json', Workspace.backup(copy), 'application/json');
  if ($('#drive-use')) $('#drive-use').onclick = () => {
    show('Use OneDrive snapshot?', `<p>Replace My desk on this device with the selected copy from <b>${esc(label)}</b>. This includes Deleted items. Local alert settings stay here. Schedules may catch up when you return.</p>
      ${hasWork ? '<p class="note">Save this device’s current copy first. Keep the downloaded file for recovery after a reload.</p><button class="secondary" id="drive-backup">Download current desk</button>' : ''}
      <div class="actions"><button class="link" id="drive-cancel">Cancel</button>
        <button class="primary" id="drive-replace" ${hasWork ? 'disabled' : ''}>Replace local desk</button></div>`);
    $('#drive-cancel').onclick = back;
    const replace = $('#drive-replace');
    if (hasWork) $('#drive-backup').onclick = () => {
      download('decision-desk-before-sync.json', Workspace.backup(local), 'application/json');
      replace.disabled = false;
    };
    replace.onclick = () => connectionStep('Checking that both copies are current…',
      () => connectorRequest('check', { connection, stamp }),
      () => saveBatch((project, previous, state) => {
        requireCurrent(previous, project);
        Workspace.replace(project, copy);
        state.drive = marker(version);
        return 'Restored the selected OneDrive snapshot. OneDrive unchanged.';
      }, () => {
        selected = queue = undefined;
        filter = 'open';
        delete scenarios.own;
        resetTaskFilters();
        return 'today';
      }));
  };
  if ($('#drive-publish')) $('#drive-publish').onclick = () => {
    show('Publish My desk?', `<p>Create a new backup in the OneDrive app folder for <b>${esc(label)}</b>. Everyone with access to that file can read the entire desk, including private notes and Deleted items.</p>
      <p class="note">${inventory(local)}</p>
      <div class="actions"><button class="secondary" id="drive-cancel">Cancel</button>
        <button class="primary" id="drive-confirm">Publish new snapshot</button></div>`);
    $('#drive-cancel').onclick = back;
    $('#drive-confirm').onclick = () => connectionStep('Publishing a new snapshot…', () => {
      requireCurrent(local, store.read().own);
      return connectorRequest('publish', { connection, stamp, backup: JSON.parse(Workspace.backup(local)) });
    }, async file => {
      const recorded = await save((project, previous, state) => {
        requireCurrent(previous, project);
        state.drive = marker(file.version);
      });
      if (!recorded) return reportError('Snapshot published. This device could not save the comparison point. Reopen sync to compare.');
      modal.close();
      flash('Published OneDrive snapshot v' + file.number + '. Older versions kept.');
    });
  };
}

if (typeof module !== 'undefined') module.exports = Connection;
