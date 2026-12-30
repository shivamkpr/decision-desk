'use strict';

const demo = sampleStudio();
const $ = selector => document.querySelector(selector);
const main = $('#main');
const modal = $('dialog');
const esc = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const count = (n, noun) => `${n} ${noun}${n === 1 ? '' : 's'}`;
const pct = value => value === null ? '—' : Math.round(value * 100) + '%';
const score = Desk.scoreLabel;

function initial() {
  return {
    active: 'sample', sample: demoWork(),
    own: { name: 'My desk', ideas: [], notes: [], decisions: [] },
    cutoff: 0.3, ownCutoff: 0.3, mode: 'value', started: false
  };
}

let store;
let browserStore;
let app;
let writing = 0;
let savingDialog = false;
let dialogBoard;
let queue;
let switchVersion = 0;
let storageLabel;
const storageStatus = $('#storage');
try {
  browserStore = deskStore(initial, localStorage, navigator.locks, DeskAlerts);
  store = browserStore;
  app = store.read();
  // A first visit needs room for the full initial state. Never probe with the desk itself.
  const probe = store.key + ':probe';
  if (localStorage.getItem(probe) === null) {
    const size = localStorage.getItem(store.key) === null ? JSON.stringify(app).length : 1;
    localStorage.setItem(probe, '0'.repeat(size));
    localStorage.removeItem(probe);
  }
  storageLabel = navigator.locks ? 'Saved in this browser' : 'Browser storage · Edit in one tab at a time';
} catch {
  const seed = app || initial();
  store = deskStore(() => seed);
  app = store.read();
  storageLabel = 'Storage unavailable · In memory only · Changes lost on reload';
  storageStatus.classList.add('warning');
  main.before(storageStatus);
}
const memoryOnly = store !== browserStore;
storageStatus.textContent = storageLabel;
// Notification clicks open their own desk, without switching any existing tab.
if (['#today-own', '#today-sample'].includes(location.hash)) {
  app.active = location.hash.slice(7);
  history.replaceState(null, '', '#today');
}

let selected;
let filter = 'open';
let view;
let labFilter = 'all';
let labMode;
let tour = 0;
let shownDay;
let lastBatch;
const board = () => app[app.active];
const decisionAnchor = uid => 'decision-' + app.active + '-' + uid;
const initiativeAnchor = id => 'initiative-' + app.active + '-' + id;
const meetingAnchor = id => 'meeting-' + app.active + '-' + id;
const settings = () => FollowUp.preferences(board());
const inbox = () => board().notes.filter(Insights.pending);
const cutoffKey = () => app.active === 'own' ? 'ownCutoff' : 'cutoff';
const threshold = () => app[cutoffKey()];
const ideaName = (id, project = board()) => project.ideas.find(idea => idea.id === id)?.title || 'No fit';

function sync() {
  if (writing || modal.open) return;
  try {
    const latest = store.read();
    // A remote update must not change which desk or ranking this tab is looking at.
    const updated = { ...latest, active: app.active, mode: app.mode };
    const previous = board();
    const cutoffChanged = updated[cutoffKey()] !== threshold();
    const exampleChanged = updated.cutoff !== app.cutoff;
    const changed = JSON.stringify(previous) !== JSON.stringify(updated[app.active]);
    app = updated;
    if (changed || (cutoffChanged && view === 'inbox')) {
      render();
    } else if (view === 'evaluation' && labMode === 'reviews' && cutoffChanged) {
      render();
    } else if (view === 'evaluation' && labMode === 'sample' && exampleChanged) {
      $('#cutoff').value = Math.round(app.cutoff * 100);
      evaluateLab();
    }
  } catch {
    storageStatus.textContent = 'Could not refresh saved data. Keep this tab open and make a backup.';
  }
}

window.addEventListener('storage', event => {
  if (event.key === store.key || event.key === null) sync();
});
window.addEventListener('pageshow', sync);
modal.addEventListener('close', () => {
  if (!modal.open) dialogBoard = undefined;
  sync();
});
modal.addEventListener('cancel', event => {
  if (savingDialog) event.preventDefault();
});

function reportError(message) {
  if (!modal.open) {
    flash(message);
    return;
  }
  let error = modal.querySelector('[role=alert]');
  if (!error) {
    error = document.createElement('p');
    error.setAttribute('role', 'alert');
    modal.append(error);
  }
  error.textContent = message;
  error.scrollIntoView({ block: 'nearest' });
}

async function save(change, preference) {
  const dialog = modal.open && modal.firstElementChild;
  if (dialog && savingDialog) return false;
  const switching = preference === 'active' && ++switchVersion;
  const origin = location.hash;
  const cancelled = () => switching && (switching !== switchVersion || origin !== location.hash);
  if (dialog) savingDialog = modal.inert = true;
  writing++;
  const { active } = app;
  const previous = dialog ? dialogBoard : board();
  try {
    // Opt-out is the only persistent edit allowed from a temporary tab. Never copy its workspace.
    if (memoryOnly && preference === 'disable-alert') {
      await browserStore.write(state => change(state[active], previous, state));
    }
    const latest = await store.write(state => {
      if (cancelled()) throw new DeskError('Workspace switch cancelled.');
      change(state[active], previous, state);
      state.started = true;
    }, preference === 'background');
    // Back/Forward can dismiss a dialog while its save waits for another tab.
    if (cancelled() || (dialog && (!modal.open || !dialog.isConnected))) return false;
    // Background saves are applied by sync, after any newer draft has closed.
    if (preference === 'active') app = { ...latest, mode: app.mode };
    else if (preference === 'mode') app.mode = latest.mode;
    // Preference dialogs leave the rendered desk intact so sync can detect edits on close.
    else if (dialog && !preference) app[active] = latest[active];
    storageStatus.textContent = store.alertError ? 'Saved · Background checks could not refresh. Check Reminders.' : storageLabel;
    return true;
  } catch (error) {
    if (cancelled()) return false;
    const message = error instanceof DeskError ? error.message :
      'Save failed. Check browser storage and try again. Your previous data is unchanged.';
    if (!(error instanceof DeskError)) storageStatus.textContent = 'Last save failed · Back up your desk before reloading';
    if (!modal.open || (dialog && dialog.isConnected)) reportError(message);
    else flash(message);
    return false;
  } finally {
    if (dialog) savingDialog = modal.inert = false;
    writing--;
    sync();
  }
}

function preference(key, value) {
  return save((project, previous, state) => { state[key] = value; }, key);
}

async function saveBatch(change, destination, filters) {
  const desk = app.active;
  const inDialog = modal.open;
  const origin = location.hash;
  let batch;
  if (!await save((project, previous, state) => {
    const before = structuredClone(project);
    const drive = state.drive;
    const message = change(project, previous, state);
    batch = { desk, before, after: project, message };
    if (state.drive !== drive) batch.sync = { before: drive, after: state.drive };
  })) return;
  if (desk !== app.active) return;
  lastBatch = batch;
  // A background action may finish after the user has moved on or started an editor.
  if (!inDialog && (modal.open || location.hash !== origin)) {
    if (!modal.open) render();
    return;
  }
  if (destination === 'today') applyTaskFilters(filters);
  modal.close();
  go(typeof destination === 'function' ? destination() : destination);
  focusPage();
}

function batchReceipt() {
  if (!lastBatch) return '';
  if (lastBatch.desk !== app.active) lastBatch = undefined;
  else if (JSON.stringify(lastBatch.after) !== JSON.stringify(board())) {
    const before = Routine.advance(lastBatch.before, lastBatch.after, board(), shownDay);
    lastBatch = before ? { ...lastBatch, before, after: board() } : undefined;
  }
  if (!lastBatch) return '';
  return `<div class="batch-receipt row tools"><p role="status">${esc(lastBatch.message)}</p>
    <div class="actions"><button class="link" data-action="undo-batch">Undo change</button>
      <button class="link" data-action="dismiss-batch">Dismiss</button></div></div>`;
}

async function undoBatch() {
  const batch = lastBatch;
  if (!batch || batch.desk !== app.active || writing) return;
  if (await save((project, previous, state) => {
    requireCurrent(batch.after, project);
    if (batch.sync) {
      requireCurrent(batch.sync.after, state.drive);
      state.drive = batch.sync.before;
    }
    Workspace.replace(project, batch.before);
  })) {
    lastBatch = undefined;
    if (view === 'portfolio' && location.hash.startsWith('#initiative-') && !currentRecord('initiative')) go('portfolio');
    if (view === 'meetings' && location.hash.startsWith('#meeting-') && !currentRecord('meeting')) go('meetings');
    if (view === 'decisions' && location.hash.startsWith('#decision-') &&
        !board().decisions.some(d => d.uid && location.hash === '#' + decisionAnchor(d.uid))) go('decisions');
    flash('Change undone.');
    main.focus();
  }
}

function flash(message) {
  $('#toast-message').textContent = message;
  $('#toast').hidden = false;
}

function dismissToast() {
  $('#toast').hidden = true;
  $('#toast-message').textContent = '';
}

function show(title, content) {
  switchVersion++;
  if (!modal.open) dialogBoard = board();
  modal.innerHTML = `<div class="row">
    <h2 id="dialog-title">${title}</h2><button type="button" class="close" data-action="close" aria-label="Close">×</button>
    </div>${content}`;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
  (modal.querySelector('input:not([type=hidden]), textarea, select') || modal.querySelector('.close')).focus();
}

function intro(title, details, actions = '') {
  const context = view === 'evaluation' && labMode === 'sample' ? 'Kiln Club / Fictional tuning set'
    : app.active === 'sample' ? 'Kiln Club / Fictional studio' : 'My desk / Local workspace';
  return `<div class="intro row"><div>
    <div class="eyebrow">${context}</div><h1>${title}</h1><p>${details}</p></div>
    <div class="actions">${actions}</div></div>`;
}

function empty(title, detail, action = '') {
  return `<div class="empty"><h2>${title}</h2><p>${detail}</p>${action}</div>`;
}

const addIdea = '<button class="secondary" data-action="idea">+ New idea</button>';
const importNotes = '<button class="primary" data-action="import">Import notes</button>';
const askDesk = '<button class="secondary" data-action="ask">Ask the desk</button>';

function rankSwitch() {
  return `<div class="toggle" role="group" aria-label="Rank by">
    <button data-action="mode" data-id="value" aria-pressed="${app.mode === 'value'}">Value / day</button>
    <button data-action="mode" data-id="reach" aria-pressed="${app.mode === 'reach'}">Reach</button>
  </div>`;
}

function summary(ranked) {
  const idea = ranked[0];
  if (!idea?.reach) return 'Link feedback to an idea in the <a href="#inbox">inbox</a> to start ranking.';
  if (ranked.filter(row => row.reach).length === 1) return 'Only <strong>' + esc(idea.title) + '</strong> has linked evidence. Review another option before comparing.';
  const other = Desk.rank(board(), app.mode === 'value' ? 'reach' : 'value')[0];
  if (idea.id === other.id) return `<strong>${esc(idea.title)}</strong> comes first by both reach and value per day.`;
  return `<strong>${esc(idea.title)}</strong> leads on ${app.mode === 'value' ? 'value per day' : 'reach'}.
    Switch to ${app.mode === 'value' ? 'reach' : 'value per day'} and <strong>${esc(other.title)}</strong> takes the lead.`;
}

function backlog() {
  const ranked = Desk.rank(board(), app.mode);
  const total = board().notes.filter(note => note.idea).length;
  const head = intro('What should we build next?',
    `${count(ranked.length, 'idea')} ranked from ${count(total, 'linked note')}. <a href="#inbox">${inbox().length} waiting for review →</a>`,
    askDesk + addIdea + '<button class="primary" data-action="capacity">Plan capacity</button>');
  if (!ranked.length) return gettingStarted();
  let index = ranked.findIndex(row => row.id === selected);
  if (index < 0) index = 0;
  selected = ranked[index].id;
  const valueMode = app.mode === 'value';
  return head + `<div class="spread">
    <section class="ranking" tabindex="-1">
      <div class="row tools"><h2>Priorities</h2>${rankSwitch()}</div>
      <p class="insight">${summary(ranked)}</p>
      <ol class="ranks">${ranked.map((idea, i) => `<li>
        <button data-action="select" data-id="${esc(idea.id)}" aria-pressed="${index === i}">
          <span class="index">${String(i + 1).padStart(2, '0')}</span>
          <span class="idea"><b>${esc(idea.title)}</b>
            <small>${count(idea.reach, 'member')} · Impact ${idea.impact}/3 · ${count(idea.days, 'day')}</small>
          </span>
          <span class="score">${score(idea.score)}<meter aria-hidden="true" min="0" max="${ranked[0].score || 1}" value="${idea.score}"></meter></span>
        </button>
      </li>`).join('')}</ol>
      <div class="row footnote">
        <span>${valueMode ? 'Members × impact ÷ effort in days' : 'Distinct member IDs, not total requests'}</span>
        <button class="link" data-action="about">Scoring guide</button>
      </div>
      <button class="link" data-action="note">+ Add feedback</button>
    </section>
    <section id="evidence" tabindex="-1" aria-label="Selected idea">${detail(ranked[index], index)}</section>
  </div>`;
}

function choice(id, name, current) {
  return `<option value="${esc(id)}" ${id === current ? 'selected' : ''}>${esc(name)}</option>`;
}

function reviewCard(note, predict, hasExamples) {
  const previous = note.parked ? 'park' : note.idea;
  const match = previous ? null : predict(note.text, threshold());
  const suggested = match?.suggested;
  const destination = queue.edits.get(note.id) ?? previous ?? suggested;
  const status = note.idea ? `Linked to ${esc(ideaName(note.idea))}` : note.parked ? 'Set aside' :
    suggested ? `Suggested: <b>${esc(ideaName(suggested))}</b>` : 'No suggestion · Review manually';
  const explain = previous ? '' : match.hold ? `<p class="caption">${esc(match.hold)}. Review manually to change it.</p>` : match.note ?
    `<details><summary>Why? ${esc(Desk.similarity(match.score))} similarity</summary>
      <p>Closest: ${esc(ideaName(match.note.idea))}. Shared words: ${esc(match.shared.join(', '))}.
      ${suggested ? '' : 'Below the cutoff.'}</p>${quote(match.note)}</details>` :
    hasExamples ? '<p class="caption">No words in common with a linked note.</p>' :
      '<p class="caption">Confirm the first example to start getting suggestions.</p>';
  return `<article class="review">
    <div>${previous ? '' : `<label class="check pick-note"><input class="pick" type="checkbox" value="${note.id}" ${queue.picks.has(note.id) ? 'checked' : ''}>Select note ${note.id}</label>`}
      ${quote(note)}<div class="row"><div class="status">${status}</div>
      <button class="link" data-action="note" data-id="${note.id}" aria-label="Edit note ${note.id}">Edit note</button></div>
      ${explain}${historyFor(note)}</div>
    <div>
    <form data-form="link" data-id="${note.id}">
      <label>Route note ${note.id}
        <select name="target" required>
          ${choice('', 'Choose an idea…', null)}
          ${board().ideas.map(i => choice(i.id, i.title, destination)).join('')}
          ${choice('park', 'Set aside · no fit', destination)}
          ${previous ? choice('open', 'Return to inbox', destination) : ''}
        </select>
      </label><button class="secondary">${previous ? 'Update' : 'Confirm'}</button>
    </form>${previous ? '' : `<button class="link" data-action="from-note" data-id="${note.id}">Create idea from this note →</button>`}</div>
  </article>`;
}

function review() {
  const linked = board().notes.filter(note => note.idea);
  const groups = [
    ['open', 'Pending', inbox()],
    ['linked', 'Linked', linked],
    ['park', 'Set aside', board().notes.filter(note => note.parked)]
  ];
  const rows = groups.find(group => group[0] === filter)[2];
  prepareQueue(rows, linked.length);
  return intro('Feedback inbox', 'Only confirmed links count toward priority. The classifier learns from those links.',
    addIdea + importNotes + '<button class="secondary" data-action="note">+ Add feedback</button>') +
    (filter === 'open' ? themeStrip() : '') +
    `<section class="paper">
      <div class="row tools">
        <div class="toggle" role="group" aria-label="Show notes">${groups.map(([id, text, list]) =>
          `<button data-action="filter" data-id="${id}" aria-pressed="${filter === id}">${text} ${list.length}</button>`).join('')}</div>
        <button class="link" data-action="review-lab">Similarity cutoff: ${pct(threshold())} →</button>
      </div>
      ${rows.length ? `<div class="search-tools">
        <input id="find-note" type="search" aria-label="Search notes" placeholder="Search member, note, idea or words" value="${esc(queue.query)}">
        <select id="note-source" aria-label="Filter by source">${choice('', 'All sources')}${Workspace.sources.map(s => choice(s, s, queue.source)).join('')}</select>
        <button class="link" data-action="clear-search">Clear</button>
      </div>` : ''}
      <div class="row tools pager"><span class="caption" role="status" id="note-range"></span><div class="actions" id="page-controls"></div></div>
      <div id="note-results"></div>
    </section>`;
}

const benchmark = Desk.train(demo.notes);

function laboratory() {
  labMode ??= app.active === 'own' ? 'reviews' : 'sample';
  if (labMode === 'reviews') return reviewLab();
  return intro('When should the model stay quiet?',
    'Compare cutoffs on 18 tuning examples. The classifier trains on 22 different notes. This is not a blind test.', labSwitch()) +
    `<section class="paper lab">
      <div class="cutoff">
        <div class="row"><label for="cutoff">Minimum similarity</label><output for="cutoff" id="cutoff-label"></output></div>
        <input type="range" id="cutoff" min="0" max="100" step="1" value="${Math.round(100 * app.cutoff)}">
        <div class="row caption"><span>Suggest more</span><span>Review more</span></div>
        <p>Try 30% and 35%. ${app.active === 'sample' ? 'This changes Kiln Club suggestions only.' : 'Preview only. Your own suggestions are unchanged.'}</p>
      </div>
      <div id="metrics" aria-live="polite"></div>
    </section>
    <section class="paper">
      <div class="row tools"><h2>Case review</h2>
        <select id="outcome" aria-label="Filter by outcome">
          ${[['all', 'All cases'], ['Wrong', 'Wrong matches'], ['Correct', 'Correct matches'], ['Review', 'Held for review']].map(([id, text]) => choice(id, text, labFilter)).join('')}
        </select>
      </div>
      <p class="note">Inspect any case to see the closest training quote. Similarity measures word overlap, not the chance of being right.</p>
      <div id="cases"></div>
    </section>`;
}

function evaluateLab(cutoff = app.cutoff) {
  const result = Desk.evaluate(benchmark, cases, cutoff);
  const { rows, offered, correct, wrong, held, precision, coverage } = result;
  $('#cutoff-label').textContent = pct(cutoff);
  $('#metrics').innerHTML = `<div><h3>Precision</h3><b>${pct(precision)}</b>
    <small>${offered ? `${correct} of ${offered} suggestions right` : 'No suggestions'}</small></div>
    <div><h3>Coverage</h3><b>${pct(coverage)}</b>
    <small>${offered} of ${rows.length} cases matched</small></div>
    <p>${wrong} wrong · ${held} held for review · <button data-action="lab-help" class="link">Model details</button></p>`;
  const visible = rows.filter(row => labFilter === 'all' || row.outcome === labFilter);
  visible.sort((a, b) => (b.outcome === 'Wrong') - (a.outcome === 'Wrong'));
  $('#cases').innerHTML = visible.map(({ match, text, outcome, idea, expected }) =>
    `<details class="case">
      <summary><span class="tag ${outcome}">${outcome}</span>
        <span>${esc(text)}</span><small>${esc(Desk.similarity(match.score))} match</small></summary>
      <div><p><b>Expected:</b> ${esc(ideaName(expected, demo))} · <b>Suggested:</b> ${idea ? esc(ideaName(idea, demo)) : 'None'}</p>
      ${match.note ? `<p>Nearest example: ${esc(ideaName(match.note.idea, demo))} · Shared words: ${esc(match.shared.join(', '))}</p>${quote(match.note)}` :
        '<p>No shared words after common words were removed.</p>'}</div>
    </details>`).join('') || empty('No matching cases', 'Change the filter or move the similarity cutoff.');
}

function decisions() {
  if (location.hash.startsWith('#decision-')) {
    const [, desk, uid] = /^#decision-(sample|own)-([1-9]\d{0,14})$/.exec(location.hash) || [];
    if (desk && desk !== app.active) {
      return empty('Decision on another desk', 'This link belongs to ' + esc(app[desk].name) + '.',
        `<button class="primary" data-action="open-decision" data-id="${desk}">Open in ${esc(app[desk].name)} →</button>`);
    }
    if (!uid || !board().decisions.some(item => item.uid === Number(uid))) {
      return empty('Decision not available', 'This link is incomplete or the decision is no longer on this desk.',
        '<a href="#decisions">Open decision log →</a>');
    }
  }
  const ranks = { value: Desk.rank(board()), reach: Desk.rank(board(), 'reach') };
  const follow = board().decisions.some(item => item.plan?.due && item.plan.due <= shownDay)
    ? '<button class="primary" data-action="follow-ups">Prepare follow-ups</button>' : '';
  return intro('Decision log', 'Record a call directly or save ranked evidence from the backlog. Check the result against your original rationale.',
    askDesk + follow + '<button class="primary" data-action="direct">+ Record decision</button>') +
    (board().decisions.map((item, i) => {
      const direct = item.kind === 'direct';
      const change = !direct && FollowUp.signal(item, ranks[item.mode]);
      const anchor = item.uid ? decisionAnchor(item.uid) : '';
      const origin = Portfolio.byId(board().meetings, item.meeting);
      return `<article class="paper logged" tabindex="-1" ${anchor ? 'id="' + anchor + '"' : ''}
        ${anchor && location.hash === '#' + anchor ? 'aria-current="location"' : ''}>
      <div class="row"><span class="eyebrow">${item.date.slice(0, 10)} UTC / ${esc(item.call)}</span>
        <div class="actions"><button class="link danger" data-action="remove-decision" data-id="${i}">Delete</button>
        <button class="link" data-action="download" data-id="${i}">Download brief ↓</button></div></div>
      <h2>${esc(item.title)}</h2><p>${esc(item.reason)}</p>
      <div class="actions">${initiativeLink(item.initiative)}
        ${board().initiatives?.length ? `<button class="link" data-action="link-decision" data-id="${i}">${item.initiative ? 'Change initiative' : 'Link initiative'}</button>` : ''}
        ${origin ? `<a href="#${meetingAnchor(origin.id)}">From ${esc(origin.title)} →</a>` : ''}
      </div>
      ${item.measure ? `<p><b>Measure next:</b> ${esc(item.measure)}</p>` : ''}
      ${direct ? `<p class="caption">Decision owner · ${esc(item.owner)}${item.option ? ' · Alternative: ' + esc(item.option) : ''}</p>` :
        `<p class="caption">Rank ${item.rank} · ${Desk.formula(item)} = ${score(item.score)}</p>
        ${item.alternative ? `<p class="caption">Best other option: ${esc(item.alternative.title)} (${score(item.alternative.score)})</p>` : ''}`}
      ${change ? `<p class="delta"><b>Since this decision:</b> ${esc(change)}</p>` : ''}
      ${decisionWork(item, i, board().tasks || [])}
      ${planSummary(item, i)}
      ${board().ideas.some(idea => idea.id === item.id) ? `<button class="link" data-action="inspect" data-id="${esc(item.id)}">Revisit in backlog →</button>` : ''}
      ${direct ? '' : `<details><summary>${count(item.evidence.length, 'source note')}</summary>${item.evidence.map(quote).join('')}</details>`}
    </article>`;
    }).join('') || empty('No decisions recorded',
      'Start with a decision and why it matters, or compare ideas in the backlog.', '<a href="#backlog">Open backlog →</a>'));
}

function render() {
  const filterControl = document.activeElement.closest('.task-filters [id], .search-tools [id], #outcome, #first-only');
  const pages = { welcome, today, portfolio: portfolioPage, meetings: meetingsPage, weekly: weeklyReview,
    backlog, inbox: review, evaluation: laboratory, decisions };
  const hash = location.hash.slice(1);
  const next = hash.startsWith('decision-') ? 'decisions' :
    hash.startsWith('initiative-') ? 'portfolio' : hash.startsWith('meeting-') ? 'meetings' :
    Object.hasOwn(pages, hash) ? hash : app.started === false ? 'welcome' : 'today';
  if (next === 'inbox' && view !== 'inbox') filter = 'open';
  view = next;
  if (view !== 'evaluation') {
    labMode = undefined;
    labelFirstOnly = false;
  }
  if (!['backlog', 'inbox', 'decisions'].includes(view) || app.active !== 'sample') tour = 0;
  shownDay = FollowUp.currentDate();
  document.body.dataset.page = view;
  document.querySelectorAll('nav a').forEach(link => {
    if (link.hash === '#' + view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  $('.resume').hidden = app.started === false;
  $('.resume').textContent = 'Resume ' + board().name + ' →';
  $('#pending').textContent = inbox().length || '';
  $('#workspace').textContent = board().name + ' ▾';
  if (view !== 'inbox') queue = undefined;
  main.innerHTML = batchReceipt() + tourGuide() + pages[view]();
  if (view === 'inbox') renderQueue();
  if (view === 'evaluation' && labMode === 'sample') evaluateLab();
  if (view === 'evaluation' && labMode === 'reviews') previewReviews(threshold());
  if (filterControl) {
    const control = document.getElementById(filterControl.id);
    const details = control?.closest('details');
    if (details) details.open = true;
    control?.focus({ preventScroll: true });
    if (filterControl.type === 'search') {
      control?.setSelectionRange(filterControl.selectionStart, filterControl.selectionEnd, filterControl.selectionDirection);
    }
  }
}

function workspaceDialog() {
  const sample = app.active === 'sample';
  show('Choose a workspace', `<p>Kiln Club is a fictional example. My desk starts empty. Tasks, notes and decisions stay separate in this browser.</p>
    <button data-action="switch" class="primary">${sample ? 'Open my desk' : 'Open Kiln Club'}</button>
    <section class="manage">
      <h3>Manage ${esc(board().name)}</h3>
      <button data-action="preferences" class="link">Customize desk →</button>
      <p id="inventory" role="status">${inventory(board())}</p>
      <div class="actions">
        ${sample ? '' : '<button data-action="connect" class="secondary">Connect Microsoft 365</button>'}
        <button data-action="deleted" class="secondary">Deleted items · ${board().deleted?.length || 0}</button>
      </div>
      <div class="actions"><button data-action="backup" class="secondary">Download backup</button>
        <button data-action="restore" class="secondary">Restore backup</button></div>
      <p class="note">Use anonymous IDs and nonsensitive notes. Browser data and JSON backups aren’t encrypted by this app. Backups include private notes, quotes, deleted items and preferences. Account access stays separate.</p>
      <button data-action="reset" class="link danger">${sample ? 'Reset sample' : 'Clear my desk'}</button>
    </section>`);
}

function ideaDialog(id) {
  const idea = board().ideas.find(item => item.id === id);
  show(idea ? 'Edit inputs' : 'New idea', `<form data-form="idea" data-id="${esc(id || '')}">
    <label>What would you build?<input name="title" required maxlength="72" value="${esc(idea?.title || '')}" placeholder="e.g. Offer a makeup class"></label>
    <div class="fields"><label>Impact<select name="impact">${['Convenience', 'Friction removed', 'Blocker removed']
      .map((label, i) => choice(i + 1, `${i + 1} · ${label}`, idea?.impact || 2)).join('')}</select></label>
    <label>Effort in days<input type="number" name="days" required min="1" max="365" step="1" value="${idea?.days || 2}"></label></div>
    <label>How will you know it worked?<textarea name="measure" maxlength="180" required placeholder="An outcome to measure, not a promised result">${esc(idea?.measure || '')}</textarea></label>
    <div class="row"><button class="primary">${idea ? 'Save inputs' : 'Add idea'}</button>
      ${idea ? `<button type="button" class="link danger" data-action="remove-idea" data-id="${esc(id)}">Delete idea</button>` : ''}</div></form>`);
}

function feedbackDialog(id) {
  const note = board().notes.find(item => item.id === Number(id));
  show(note ? 'Edit feedback' : 'Add feedback', `<form data-form="note" data-id="${note?.id || ''}">
    <label>Member ID<input name="person" value="${esc(note?.person || '')}" placeholder="e.g. M20" maxlength="24" required></label>
    <p class="hint">Use the same anonymous ID for follow-ups from one member.</p>
    <label>Source<select name="source">${Workspace.sources.map(name => choice(name, name, note?.source)).join('')}</select></label>
    <label>What did they say?<textarea name="text" required maxlength="600" rows="4">${esc(note?.text || '')}</textarea></label>
    ${note?.idea || note?.parked ? '<p class="hint">Editing returns this note to the inbox for review. Saved decisions keep the original quote.</p>' : ''}
    <div class="row"><button class="primary">${note ? 'Save note' : 'Send to inbox'}</button>
      ${note ? `<button type="button" class="link danger" data-action="remove-note" data-id="${note.id}">Delete note</button>` : ''}</div></form>`);
}

function recordDialog() {
  const idea = board().ideas.find(item => item.id === selected);
  show('Record decision', `<p>${esc(idea.title)}</p>
    <form data-form="record" data-id="${esc(idea.id)}" data-mode="${app.mode}">
      <label>Decision<select name="call">${Workspace.calls.map(call => choice(call, call)).join('')}</select></label>
      ${board().initiatives?.some(i => !i.archived) ? initiativeField() : ''}
      <label>Why this over the alternatives?<textarea name="reason" maxlength="500" rows="4" required></textarea></label>
      <label class="check"><input type="checkbox" id="start-task"> Add the first task</label>
      <fieldset id="first-task" hidden disabled><legend>Delivery</legend>${taskFields()}</fieldset>
      <label class="check"><input type="checkbox" id="track"> Set a target and schedule a review</label>
      <fieldset id="plan" hidden disabled><legend>${esc(idea.measure)}</legend>${planFields()}</fieldset>
      <p class="hint">Keep a snapshot of today’s score and linked quotes. You can add a review plan later.</p>
      <button class="primary">Save decision</button>
    </form>`);
  for (const [toggle, section] of [['#track', '#plan'], ['#start-task', '#first-task']]) {
    $(toggle).onchange = event => { $(section).hidden = $(section).disabled = !event.target.checked; };
  }
  setupRepeat();
}

function quote(note) {
  return `<blockquote><p>“${esc(note.text)}”</p>
    <div class="caption">${esc(note.person)} · ${esc(note.source)} · Note ${note.id}</div></blockquote>`;
}

function detail(idea, index) {
  const { item: latest, result, resultPlan } = FollowUp.latestByIdea(board().decisions).get(idea.id) || {};
  return `<div class="feature">
    <div class="row"><span class="eyebrow">Rank ${String(index + 1).padStart(2, '0')}<span class="mode-name"> / ${app.mode === 'value' ? 'Value per day' : 'Reach'}</span></span>
      ${rankSwitch()}
      <button class="link" data-action="idea" data-id="${esc(idea.id)}">Edit inputs</button></div>
    <h2>${esc(idea.title)}</h2>
    <p class="math">${Desk.formula({ ...idea, mode: app.mode })} = <b>${score(idea.score)}</b></p>
    <h3>Measure next</h3><p>${esc(idea.measure)}</p>
    ${latest ? `<h3>Last call · ${latest.call}</h3><p>${result ?
      esc(result.action + ' · ' + FollowUp.compare(resultPlan, result.actual).delta + '. ' + result.lesson) : esc(latest.reason)}</p>` : ''}
    <div class="actions"><button class="accent" data-action="record" ${idea.reach ? '' : 'disabled'}>Record decision →</button>
      <button class="compare-link" data-action="compare">Compare all ↓</button></div>
  </div>
  <div class="quotes">
    <div class="row"><h3>Evidence</h3><span class="caption">${count(idea.evidence.length, 'note')} · ${count(idea.reach, 'member')}</span></div>
    ${idea.reach ? idea.evidence.slice(0, 2).map(quote).join('') : '<p>Link a note before recording a decision. <a href="#inbox">Open inbox</a></p>'}
    ${idea.evidence.length > 2 ? `<details><summary>Show ${idea.evidence.length - 2} more</summary>${idea.evidence.slice(2).map(quote).join('')}</details>` : ''}
  </div>`;
}

function download(filename, contents, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([contents], { type }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function inventory(project) {
  return [count(project.tasks?.length || 0, 'task'), count(project.tasks?.filter(t => t.repeat).length || 0, 'repeat schedule'),
    count(project.ideas.length, 'idea'), count(project.notes.length, 'note'),
    count(project.decisions.length, 'decision'), count(project.views?.length || 0, 'saved view'),
    count(project.initiatives?.length || 0, 'initiative'), count(project.goals?.length || 0, 'goal'),
    count(project.meetings?.length || 0, 'meeting'), count(project.drafts?.length || 0, 'meeting draft'),
    count(project.formats?.length || 0, 'custom format'), count(project.deleted?.length || 0, 'deleted item'),
    project.preferences ? 'Custom preferences' : 'Default preferences',
    project.preferences?.autoPlan ? 'Auto-plan on' : 'Auto-plan off'].join(' · ');
}

function downloadBackup() {
  try {
    const project = store.read()[app.active];
    const changed = JSON.stringify(project) !== JSON.stringify(dialogBoard);
    $('#inventory').textContent = inventory(project) + (changed ? ' · Updated since opening' : '');
    download('decision-desk-' + app.active + '.json', Workspace.backup(project), 'application/json');
  } catch {
    reportError('Could not read the current desk. No backup was downloaded. Keep this tab open and try again.');
  }
}

function chooseFile(limit, use) {
  const input = modal.querySelector('input[type=file]');
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    const controls = modal.querySelectorAll('textarea, button:not(.close), input');
    controls.forEach(control => { control.disabled = true; });
    modal.querySelector('[role=alert]')?.remove();
    try {
      if (file.size > limit * 1024 * 1024) throw new Error('Choose a file smaller than ' + limit + ' MB.');
      const raw = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      if (modal.open && input.isConnected) use(raw);
    } catch (error) {
      if (modal.open && input.isConnected) {
        reportError(error instanceof TypeError ? 'Choose a UTF-8 text file.' : error.message);
      }
    } finally {
      input.value = '';
      controls.forEach(control => { control.disabled = false; });
    }
  };
}

function confirmDialog(title, content, label, confirm, back) {
  show(title, `${content}<div class="actions">
    <button class="secondary" id="back">${back ? 'Edit rows' : 'Cancel'}</button>
    <button class="primary" id="confirm">${label}</button></div>`);
  $('#back').onclick = back || (() => modal.close());
  $('#confirm').onclick = confirm;
  $('#back').focus({ preventScroll: true });
}

function importDialog(raw = '') {
  show('Import feedback', `<p>Paste three spreadsheet columns or open a UTF-8 CSV. Use one anonymous ID per member. All notes start in Pending.</p>
    <label>Member ID, source, comment<textarea id="batch" rows="6" spellcheck="false"
      placeholder="person,source,text&#10;M1,Survey,Show the class schedule&#10;M2,Support,Send me a reminder"></textarea></label>
    <p class="note">Up to ${Workspace.batchLimit} rows. Sources: ${Workspace.sources.join(', ')}. Use tabs or commas. The header shown above is optional.</p>
    <label>Load CSV into the editor<input type="file" accept=".csv,.tsv,text/csv,text/tab-separated-values"></label>
    <div class="actions"><button id="preview" class="primary">Preview notes</button></div>`);
  const editor = $('#batch');
  editor.value = raw;
  chooseFile(4, value => { editor.value = value; });
  $('#preview').onclick = () => {
    const draft = editor.value;
    let rows;
    try { rows = feedbackRows(draft, Workspace); }
    catch (error) { reportError(error.message); return; }
    const repeats = Insights.duplicates(board().notes, rows);
    const duplicateCount = repeats.filter(Boolean).length;
    const chosen = () => rows.filter((row, i) => !repeats[i] || !$('#dedupe')?.checked);
    confirmDialog('Review feedback', `<p>Import into <b>${esc(board().name)}</b>. No ideas will be linked automatically.</p>
      ${duplicateCount ? `<label class="check"><input id="dedupe" type="checkbox" checked>
        Skip ${count(duplicateCount, 'possible duplicate')} (same member and wording)</label>` : ''}
      <ol class="preview batch" tabindex="0" aria-label="Notes to import">${rows.map((row, i) =>
        `<li><b>${esc(row.person)} · ${esc(row.source)}${repeats[i] ? ' · Possible duplicate' : ''}</b><p>${esc(row.text)}</p></li>`).join('')}</ol>`,
    'Add ' + count(rows.length, 'note'), async () => {
      const accepted = chosen();
      if (!accepted.length) return;
      if (!await save((project, previous) => {
        requireCurrent(previous.notes, project.notes);
        Workspace.addNotes(project, accepted);
      })) return;
      returnToPending();
      modal.close();
      flash('Added ' + count(accepted.length, 'note') + ' for review.');
      go('inbox');
    }, () => importDialog(draft));
    if (duplicateCount) {
      const update = () => {
        $('#confirm').textContent = 'Add ' + count(chosen().length, 'note');
        $('#confirm').disabled = !chosen().length;
      };
      $('#dedupe').onchange = update;
      update();
    }
  };
}

function restoreDialog() {
  show('Restore backup', `<p>Choose a Decision Desk JSON backup of ${esc(board().name)}. Review it before replacing any data.</p>
    <label>Backup file<input type="file" accept=".json,application/json"></label>`);
  chooseFile(32, raw => replaceDialog(Workspace.restore(raw, board().name)));
}

function replaceDialog(replacement, reset = false) {
  const name = esc(board().name);
  confirmDialog(reset ? 'Discard changes?' : 'Restore ' + name + '?',
    `<p>This replaces <b>${name}</b>, including Deleted items. It cannot be undone.</p>
      <h3>Current desk</h3><p>${inventory(board())}</p>
      <h3>${reset ? 'After reset' : 'From backup'}</h3><p>${inventory(replacement)}</p>
      <p class="note">${memoryOnly ? 'This temporary copy won’t change saved alerts. Turn them off in Reminders.' :
        'Browser alerts will turn off.'} Active schedules catch up on return. Auto-plan uses the restored desk’s settings.</p>`,
    reset ? 'Discard changes' : 'Replace ' + name, async () => {
      if (!await save((project, previous, state) => {
        requireCurrent(previous, project);
        Workspace.replace(project, replacement);
        if (app.active === 'own') delete state.drive;
        if (!memoryOnly && state.reminders) delete state.reminders[app.active];
      })) return;
      selected = undefined;
      filter = 'open';
      queue = undefined;
      lastBatch = undefined;
      delete scenarios[app.active];
      resetTaskFilters();
      modal.close();
      flash(reset ? 'Workspace reset.' : 'Backup restored.');
      go('today');
    });
}

function removeDialog(kind, id) {
  let description;
  if (kind === 'idea') {
    const idea = board().ideas.find(item => item.id === id);
    const linked = board().notes.filter(note => note.idea === id).length;
    description = `<b>${esc(idea.title)}</b></p><p>Move ${count(linked, 'linked note')} back to Pending. Saved decisions will not change.`;
  } else if (kind === 'note') {
    description = esc(board().notes.find(item => item.id === Number(id)).text) +
      '</p><p>Saved decisions keep their copies of this quote.';
  } else if (kind === 'task') {
    const task = board().tasks.find(task => task.id === Number(id));
    const dependents = board().tasks.filter(t => t.after === task.id).length;
    description = esc(task.title) + '</p><p>' + (task.repeat ? 'This also stops future repeats. ' : '') +
      (dependents ? count(dependents, 'task') + ' will no longer wait for it. ' : '') +
      'The linked decision and evidence will not change.';
  } else {
    const decision = board().decisions[Number(id)];
    description = `<b>${esc(decision.call)}: ${esc(decision.title)}</b></p><p>${esc(decision.reason)}</p><p>Tasks stay on Today but lose this link. The original notes and ideas will not change.`;
  }
  confirmDialog('Delete ' + kind + '?', `<p>${description}</p><p>Restore it from ${esc(board().name)} → Deleted items, even after a reload.</p>`,
    'Delete ' + kind, async () => {
      await saveBatch((project, previous) => {
        requireCurrent(previous, project);
        moveToBin(project, kind, id);
        return 'Deleted ' + kind + '.';
      }, view, view === 'today' ? taskFilters() : undefined);
    });
}

function moveToBin(project, kind, id) {
  try { Workspace.remove(project, kind, id); }
  catch (error) { throw new DeskError(error.message); }
}

function deletedDialog() {
  const entries = board().deleted || [];
  const title = item => item.title || item.name || item.text || item.session?.title || 'Untitled draft';
  show('Deleted items', `<div class="batch-sheet">
    <p class="note">${esc(board().name)} · ${entries.length} of ${Workspace.binLimit}. Restore individual records in any order. When this list is full, restore or permanently remove an item before deleting another.</p>
    ${entries.length ? `<div class="sheet-list">${entries.map(({ kind, item, at }, i) =>
      `<div class="plan-line"><div><b>${esc(title(item))}</b>
        <p class="caption">${esc(kind)} · Deleted ${esc(new Date(at).toLocaleString())}</p></div>
        <div class="actions"><button class="secondary" data-recover="${i}">Restore</button>
          <button class="link danger" data-purge="${i}">Delete forever</button></div></div>`).join('')}</div>
      <p class="note">Existing links and newer assignments take priority. Restoring a repeating task also restores its schedule.</p>` :
      '<p>Nothing to restore. Deleted tasks, decisions, notes, ideas, views, meeting formats and discarded drafts appear here.</p>'}
    </div>`);
  for (const button of modal.querySelectorAll('[data-recover], [data-purge]')) {
    button.onclick = () => {
      const index = Number(button.dataset.recover ?? button.dataset.purge);
      const item = entries[index].item;
      if (button.hasAttribute('data-recover')) {
        return saveBatch((project, previous) => {
          requireCurrent(previous, project);
          let skipped;
          try { skipped = Workspace.recover(project, index); }
          catch (error) { throw new DeskError('Not restored. ' + error.message); }
          return 'Restored ' + title(item) + '.' + (skipped ? ' ' + count(skipped, 'link') + ' could not be restored.' : '');
        }, view, view === 'today' ? taskFilters() : undefined);
      }
      confirmDialog('Delete permanently?', `<p>${esc(title(item))}</p><p>This removes the item from this desk’s recovery list. It won’t remove historical snapshots or existing backups.</p>`, 'Delete forever', async () => {
        if (!await save((project, previous) => {
          requireCurrent(previous.deleted, project.deleted);
          project.deleted.splice(index, 1);
        })) return;
        lastBatch = undefined;
        modal.close();
        render();
        flash('Removed from Deleted items.');
      });
    };
  }
}

function go(page) {
  if (location.hash !== '#' + page) location.hash = page;
  else {
    render();
    if (page.startsWith('decision-')) focusPage();
    else main.focus();
  }
}

async function switchBoard(name, start = false, destination = 'today') {
  if (!await preference('active', name)) return;
  dismissToast();
  lastBatch = undefined;
  selected = undefined;
  filter = 'open';
  queue = undefined;
  resetTaskFilters();
  tour = start && name === 'sample' ? 1 : 0;
  if (tour) app.mode = 'value';
  modal.close();
  go(tour ? 'backlog' : destination);
  focusPage();
  refreshDay();
}

async function act(action, id) {
  switch (action) {
    case 'dismiss-toast': dismissToast(); break;
    case 'search': searchDialog(); break;
    case 'preferences': preferencesDialog(); break;
    case 'initiative': initiativeDialog(Number(id) || undefined); break;
    case 'goal': case 'edit-goal': goalDialog(Number(id) || undefined); break;
    case 'reading': readingDialog(Number(id)); break;
    case 'initiative-task': taskDialog(null, undefined, Number(id)); break;
    case 'direct': directDialog(Number(id) || undefined); break;
    case 'link-decision': linkDecisionDialog(Number(id)); break;
    case 'brief': initiativeBrief(Number(id)); break;
    case 'recap': recapDialog(Number(id)); break;
    case 'prep': prepDialog(Number(id)); break;
    case 'prep-thread': prepDialog(null, Number(id)); break;
    case 'capture': captureDialog(Number(id)); break;
    case 'capture-thread': captureDialog(null, Number(id)); break;
    case 'resume-capture': resumeCapture(Number(id)); break;
    case 'discard-capture': discardCapture(Number(id)); break;
    case 'format': formatDialog(Number(id) || undefined); break;
    case 'schedule-meeting': scheduleMeetingDialog(Number(id)); break;
    case 'shortcuts': shortcutsDialog(); break;
    case 'save-view': savedViewDialog(); break;
    case 'manage-view': savedViewDialog(Number(id)); break;
    case 'clear-tasks':
      resetTaskFilters();
      render();
      $('#find-task').focus();
      break;
    case 'focus-tasks':
      resetTaskFilters();
      taskScope = id || 'today';
      go('today');
      break;
    case 'blocked-tasks':
      resetTaskFilters();
      taskView = 'blocked';
      go('today');
      break;
    case 'week-brief': weekBriefDialog(); break;
    case 'leadership': leadershipDialog(); break;
    case 'delivery': deliveryDialog(Number(id)); break;
    case 'undo-batch': await undoBatch(); break;
    case 'dismiss-batch':
      lastBatch = undefined;
      $('.batch-receipt')?.remove();
      main.focus({ preventScroll: true });
      break;
    case 'group-review': groupReviewDialog(); break;
    case 'start': await switchBoard(id, true); break;
    case 'portfolio-demo': await switchBoard('sample', false, 'portfolio'); break;
    case 'open-decision': await switchBoard(id, false, location.hash.slice(1)); break;
    case 'tour':
      tour = Number(id);
      go(tour === 2 ? 'inbox' : tour === 3 ? 'backlog' : view);
      break;
    case 'ask': assistantDialog(id || (view === 'backlog' ? selected : undefined)); break;
    case 'capacity': capacityDialog(); break;
    case 'reset-scenario':
      delete scenarios[app.active];
      capacityDialog();
      break;
    case 'task': taskDialog(id); break;
    case 'repeats': repeatsDialog(); break;
    case 'waiting': waitingDialog(); break;
    case 'request': requestDialog(Number(id)); break;
    case 'paste-tasks': pasteTasksDialog(); break;
    case 'follow-ups': followUpsDialog(); break;
    case 'plan-day': planDayDialog(); break;
    case 'plan-owner': planDayDialog(settings().owner, id === 'adjust'); break;
    case 'adjust-plan': planDayDialog(board().lastPlan.owner, true); break;
    case 'undo-plan': await undoPlan(); break;
    case 'linked-task': taskDialog(null, Number(id)); break;
    case 'task-date': {
      const due = modal.querySelector('[name=taskDue]');
      due.value = FollowUp.later(Number(id));
      due.dispatchEvent(new Event('input', { bubbles: true }));
      break;
    }
    case 'task-view':
      taskView = id;
      render();
      $('[data-action=task-view][aria-pressed=true]').focus({ preventScroll: true });
      break;
    case 'toggle-task': await toggleTask(Number(id)); break;
    case 'day-brief': dayDialog(); break;
    case 'reminders': reminderDialog(); break;
    case 'open-inbox':
      modal.close();
      filter = 'open';
      go('inbox');
      break;
    case 'theme': themeDialog(Number(id)); break;
    case 'from-note': themeDialog(null, Number(id)); break;
    case 'discover': discoverDialog(); break;
    case 'batch-review': batchDialog(); break;
    case 'label-first': labelFirstDialog(); break;
    case 'note-page':
      queue.page += Number(id);
      renderQueue();
      $('.review .pick, .review select')?.focus();
      $('.pager').scrollIntoView({ block: 'start' });
      break;
    case 'clear-search':
      $('#find-note').value = $('#note-source').value = '';
      searchQueue();
      $('#find-note').focus();
      break;
    case 'review-lab':
      labMode = 'reviews';
      go('evaluation');
      break;
    case 'lab-set':
      labMode = id;
      render();
      $('[data-action=lab-set][aria-pressed=true]').focus({ preventScroll: true });
      break;
    case 'apply-cutoff': applyCutoff(); break;
    case 'inspect':
      selected = id;
      modal.close();
      go('backlog');
      break;
    case 'close': modal.close(); break;
    case 'workspace': workspaceDialog(); break;
    case 'deleted': deletedDialog(); break;
    case 'connect': connectionDialog(); break;
    case 'switch': await switchBoard(app.active === 'sample' ? 'own' : 'sample'); break;
    case 'backup': downloadBackup(); break;
    case 'restore': restoreDialog(); break;
    case 'reset': replaceDialog(initial()[app.active], true); break;
    case 'import': importDialog(); break;
    case 'remove-idea': case 'remove-note': case 'remove-decision': case 'remove-task':
      removeDialog(action.slice(7), id);
      break;
    case 'idea': ideaDialog(id); break;
    case 'note': feedbackDialog(id); break;
    case 'record': recordDialog(); break;
    case 'plan': planDialog(Number(id)); break;
    case 'result': resultDialog(Number(id)); break;
    case 'download': {
      const item = board().decisions[Number(id)];
      download('decision-' + item.date.replace(/\D/g, '') + '.md', FollowUp.brief(item, board().tasks, settings().escalate), 'text/markdown');
      break;
    }
    case 'compare':
      $('.ranking').focus();
      $('.ranking').scrollIntoView({ block: 'start' });
      break;
    case 'select':
      selected = id;
      render();
      if (matchMedia('(max-width: 820px)').matches) $('#evidence').focus();
      else $('.ranks [aria-pressed=true]').focus({ preventScroll: true });
      break;
    case 'mode':
      if (!await preference('mode', id) || view !== 'backlog') return;
      selected = undefined;
      render();
      const panel = matchMedia('(max-width: 820px)').matches ? '#evidence' : '.ranking';
      $(panel + ' .toggle [aria-pressed=true]')?.focus({ preventScroll: true });
      break;
    case 'filter':
      filter = id;
      render();
      $('.toggle [aria-pressed=true]').focus({ preventScroll: true });
      break;
    case 'about':
      show('How the desk works', `<p>Explore Kiln Club, a fictional pottery studio. Your own work stays separate in My desk.</p>
        <h3>Prepare for a conversation</h3>
        <p>In Portfolio, open an initiative and choose Prepare meeting. See what changed since the last session. Capture decisions, questions and actions together, or save a draft to finish later.</p>
        <h3>Follow through</h3>
        <p>Use Today to plan work and review outcomes. Completing a task doesn’t change a goal. Log a reading in Portfolio and choose an audience for your brief.</p>
        <p>Ask the desk explains what needs attention or what fits in a short gap. Each answer uses this desk’s own records.</p>
        <p>Choose Repeat on a task to bring it back after completion. In Customize desk, turn on automatic planning for the default owner. Adjust the picks on Today without moving deadlines.</p>
        <p>Use Reminders for local alerts or a private calendar check-in. Create reusable agendas under Meetings.</p>
        <p>Track requests in Tasks → Waiting on. Compare delivery dates under Portfolio → What if? Prepare a leadership update in Weekly review.</p>
        <h3>Bring your work over</h3>
        <p>Open My desk to connect Microsoft 365 or manage backups. Deleted items survive a reload. Microsoft 365 requires the optional local connector.</p>
        <h3>Rank ideas</h3>
        <p>Reach counts distinct member IDs per idea. Value per day multiplies reach by estimated impact (1 to 3), then divides by estimated work days. Ties favor reach, then less effort, then ID.</p>
        <p>These are points, not revenue or forecasts. One repeated request counts once. Different ideas can help the same member.</p>
        <h3>Review the evidence</h3>
        <p>Use Inbox to confirm, reassign or set aside each suggestion. Ranked decisions keep their original evidence. For decisions without customer feedback, use Record decision in the decision log.</p>
        <button class="primary" data-action="close">Back to desk</button>`);
      break;
    case 'lab-help':
      show('What the numbers mean', `<p>The classifier compares a note with each linked example using distinct words. Uncommon words weigh more. The closest example supplies its label if the match reaches your cutoff.</p>
        <p><b>Precision:</b> correct suggestions divided by all suggestions. <b>Coverage:</b> cases with a suggestion divided by all cases. Held cases count toward neither correct nor wrong suggestions.</p>
        <p>Three examples have no matching idea. Any suggestion for them is a mistake. A note with no overlap is always held. Equal scores use the first matching example.</p>
        <p>This is a small, synthetic demonstration. The cutoff is not calibrated and performance will differ on your own notes.</p>
        <button class="primary" data-action="close">Back to lab</button>`);
      break;
  }
}

$('.skip').addEventListener('click', event => {
  event.preventDefault();
  main.focus();
  main.scrollIntoView({ block: 'start' });
});

document.addEventListener('keydown', event => {
  if (!modal.open && !event.repeat && !event.isComposing && (event.ctrlKey || event.metaKey) &&
      !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    searchDialog();
    return;
  }
  if (view === 'welcome' || modal.open || event.repeat || event.isComposing ||
      event.target.matches('input, select, textarea, [contenteditable]')) return;
  if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && event.key.toLowerCase() === 'n') {
    event.preventDefault();
    taskDialog();
  }
});

document.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (button) act(button.dataset.action, button.dataset.id);
});

document.addEventListener('input', event => {
  if (event.target.id === 'find-task') {
    taskQuery = event.target.value;
    renderTaskResults();
  } else if (event.target.id === 'find-note') {
    searchQueue();
  } else if (event.target.id === 'cutoff') {
    evaluateLab(Number(event.target.value) / 100);
  } else if (event.target.id === 'trial') {
    previewReviews(Number(event.target.value) / 100);
  } else if (event.target.form) event.target.setCustomValidity('');
});

document.addEventListener('change', async event => {
  if (event.target.id === 'first-only') {
    labelFirstOnly = event.target.checked;
    previewReviews(Number($('#trial').value) / 100);
  }
  if (event.target.id === 'task-owner') {
    taskOwner = event.target.value;
    renderTaskResults();
  }
  if (['task-scope', 'task-priority', 'task-sort'].includes(event.target.id)) {
    if (event.target.id === 'task-scope') taskScope = event.target.value;
    if (event.target.id === 'task-priority') taskPriority = event.target.value;
    if (event.target.id === 'task-sort') taskSort = event.target.value;
    renderTaskResults();
  }
  if (event.target.id === 'saved-task-view') {
    const saved = board().views?.find(v => v.id === Number(event.target.value));
    if (saved) applyTaskFilters(saved.filters, saved.id);
    else resetTaskFilters();
    render();
    $('#saved-task-view').focus({ preventScroll: true });
  }
  if (event.target.id === 'note-source') searchQueue();
  if (event.target.id === 'select-all') {
    queue.picks = new Set(event.target.checked ? queue.matches.map(note => note.id) : []);
    main.querySelectorAll('.pick').forEach(box => { box.checked = event.target.checked; });
    selectBatch();
  }
  if (event.target.matches('.pick')) {
    const id = Number(event.target.value);
    if (event.target.checked) queue.picks.add(id);
    else queue.picks.delete(id);
    selectBatch();
  }
  if (event.target.form?.dataset.form === 'link') {
    queue.edits.set(Number(event.target.form.dataset.id), event.target.value);
  }
  if (event.target.id === 'cutoff' && app.active === 'sample') {
    const cutoff = Number(event.target.value) / 100;
    if (!await preference('cutoff', cutoff) && !writing && view === 'evaluation' && labMode === 'sample') {
      $('#cutoff').value = Math.round(app.cutoff * 100);
      evaluateLab();
    }
  }
  if (event.target.id === 'outcome') {
    labFilter = event.target.value;
    evaluateLab(Number($('#cutoff').value) / 100);
  }
});

document.addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.target;
  const { id } = form.dataset;
  const data = new FormData(form);
  const included = data.getAll('include').map(Number);
  data.delete('include');
  for (const [name, value] of data.entries()) {
    if (form.dataset.form === 'result' && name === 'due' && !value) continue;
    if (['taskPlanned', 'taskDetail', 'initiative', 'taskAfter'].includes(name) && !value) continue;
    if (!value.trim()) {
      const input = form.elements.namedItem(name);
      input.setCustomValidity('Enter more than spaces.');
      input.reportValidity();
      return;
    }
    data.set(name, value.trim());
  }
  const kind = form.dataset.form;
  const rendered = kind === 'link' ? queue.project : null;
  const rowIndex = kind === 'link' ? [...main.querySelectorAll('.review form')].indexOf(form) : -1;
  const active = app.active;
  const cutoff = threshold();
  let destination = ['record', 'plan', 'result'].includes(kind) ? 'decisions' : kind === 'note' ? 'inbox' :
    kind === 'theme' ? 'backlog' : view;
  let message;
  let nextSelection = selected;
  if (kind === 'task' && (view === 'portfolio' || view === 'meetings')) destination = location.hash.slice(1);
  const saved = await save((project, previous, state) => {
    if (kind === 'task') {
      const task = saveTask(project, previous, id ? Number(id) : null, data);
      if (view === 'decisions' && task.decision) destination = decisionAnchor(task.decision);
      message = id ? 'Task updated.' : 'Task added to Today.';
      if (task.completed) message = 'Task saved in Today → Done.';
    } else if (kind === 'theme') {
      requireCurrent(previous, project);
      requireCurrent(cutoff, state[cutoffKey()]);
      if (!included.length) throw new DeskError('Choose at least one note.');
      nextSelection = data.get('destination');
    }
    if (kind === 'idea' || (kind === 'theme' && nextSelection === 'new')) {
      const title = data.get('title');
      if (project.ideas.some(item => item.id !== id && item.title.toLowerCase() === title.toLowerCase())) {
        throw new DeskError('That idea already exists.');
      }
      const inputs = { title, days: Number(data.get('days')), impact: Number(data.get('impact')), measure: data.get('measure') };
      if (id) {
        const item = project.ideas.find(idea => idea.id === id);
        requireCurrent(previous.ideas.find(idea => idea.id === id), item);
        Object.assign(item, inputs);
      } else {
        nextSelection = 'idea-' + Workspace.nextId(project);
        project.ideas.push({ id: nextSelection, ...inputs });
      }
      message = id ? 'Inputs saved.' : 'Idea added. Link feedback in the inbox.';
    }
    if (kind === 'theme') {
      const predict = Insights.reviewer(previous.notes);
      for (const noteId of included) {
        const note = project.notes.find(row => row.id === noteId);
        if (!note || !Insights.pending(note)) throw new DeskError('These notes have changed. Review the group again.');
        Insights.route(note, nextSelection, predict(note.text, cutoff), cutoff);
      }
      message = count(included.length, 'note') + ' linked. Review your estimates.';
    } else if (kind === 'note') {
      const inputs = Object.fromEntries(data);
      if (id) {
        const note = project.notes.find(item => item.id === Number(id));
        requireCurrent(previous.notes.find(item => item.id === Number(id)), note);
        if (Object.entries(inputs).some(([key, value]) => note[key] !== value)) {
          Object.assign(note, inputs, { idea: null, parked: false });
          delete note.reviews;
          message = 'Note updated. Review it in Pending.';
        }
      } else {
        Workspace.addNotes(project, [inputs]);
        message = 'Note added for review.';
      }
    } else if (kind === 'link') {
      const note = project.notes.find(note => note.id === Number(id));
      requireCurrent(rendered.notes.find(note => note.id === Number(id)), note);
      const target = data.get('target');
      const idea = project.ideas.find(idea => idea.id === target);
      requireCurrent(rendered.ideas.find(idea => idea.id === target), idea);
      const match = Insights.pending(note) ? Insights.reviewer(rendered.notes)(note.text, cutoff) : null;
      Insights.route(note, target, match, cutoff);
      nextSelection = note.idea;
      message = idea ? 'Linked to ' + idea.title : note.parked ? 'Note set aside.' : 'Returned to the inbox.';
    } else if (kind === 'record') {
      requireRankingInputs(previous, project);
      nextSelection = id;
      const item = Workspace.addDecision(project, id, form.dataset.mode, data.get('call'), data.get('reason'));
      if (data.get('initiative')) Workspace.assignDecision(project, item, checkedInitiative(project, previous, data.get('initiative')));
      if (data.has('target')) item.plan = makePlan(data);
      if (data.has('taskTitle')) saveTask(project, previous, null, data, item);
      message = data.has('taskTitle') ? 'Decision saved. Task added to Today.' : 'Decision recorded.';
    } else if (kind === 'plan' || kind === 'result') {
      const item = currentDecision(previous, project, id);
      if (item.uid) destination = decisionAnchor(item.uid);
      if (!item.plan) item.plan = makePlan(data);
      else {
        item.plan.phase = data.get('phase');
        Workspace.setReviewDate(project, item, data.get('due') || null);
        if (kind === 'result') {
          const now = new Date();
          item.plan.results.push({ date: FollowUp.currentDate(now), at: now.toISOString(), actual: Number(data.get('actual')), phase: item.plan.phase,
            action: data.get('action'), lesson: data.get('lesson') });
        } else item.plan.owner = data.get('owner');
      }
      message = kind === 'plan' ? 'Review scheduled on Today.' : 'Outcome recorded. Original decision preserved.';
    }
  });
  if (!saved) return;
  if ((kind === 'task' && !id) || (kind === 'record' && data.has('taskTitle'))) {
    resetTaskFilters();
    taskView = data.get('taskStatus') === 'Done' ? 'done' : 'open';
  }
  if (kind === 'link') {
    if (view === 'inbox' && !modal.open && app.active === active) {
      selected = nextSelection;
      flash(message);
      const routes = main.querySelectorAll('.review select');
      (routes[rowIndex] || routes[routes.length - 1] || $('.toggle [aria-pressed=true]'))?.focus();
    }
    return;
  }
  if (kind === 'note' && message) returnToPending(Number(id));
  selected = nextSelection;
  if (message) flash(message);
  modal.close();
  go(destination);
  if (kind === 'note' && id) main.querySelector(`.review form[data-id="${Number(id)}"] select`)?.focus();
});

function focusPage() {
  if (modal.open) return;
  const item = view === 'decisions' && document.getElementById(location.hash.slice(1));
  if (item) {
    item.focus({ preventScroll: true });
    item.scrollIntoView({ block: 'start' });
  } else {
    main.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}

window.addEventListener('hashchange', () => {
  switchVersion++;
  if (modal.open) modal.close();
  render();
  focusPage();
});

function editingDesk() {
  const field = document.activeElement;
  return modal.open || field.matches('textarea, [contenteditable], input, select') &&
    !field.closest('.task-filters, .search-tools, #outcome, #first-only');
}

async function runRoutine(today) {
  const desk = app.active;
  let changes;
  writing++;
  try {
    await store.write((state, skip) => {
      if (editingDesk() || document.hidden || writing !== 1 || app.active !== desk || today !== FollowUp.currentDate()) return skip;
      changes = Routine.run(state[desk], today);
      if (!changes) return skip;
    });
    if (changes && desk === app.active && !modal.open) {
      const updates = [changes.created.length && 'Added ' + count(changes.created.length, 'repeat task'),
        changes.added.length && 'Planned ' + count(changes.added.length, 'task') + ' for today'].filter(Boolean);
      if (updates.length) flash(updates.join(' · ') + '.');
      storageStatus.textContent = store.alertError ? 'Saved · Background checks could not refresh. Check Reminders.' : storageLabel;
    }
  } catch {
    if (desk === app.active) storageStatus.textContent = 'Could not save daily updates. Check browser storage. Will retry on return.';
  } finally {
    writing--;
    sync();
  }
}

async function refreshDay() {
  if (document.hidden) return checkReminders();
  const today = FollowUp.currentDate();
  if (!editingDesk() && !writing) {
    if (Routine.pending(board(), today)) await runRoutine(today);
    if (!editingDesk() && shownDay !== today && ['today', 'weekly', 'decisions', 'portfolio', 'meetings'].includes(view)) render();
  }
  checkReminders();
}
document.addEventListener('visibilitychange', refreshDay);
window.addEventListener('pageshow', refreshDay);
modal.addEventListener('close', refreshDay);
setInterval(refreshDay, 60_000);
render();
if (view === 'decisions' && location.hash.startsWith('#decision-')) focusPage();
resumeConnection();
