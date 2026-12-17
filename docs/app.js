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
const key = 'decision-desk:v1';
const sources = ['Interview', 'Survey', 'Support', 'Other'];

function initial() {
  return {
    active: 'sample', sample: sampleStudio(),
    own: { name: 'My desk', ideas: [], notes: [], decisions: [] },
    cutoff: 0.3, mode: 'value'
  };
}

let temporary = false;
let app = initial();
try {
  const saved = JSON.parse(localStorage.getItem(key));
  if (saved) app = saved;
  localStorage.setItem(key, JSON.stringify(app));
} catch {
  temporary = true;
}

let selected;
let filter = 'open';
let view;
let labFilter = 'all';
let toastTimer;
const board = () => app[app.active];
const inbox = () => board().notes.filter(note => !note.idea && !note.parked);
const ideaName = (id, project = board()) => project.ideas.find(idea => idea.id === id)?.title || 'No fit';
const byId = id => board().notes.find(note => note.id === Number(id));

function save() {
  if (!temporary) {
    try {
      localStorage.setItem(key, JSON.stringify(app));
    } catch {
      temporary = true;
      flash('Storage unavailable. Changes will last only until you reload.');
    }
  }
  $('#storage').textContent = temporary ? 'In memory only · Changes lost on reload' : 'Saved in this browser · No uploads';
}

function flash(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  toastTimer = setTimeout(() => { $('#toast').textContent = ''; }, 4000);
}

function show(title, content) {
  modal.innerHTML = `<div class="row">
    <h2 id="dialog-title">${title}</h2><button type="button" class="close" data-action="close" aria-label="Close">×</button>
    </div>${content}`;
  modal.showModal();
  modal.querySelector('input:not([type=hidden]), textarea, select')?.focus();
}

function intro(title, details, actions = '') {
  const context = view === 'evaluation' ? 'Kiln Club / Fixed fictional benchmark'
    : app.active === 'sample' ? 'Kiln Club / Fictional studio' : 'My desk / Local workspace';
  return `<div class="intro row"><div>
    <div class="eyebrow">${context}</div><h1>${title}</h1><p>${details}</p></div>
    <div class="actions">${actions}</div></div>`;
}

function empty(title, detail, action = '') {
  return `<div class="empty"><h2>${title}</h2><p>${detail}</p>${action}</div>`;
}

const addNote = '<button class="primary" data-action="note">+ Add feedback</button>';
const addIdea = '<button class="secondary" data-action="idea">+ New idea</button>';

function summary(ranked) {
  const idea = ranked[0];
  if (!idea?.reach) return 'Link feedback to an idea in the <a href="#inbox">inbox</a> to start ranking.';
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
    addIdea + addNote);
  if (!ranked.length) return head + empty('Start with a product bet',
    'Use New idea to add two options. Estimate the impact and effort, then add feedback and confirm the links in the inbox.');
  let index = ranked.findIndex(row => row.id === selected);
  if (index < 0) index = 0;
  selected = ranked[index].id;
  const valueMode = app.mode === 'value';
  return head + `<div class="spread">
    <section class="ranking">
      <div class="row tools"><h2>Priorities</h2>
        <div class="toggle" role="group" aria-label="Rank by">
          <button data-action="mode" data-id="value" aria-pressed="${valueMode}">Value / day</button>
          <button data-action="mode" data-id="reach" aria-pressed="${!valueMode}">Reach</button>
        </div>
      </div>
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
    </section>
    <section id="evidence" tabindex="-1" aria-label="Selected idea">${detail(ranked[index], index)}</section>
  </div>`;
}

function choice(id, name, current) {
  return `<option value="${esc(id)}" ${id === current ? 'selected' : ''}>${esc(name)}</option>`;
}

function reviewCard(note, predict) {
  const match = predict(note.text);
  const suggested = Desk.suggest(match, app.cutoff);
  const previous = note.parked ? 'park' : note.idea;
  const status = note.idea ? `Linked to ${esc(ideaName(note.idea))}` : note.parked ? 'Set aside' :
    suggested ? `Suggested: <b>${esc(ideaName(suggested))}</b>` : 'No suggestion · Review manually';
  const explain = previous ? '' : match.note ?
    `<details><summary>Why? ${pct(match.score)} similarity</summary>
      <p>Closest: ${esc(ideaName(match.note.idea))}. Shared words: ${esc(match.shared.join(', '))}.
      ${suggested ? '' : 'Below the cutoff.'}</p>${quote(match.note)}</details>` :
    '<p class="caption">No words in common with a linked note.</p>';
  return `<article class="review">
    <div>${quote(note)}<div class="status">${status}</div>${explain}</div>
    <form data-form="link" data-id="${note.id}">
      <label>Route note ${note.id}
        <select name="target" required>
          ${choice('', 'Choose an idea…', null)}
          ${board().ideas.map(i => choice(i.id, i.title, previous || suggested)).join('')}
          ${choice('park', 'Set aside · no fit', previous)}
          ${previous ? choice('open', 'Return to inbox', previous) : ''}
        </select>
      </label><button class="secondary">${previous ? 'Update' : 'Confirm'}</button>
    </form>
  </article>`;
}

function review() {
  const groups = [
    ['open', 'Pending', inbox()],
    ['linked', 'Linked', board().notes.filter(note => note.idea)],
    ['park', 'Set aside', board().notes.filter(note => note.parked)]
  ];
  const rows = groups.find(group => group[0] === filter)[2];
  const predict = Desk.train(board().notes);
  return intro('Feedback inbox', 'Only confirmed links count toward priority. The classifier learns from those links.',
    addIdea + addNote) +
    `<section class="paper">
      <div class="row tools">
        <div class="toggle" role="group" aria-label="Show notes">${groups.map(([id, text, list]) =>
          `<button data-action="filter" data-id="${id}" aria-pressed="${filter === id}">${text} ${list.length}</button>`).join('')}</div>
        <a href="#evaluation">Similarity cutoff: ${pct(app.cutoff)} →</a>
      </div>
      ${rows.length ? rows.map(note => reviewCard(note, predict)).join('') :
        empty(filter === 'open' ? 'No notes waiting' : 'No notes here yet',
          'Review a new comment or revisit your priorities.', '<a href="#backlog">See backlog →</a>')}
    </section>`;
}

const benchmark = Desk.train(demo.notes);

function laboratory() {
  return intro('When should the model stay quiet?',
    'A nearest-neighbor classifier trained on 22 fictional notes. These 18 labeled examples never enter training.') +
    `<section class="paper lab">
      <div class="cutoff">
        <div class="row"><label for="cutoff">Minimum similarity</label><output for="cutoff" id="cutoff-label"></output></div>
        <input type="range" id="cutoff" min="0" max="100" step="1" value="${Math.round(100 * app.cutoff)}">
        <div class="row caption"><span>Suggest more</span><span>Review more</span></div>
        <p>Try 30% and 35%. This changes the cutoff in both inboxes. It never changes a confirmed link.</p>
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

function evaluateLab() {
  const result = Desk.evaluate(benchmark, cases, app.cutoff);
  const { rows, offered, correct, wrong, held, precision, coverage } = result;
  $('#cutoff-label').textContent = pct(app.cutoff);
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
        <span>${esc(text)}</span><small>${pct(match.score)} match</small></summary>
      <div><p><b>Expected:</b> ${esc(ideaName(expected, demo))} · <b>Suggested:</b> ${idea ? esc(ideaName(idea, demo)) : 'None'}</p>
      ${match.note ? `<p>Nearest example: ${esc(ideaName(match.note.idea, demo))} · Shared words: ${esc(match.shared.join(', '))}</p>${quote(match.note)}` :
        '<p>No shared words after common words were removed.</p>'}</div>
    </details>`).join('') || empty('No matching cases', 'Change the filter or move the similarity cutoff.');
}

function decisions() {
  return intro('Decision log', 'Each entry keeps the evidence, estimates and next measure from the moment you made the call.') +
    (board().decisions.map((item, i) => `<article class="paper logged">
      <div class="row"><span class="eyebrow">${item.date.slice(0, 10)} UTC / ${esc(item.call)}</span>
        <button class="link" data-action="download" data-id="${i}">Download brief ↓</button></div>
      <h2>${esc(item.title)}</h2><p>${esc(item.reason)}</p>
      <p><b>Measure next:</b> ${esc(item.measure)}</p>
      <p class="caption">Rank ${item.rank} · ${Desk.formula(item)} = ${score(item.score)}</p>
      ${item.alternative ? `<p class="caption">Best other option: ${esc(item.alternative.title)} (${score(item.alternative.score)})</p>` : ''}
      <details><summary>${count(item.evidence.length, 'source note')}</summary>${item.evidence.map(quote).join('')}</details>
    </article>`).join('') || empty('No decisions recorded',
      'Pick an idea in the backlog, then record what you chose and why.', '<a href="#backlog">Open backlog →</a>'));
}

function render() {
  const pages = { backlog, inbox: review, evaluation: laboratory, decisions };
  const hash = location.hash.slice(1);
  view = Object.hasOwn(pages, hash) ? hash : 'backlog';
  document.querySelectorAll('nav a').forEach(link => {
    if (link.hash === '#' + view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  $('#pending').textContent = inbox().length || '';
  $('#workspace').textContent = board().name + ' ▾';
  main.innerHTML = pages[view]();
  if (view === 'evaluation') evaluateLab();
}

function workspaceDialog() {
  const sample = app.active === 'sample';
  show('Choose a workspace', `<p>Kiln Club is a fictional example. My desk starts empty. Your notes and decisions stay separate in this browser.</p>
    <p>Do not enter sensitive material. Local storage is not encrypted by this app. The model lab always uses the fixed example.</p>
    <div class="actions"><button data-action="switch" class="primary">${sample ? 'Open my desk' : 'Open Kiln Club'}</button>
    <button data-action="reset" class="secondary">${sample ? 'Reset sample' : 'Clear my desk'}</button></div>`);
}

function ideaDialog(id) {
  const idea = board().ideas.find(item => item.id === id);
  show(idea ? 'Edit inputs' : 'New idea', `<form data-form="idea" data-id="${esc(id || '')}">
    <label>What would you build?<input name="title" required maxlength="72" value="${esc(idea?.title || '')}" placeholder="e.g. Offer a makeup class"></label>
    <div class="fields"><label>Impact<select name="impact">${['Convenience', 'Friction removed', 'Blocker removed']
      .map((label, i) => choice(i + 1, `${i + 1} · ${label}`, idea?.impact || 2)).join('')}</select></label>
    <label>Effort in days<input type="number" name="days" required min="1" max="365" step="1" value="${idea?.days || 2}"></label></div>
    <label>How will you know it worked?<textarea name="measure" maxlength="180" required placeholder="An outcome to measure, not a promised result">${esc(idea?.measure || '')}</textarea></label>
    <button class="primary">${idea ? 'Save inputs' : 'Add idea'}</button></form>`);
}

function feedbackDialog() {
  show('Add feedback', `<form data-form="note">
    <label>Member ID<input name="person" placeholder="e.g. M20" maxlength="24" required></label>
    <p class="hint">Use the same anonymous ID for follow-ups from one member.</p>
    <label>Source<select name="source">${sources.map(name => choice(name, name)).join('')}</select></label>
    <label>What did they say?<textarea name="text" required maxlength="600" rows="4"></textarea></label>
    <button class="primary">Send to inbox</button></form>`);
}

function recordDialog() {
  const idea = board().ideas.find(item => item.id === selected);
  show('Record decision', `<p>${esc(idea.title)}</p>
    <form data-form="record">
      <label>Decision<select name="call"><option>Build</option><option>Explore</option><option>Defer</option><option>Decline</option></select></label>
      <label>Why this over the alternatives?<textarea name="reason" maxlength="500" rows="4" required></textarea></label>
      <p class="hint">Saves the score, outcome measure and linked quotes as they are now. The ranking stays editable.</p>
      <button class="primary">Save decision</button>
    </form>`);
}

function quote(note) {
  return `<blockquote><p>“${esc(note.text)}”</p>
    <div class="caption">${esc(note.person)} · ${esc(note.source)} · Note ${note.id}</div></blockquote>`;
}

function detail(idea, index) {
  return `<div class="feature">
    <div class="row"><span class="eyebrow">Rank ${String(index + 1).padStart(2, '0')} / ${app.mode === 'value' ? 'Value per day' : 'Reach'}</span>
      <button class="link" data-action="idea" data-id="${esc(idea.id)}">Edit inputs</button></div>
    <h2>${esc(idea.title)}</h2>
    <p class="math">${Desk.formula({ ...idea, mode: app.mode })} = <b>${score(idea.score)}</b></p>
    <h3>Measure next</h3><p>${esc(idea.measure)}</p>
    <button class="accent" data-action="record" ${idea.reach ? '' : 'disabled'}>Record decision →</button>
  </div>
  <div class="quotes">
    <div class="row"><h3>Evidence</h3><span class="caption">${count(idea.evidence.length, 'note')} · ${count(idea.reach, 'member')}</span></div>
    ${idea.reach ? idea.evidence.slice(0, 2).map(quote).join('') : '<p>Link a note before recording a decision. <a href="#inbox">Open inbox</a></p>'}
    ${idea.evidence.length > 2 ? `<details><summary>Show ${idea.evidence.length - 2} more</summary>${idea.evidence.slice(2).map(quote).join('')}</details>` : ''}
  </div>`;
}

function download(item) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([Desk.brief(item)], { type: 'text/markdown' }));
  a.download = 'decision-' + item.date.replace(/\D/g, '') + '.md';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function go(page) {
  if (location.hash !== '#' + page) location.hash = page;
  else {
    render();
    main.focus();
  }
}

function switchBoard(name) {
  app.active = name;
  selected = undefined;
  filter = 'open';
  modal.close();
  save();
  go('backlog');
}

function act(action, id) {
  switch (action) {
    case 'close': modal.close(); break;
    case 'workspace': workspaceDialog(); break;
    case 'switch': switchBoard(app.active === 'sample' ? 'own' : 'sample'); break;
    case 'reset':
      show('Discard changes?', `<p>This replaces the notes, ideas and decisions in ${esc(board().name)} only. You cannot undo it.</p>
        <div class="actions"><button class="secondary" data-action="close">Cancel</button>
        <button class="primary" data-action="discard">Discard changes</button></div>`);
      break;
    case 'discard':
      app[app.active] = initial()[app.active];
      switchBoard(app.active);
      break;
    case 'idea': ideaDialog(id); break;
    case 'note': feedbackDialog(); break;
    case 'record': recordDialog(); break;
    case 'download': download(board().decisions[Number(id)]); break;
    case 'select':
      selected = id;
      render();
      if (matchMedia('(max-width: 820px)').matches) $('#evidence').focus();
      else $('.ranks [aria-pressed=true]').focus({ preventScroll: true });
      break;
    case 'mode':
      app.mode = id;
      selected = undefined;
      save();
      render();
      $('.toggle [aria-pressed=true]').focus({ preventScroll: true });
      break;
    case 'filter':
      filter = id;
      render();
      $('.toggle [aria-pressed=true]').focus({ preventScroll: true });
      break;
    case 'about':
      show('How the desk works', `<p>Start with Kiln Club, a fictional pottery studio. Or switch to My desk for a blank workspace.</p>
        <h3>Rank ideas</h3>
        <p>Reach counts distinct member IDs per idea. Value per day multiplies reach by estimated impact (1 to 3), then divides by estimated work days. Ties favor reach, then less effort, then ID.</p>
        <p>These are points, not revenue or forecasts. One repeated request counts once. Different ideas can help the same member.</p>
        <h3>Review the evidence</h3>
        <p>Use the inbox to confirm, reassign or set aside each suggestion. Change the cutoff in Model lab. A saved decision records the evidence even if you move it later.</p>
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

document.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (button) act(button.dataset.action, button.dataset.id);
});

document.addEventListener('input', event => {
  if (event.target.id === 'cutoff') {
    app.cutoff = Number(event.target.value) / 100;
    evaluateLab();
  } else if (event.target.form) event.target.setCustomValidity('');
});

document.addEventListener('change', event => {
  if (event.target.id === 'cutoff') save();
  if (event.target.id === 'outcome') {
    labFilter = event.target.value;
    evaluateLab();
  }
});

document.addEventListener('submit', event => {
  event.preventDefault();
  const form = event.target;
  const { id } = form.dataset;
  const data = new FormData(form);
  for (const [name, value] of data.entries()) {
    if (!value.trim()) {
      const input = form.elements.namedItem(name);
      input.setCustomValidity('Enter more than spaces.');
      input.reportValidity();
      return;
    }
    data.set(name, value.trim());
  }
  const project = board();
  let destination = view;
  switch (form.dataset.form) {
    case 'idea': {
      const title = data.get('title');
      if (project.ideas.some(item => item.id !== id && item.title.toLowerCase() === title.toLowerCase())) {
        const input = form.elements.namedItem('title');
        input.setCustomValidity('That idea already exists.');
        input.reportValidity();
        return;
      }
      const inputs = { title, days: Number(data.get('days')), impact: Number(data.get('impact')), measure: data.get('measure') };
      selected = id || 'idea-' + (project.ideas.length + 1);
      if (id) Object.assign(project.ideas.find(idea => idea.id === id), inputs);
      else project.ideas.push({ id: selected, ...inputs });
      flash(id ? 'Inputs saved.' : 'Idea added. Link feedback in the inbox.');
      break;
    }
    case 'note': {
      const id = project.notes.reduce((n, note) => Math.max(n, note.id), 0) + 1;
      project.notes.unshift({ id, ...Object.fromEntries(data), idea: null });
      filter = 'open';
      destination = 'inbox';
      break;
    }
    case 'link': {
      const note = byId(id);
      const target = data.get('target');
      note.parked = target === 'park';
      note.idea = project.ideas.find(idea => idea.id === target)?.id || null;
      selected = note.idea;
      flash(note.idea ? 'Linked to ' + ideaName(note.idea) : note.parked ? 'Note set aside.' : 'Returned to the inbox.');
      break;
    }
    case 'record':
      project.decisions.unshift(Desk.record(project, selected, app.mode, data.get('call'), data.get('reason'), app.active === 'sample'));
      destination = 'decisions';
      break;
  }
  if (modal.open) modal.close();
  save();
  go(destination);
});

window.addEventListener('hashchange', () => {
  if (modal.open) modal.close();
  render();
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
});

save();
render();
