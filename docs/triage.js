'use strict';

const defaultMeasure = 'Share of affected members who report the issue is resolved';

function themeStrip() {
  const pending = inbox();
  if (!pending.length) return '';
  const { groups, passes, unmatched, examined } = Insights.discover(pending);
  if (!groups.length && board().ideas.length) return '';
  const extra = pending.length > examined ? ` Showing the newest ${examined} pending notes.` : '';
  return `<section class="paper themes">
    <div class="row tools"><h2>${groups.length ? count(groups.length, 'possible theme') : 'Start with a quote'}</h2>
      ${groups.length ? '<button class="link" data-action="discover">Browse individual themes →</button>' : ''}</div>
    <p class="note">${groups.length ?
      `Shared terms, not confirmed labels. ${unmatched} ungrouped. Review a group before it counts.` :
      'No strong group yet. Pick a note below to draft your first idea.'}${extra}</p>
    <div class="actions">${groups.slice(0, 4).map((group, i) =>
      `<button class="secondary" data-action="theme" data-id="${i}">${esc(group.title || 'Shared: ' + group.topic)} · ${group.notes.length}</button>`).join('')}
      ${!groups.length ? `<button class="secondary" data-action="from-note" data-id="${pending[0].id}">Create from note ${pending[0].id} →</button>` : ''}</div>
    ${passes ? `<details><summary>How these groups were found</summary>
      <p>Scanned ${count(examined, 'pending note')} in ${passes === 1 ? 'one pass' : 'two passes'}. Each group needs at least two notes with a shared term.
      A second pass tries weaker matches on leftovers only. Unmatched notes stay pending.</p></details>` : ''}
  </section>`;
}

function discoverDialog() {
  const search = Insights.discover(inbox());
  show('Discover themes', `<p>Review the source notes. Accept a group as a new idea or link it to an existing one.</p>
    <div class="theme-list">${search.groups.map((group, index) =>
      `<button class="secondary" data-action="theme" data-id="${index}">${esc(group.title || 'Shared: ' + group.topic)} · ${count(group.notes.length, 'note')} →</button>`).join('')}</div>
    <p class="note">${search.examined} checked · ${search.unmatched} ungrouped. ${search.groups.length ? 'Unmatched' : 'Individual'} notes can become ideas too.</p>
    <button class="link" data-action="open-inbox">Review individual notes →</button>`);
}

function themeDialog(index, noteId) {
  const group = noteId ? { notes: inbox().filter(note => note.id === noteId) } : Insights.discover(inbox()).groups[index];
  const title = group.title ?? Insights.draftTitle(group.notes[0].text);
  const used = board().ideas.find(idea => idea.title.toLowerCase() === title.toLowerCase());
  show(noteId ? 'From quote to idea' : 'Review theme', `<p>${group.shared ?
    'Shared terms: <b>' + esc(group.shared.join(', ')) + '</b>. Select only notes that express the same need.' :
    'Edit the draft before confirming. No other notes will be linked.'}</p>
    <form data-form="theme">
      <div class="checklist">${group.notes.map(n => `<label class="check"><input type="checkbox" name="include" value="${n.id}" checked>
        <span><b>${esc(n.person)} · Note ${n.id}</b><br>${esc(n.text)}</span></label>`).join('')}</div>
      <label>Link to<select name="destination">
        ${choice('new', 'Create a new idea')}${board().ideas.map(i => choice(i.id, i.title, used?.id)).join('')}
      </select></label>
      <fieldset id="draft-idea">
        <legend>Editable estimate · not inferred from demand</legend>
        <label>Idea<input name="title" value="${esc(title)}" placeholder="Name the request in the selected quotes" maxlength="72" required></label>
        <div class="fields">
          <label>Impact<select name="impact">${['Convenience', 'Friction removed', 'Blocker removed'].map((name, i) => choice(i + 1, (i + 1) + ' · ' + name, 2)).join('')}</select></label>
          <label>Effort in days<input name="days" type="number" min="1" max="365" step="1" value="2" required></label>
        </div>
        <label>Measure next<textarea name="measure" maxlength="180" rows="2" required>${defaultMeasure}</textarea></label>
      </fieldset>
      <button class="primary" id="accept-theme">Confirm links</button>
    </form>`);
  const destination = modal.querySelector('[name=destination]');
  const update = () => {
    const create = destination.value === 'new';
    const total = modal.querySelectorAll('[name=include]:checked').length;
    $('#draft-idea').disabled = $('#draft-idea').hidden = !create;
    $('#accept-theme').textContent = (create ? 'Create idea and link ' : 'Link ') + count(total, 'note');
    $('#accept-theme').disabled = total === 0;
  };
  modal.querySelector('form').onchange = update;
  update();
}

function historyFor(note) {
  if (!note.reviews?.length) return '';
  const label = id => id === 'open' ? 'Pending' : id === 'park' ? 'No fit' :
    board().ideas.find(item => item.id === id)?.title || 'Removed idea';
  return `<details><summary>Review history · ${note.reviews.length}</summary>${note.reviews.slice().reverse().map(r =>
    `<p>${r.at.slice(0, 10)} · ${r.from === 'open' ?
      r.candidate && r.score >= r.cutoff ? 'Suggested ' + esc(label(r.candidate)) : 'No suggestion' :
      esc(label(r.from))} → ${esc(label(r.target))}</p>`).join('')}</details>`;
}

const notePageSize = 15;

function returnToPending(id) {
  filter = 'open';
  if (!queue) return;
  if (queue.filter !== filter) {
    queue.edits.clear();
    queue.picks.clear();
    queue.filter = filter;
    queue.query = queue.source = '';
  }
  const rows = inbox();
  let position = id ? Insights.search(rows, board().ideas, queue.query, queue.source).findIndex(n => n.id === id) : -1;
  if (position < 0) {
    queue.query = queue.source = '';
    position = id ? rows.findIndex(n => n.id === id) : 0;
  }
  queue.page = Math.floor(position / notePageSize);
}

// Keep drafts by note ID, not by position in the current page of cards.
function prepareQueue(rows, linked) {
  if (queue?.filter !== filter || queue.project.name !== board().name) {
    queue = { filter, page: 0, query: '', source: '', edits: new Map(), picks: new Set() };
  } else if (queue.edits.size || queue.picks.size) {
    const before = new Map(queue.rows.map(n => [n.id, n]));
    const current = new Map(rows.map(n => [n.id, n]));
    const targets = new Set(['', 'park', 'open', ...board().ideas.map(i => i.id)]);
    for (const id of new Set([...queue.edits.keys(), ...queue.picks])) {
      if (JSON.stringify(before.get(id)) !== JSON.stringify(current.get(id)) ||
          (queue.edits.has(id) && !targets.has(queue.edits.get(id)))) {
        queue.edits.delete(id);
        queue.picks.delete(id);
      }
    }
  }
  Object.assign(queue, { rows, project: board(), linked, predict: filter === 'open' ? Insights.reviewer(board().notes) : null });
}

function searchQueue() {
  queue.query = $('#find-note').value;
  queue.source = $('#note-source').value;
  queue.page = 0;
  queue.picks.clear();
  renderQueue();
}

function renderQueue() {
  const { rows, project, query, source, predict, linked } = queue;
  const matches = queue.matches = Insights.search(rows, project.ideas, query, source);
  const total = matches.length;
  queue.page = Math.max(0, Math.min(queue.page, Math.ceil(total / notePageSize) - 1));
  const start = queue.page * notePageSize;
  const end = Math.min(start + notePageSize, total);
  $('#note-range').textContent = !rows.length ? '' : (total ? (start + 1) + '–' + end + ' of ' : '') + count(total, 'note');
  $('#page-controls').innerHTML = total <= notePageSize ? '' : pageButtons(start, end, total);
  const results = $('#note-results');
  if (!total) {
    results.innerHTML = rows.length ? empty('No matching notes', 'Change the search words or clear the filters.') :
      empty(filter === 'open' ? 'No notes waiting' : 'No notes here yet',
        'Review a new comment or revisit your priorities.', '<a href="#backlog">See backlog →</a>');
    return;
  }
  results.innerHTML = (filter === 'open' ? `<div class="row tools batch-tools">
    <label class="check"><input id="select-all" type="checkbox">Select all ${total} ${query || source ? 'matching' : 'pending'}</label>
    <span class="caption" id="batch-count" role="status"></span>
    <div class="actions"><button class="secondary" data-action="batch-review" id="review-batch">Review selected</button>
      <button class="primary" data-action="group-review" id="review-groups">Review groups</button></div>
  </div>` : '') + matches.slice(start, end).map(note => reviewCard(note, predict, linked)).join('') +
    (total > notePageSize ? `<div class="actions page-end">${pageButtons(start, end, total)}</div>` : '');
  if (filter === 'open') selectBatch();
}

function pageButtons(start, end, total) {
  return `<button class="link" data-action="note-page" data-id="-1" ${start ? '' : 'disabled'}>← Previous</button>
    <button class="link" data-action="note-page" data-id="1" ${end === total ? 'disabled' : ''}>Next →</button>`;
}

function selectBatch() {
  const picked = queue.picks.size;
  $('#batch-count').textContent = picked + ' selected' + (picked ? ' · Filtering clears selection' : '');
  $('#review-batch').disabled = !picked;
  $('#review-groups').textContent = picked ? 'Group selected' : 'Review groups';
  $('#select-all').checked = picked === queue.matches.length;
  $('#select-all').indeterminate = picked > 0 && picked < queue.matches.length;
}

function groupReviewDialog() {
  const project = queue.project;
  const cutoff = threshold();
  const selectedRows = queue.picks.size ? queue.matches.filter(n => queue.picks.has(n.id)) : queue.matches;
  const rows = selectedRows.slice(0, Workspace.batchLimit);
  if (!rows.length) return;
  const { groups, matches } = Insights.reviewGroups(project, rows, queue.edits, cutoff);
  const options = project.ideas.map(i => choice(i.id, i.title)).join('');
  const groupRow = (group, i) => {
    const { notes, why, suggestion, title, subset } = group;
    const texts = group.summary ? [group.summary] : [...new Set(notes.filter(n => !subset?.ids.has(n.id)).map(n => n.text))];
    const draft = title ?? (texts.length === 1 ? Insights.draftTitle(notes[0].text) : '');
    const people = new Set(notes.map(n => n.person.trim().toLowerCase()));
    return `<section class="route-group" data-group="${i}">
      <div class="route-copy">
        <span class="caption">${esc(why)} · ${count(people.size, 'member')}</span>
        ${subset ? `<p><b>${subset.ids.size} match:</b> ${esc(subset.text)}</p>` : ''}
        ${texts.map(t => `<p>${subset ? '<b class="danger">Differs:</b> ' : ''}${esc(t)}</p>`).join('')}
        <details><summary><span class="group-size"></span> · inspect or exclude</summary>
          ${notes.map(n => `<label class="check"><input type="checkbox" value="${n.id}" checked>
            <span><b>${esc(n.person)} · ${n.source} · #${n.id}</b><br>${esc(n.text)}</span></label>`).join('')}
        </details>
      </div>
      <div class="route-edit">
        <label><select aria-label="Destination for group ${i+1}">
          ${choice('', 'Keep pending')}${choice('new', 'Create idea')}${options}${choice('park', 'Set aside')}
        </select></label>
        ${suggestion && !group.target ? `<button type="button" class="link" data-suggestion="${esc(suggestion)}">Use suggestion: ${esc(ideaName(suggestion, project))}</button>` : ''}
        ${subset ? `<button type="button" class="link" data-matches>Draft from ${subset.ids.size} matches only</button>` : ''}
        <fieldset hidden disabled>
          <details ${draft ? '' : 'open'}><summary>Edit idea &amp; estimates</summary>
            <label>Idea title<input name="title" required maxlength="72" value="${esc(draft)}"></label>
            <div class="fields"><label>Impact<select name="impact">${[1,2,3].map(n => choice(n,n,2)).join('')}</select></label>
            <label>Days<input name="days" type="number" min="1" max="365" step="1" value="2" required></label></div>
            <label>Measure<textarea name="measure" maxlength="180" rows="2" required>${defaultMeasure}</textarea></label>
          </details>
        </fieldset>
      </div>
    </section>`;
  };
  // Every proposed change is visible up front. Page in only the groups that will stay pending.
  const first = Math.max(notePageSize, groups.filter(g => g.target || g.subset).length);
  show('Review groups', `<div class="batch-sheet">
    <p>${selectedRows.length > rows.length ? 'First ' + rows.length + ' of ' + selectedRows.length : rows.length} ${queue.picks.size ? 'selected' : 'matching'} ${selectedRows.length === 1 ? 'note' : 'notes'} · ${count(groups.length, 'group')}. Inspect a group for the original quotes.</p>
    <p class="note">Review drafts before confirming. New ideas start at impact 2 and 2 days.</p>
    <div class="sheet-list" tabindex="0" aria-label="Proposed routes">
      ${groups.slice(0, first).map(groupRow).join('')}
      <button class="link" id="more-groups" hidden></button>
    </div>
    <div class="sheet-end row tools"><p id="route-summary" role="status"></p>
      <div class="actions"><button class="secondary" data-action="close">Cancel</button>
      <button class="primary" id="save-groups">Confirm routes</button></div></div>
  </div>`);
  function bindRoute(block) {
    const i = Number(block.dataset.group);
    const select = block.querySelector('select');
    const fields = block.querySelector('fieldset');
    const title = fields.elements.namedItem('title');
    title.oninput = () => {
      const name = title.value.trim();
      select.options[1].textContent = name ? 'New: ' + name : 'Create idea…';
    };
    title.oninput();
    select.value = groups[i].target;
    const use = block.querySelector('[data-suggestion]');
    if (use) use.onclick = () => { select.value = use.dataset.suggestion; update(); };
    const boxes = [...block.querySelectorAll('[type=checkbox]')];
    const matching = block.querySelector('[data-matches]');
    if (matching) matching.onclick = () => {
      for (const box of boxes) box.checked = groups[i].subset.ids.has(Number(box.value));
      select.value = 'new';
      update();
      select.focus({ preventScroll: true });
    };
    return { block, select, fields, boxes, matching };
  }
  const routes = [...modal.querySelectorAll('.route-group')].map(bindRoute);
  const more = $('#more-groups');
  more.onclick = () => {
    const offset = routes.length;
    for (const group of groups.slice(offset, offset + notePageSize)) {
      more.insertAdjacentHTML('beforebegin', groupRow(group, routes.length));
      routes.push(bindRoute(more.previousElementSibling));
    }
    update();
    routes[offset].select.focus();
  };
  const button = $('#save-groups');
  function update() {
    const left = groups.length - routes.length;
    more.hidden = !left;
    more.textContent = 'Show ' + count(Math.min(notePageSize, left), 'pending group') + ' · ' + left + ' remaining';
    let total = 0, created = 0;
    for (const { block, select, fields, boxes, matching } of routes) {
      const n = boxes.filter(b => b.checked).length;
      if (matching) matching.hidden = !!select.value || n !== boxes.length;
      block.querySelector('.group-size').textContent = n === boxes.length ? count(n, 'note') : n + ' of ' + count(boxes.length, 'note');
      fields.disabled = fields.hidden = select.value !== 'new' || !n;
      if (!fields.disabled) created++;
      if (select.value) total += n;
    }
    $('#route-summary').textContent = count(created, 'new idea') + ' · ' + (rows.length - total) + ' stay pending';
    button.textContent = 'Confirm ' + count(total, 'note');
    button.disabled = !total;
  }
  modal.querySelector('.sheet-list').onchange = update;
  modal.querySelector('.sheet-list').focus({ preventScroll: true });
  update();
  button.onclick = async () => {
    const changes = [];
    const used = new Set(project.ideas.map(i => i.title.trim().toLowerCase()));
    for (const { select, fields, boxes } of routes) {
      const ids = boxes.filter(b => b.checked).map(b => Number(b.value));
      if (!select.value || !ids.length) continue;
      const row = { ids, target: select.value };
      if (row.target === 'new') {
        for (const field of fields.elements) {
          if (!field.validity.valid || !field.value.trim()) {
            const details = field.closest('details');
            if (details) details.open = true;
            field.focus();
            reportError('Check the idea title, estimate and measure.');
            return;
          }
        }
        const title = fields.elements.namedItem('title');
        const name = title.value.trim().toLowerCase();
        if (used.has(name)) {
          title.closest('details').open = true;
          title.focus();
          reportError('Choose a different title or link to the existing idea: ' + title.value.trim());
          return;
        }
        used.add(name);
        row.idea = { title: title.value.trim(), measure: fields.elements.namedItem('measure').value.trim(),
          impact: Number(fields.elements.namedItem('impact').value), days: Number(fields.elements.namedItem('days').value) };
      }
      changes.push(row);
    }
    if (!changes.length) return;
    const n = changes.reduce((sum,row) => sum + row.ids.length, 0);
    await saveBatch((latest, _, state) => {
      requireReviewInputs(project, latest, cutoff, state[cutoffKey()]);
      const byId = new Map(latest.notes.map(note => [note.id, note]));
      for (const row of changes) {
        const target = row.idea ? 'idea-' + Workspace.nextId(latest) : row.target;
        if (row.idea) latest.ideas.push({ id: target, ...row.idea });
        if (target !== 'park' && !latest.ideas.some(idea => idea.id === target)) throw new DeskError('Choose a current destination.');
        for (const id of row.ids) Insights.route(byId.get(id), target, matches.get(id), cutoff);
      }
      return 'Reviewed ' + count(n, 'note') + ' · ' + count(changes.filter(r => r.idea).length, 'new idea') + '.';
    }, inbox().length === n && changes.some(row => row.target !== 'park') ? 'backlog' : 'inbox');
  };
}

function batchDialog() {
  const source = queue.project;
  const cutoff = threshold();
  const chosen = queue.matches.filter(note => queue.picks.has(note.id)).map(note => ({
    note, target: queue.edits.get(note.id) ?? queue.predict(note.text, cutoff).suggested
  }));
  if (!chosen.length) return;
  show('Review selected notes', `<p>Confirm each destination below or choose a single destination for the whole batch.</p>
    <label>Route ${count(chosen.length, 'note')}<select id="batch-destination">
      ${choice('', 'Use individual choices')}${source.ideas.map(i => choice(i.id, i.title)).join('')}${choice('park', 'Set aside · no fit')}
    </select></label>
    <ol class="preview batch" tabindex="0"></ol>
    <p id="batch-help" class="note" role="status"></p>
    <div class="actions"><button class="secondary" data-action="close">Cancel</button>
      <button class="primary" id="commit-batch">Confirm batch</button></div>`);
  const destination = $('#batch-destination');
  const targets = () => chosen.map(({ note, target }) => ({ note, target: destination.value || target }));
  const preview = () => {
    const rows = targets();
    const missing = rows.filter(row => !row.target).length;
    $('#commit-batch').disabled = missing > 0;
    $('#batch-help').textContent = missing ? 'Choose a destination for ' + count(missing, 'note') + ' before confirming.' :
      'Only these notes will change. No other suggestions will be accepted.';
    modal.querySelector('ol').innerHTML = rows.map(({ note, target }) =>
      `<li><b>${esc(note.person)} → ${!target ? 'Choose an idea' : esc(ideaName(target, source))}</b><p>${esc(note.text)}</p></li>`).join('');
  };
  destination.onchange = preview;
  preview();
  $('#commit-batch').onclick = async () => {
    const rows = targets();
    if (!await save((project, _, state) => {
      requireReviewInputs(source, project, cutoff, state[cutoffKey()]);
      const review = Insights.reviewer(source.notes);
      const byId = new Map(project.notes.map(note => [note.id, note]));
      for (const { note, target } of rows) {
        const current = byId.get(note.id);
        Insights.route(current, target, review(note.text, cutoff), cutoff);
      }
    })) return;
    modal.close();
    go('inbox');
    flash('Reviewed ' + count(rows.length, 'note') + '.');
  };
}

function labelFirstButton() {
  if (!board().notes.some(n => n.idea) || !inbox().some(n => !n.reviews)) return '';
  return '<button class="link" data-action="label-first">Check suggestions · Label first →</button>';
}

function labelFirstDialog() {
  const sample = inbox().filter(note => !note.reviews).slice(0, 5);
  const cutoff = threshold();
  show('Label first', `<p>Choose a label for ${count(sample.length, 'pending note')} before seeing the model’s suggestions. This uses the first five eligible notes at most. Nothing is saved yet.</p>
    <form id="labels">${sample.map(n => `<div>${quote(n)}
      <label>Label for note ${n.id}<select required>
        ${choice('', 'Choose a label…')}${board().ideas.map(i => choice(i.id, i.title)).join('')}${choice('park', 'No fit')}
      </select></label></div>`).join('')}
      <button class="primary">Compare with suggestions</button>
    </form>`);
  $('#labels').onsubmit = event => {
    event.preventDefault();
    event.stopPropagation();
    const labels = [...modal.querySelectorAll('select')];
    const choices = new Map(sample.map((note, i) => [note.id, labels[i].value]));
    const drafts = Insights.stageLabels(board().notes, choices, cutoff);
    const report = Insights.replay(drafts, cutoff, true);
    const results = report.rows.map(({ note, original, expected }) =>
      `<li><b>${!original ? 'Held' : original === expected ? 'Agrees' : 'Disagrees'}</b>
        <p>${esc(note.text)}</p><p>Yours: ${esc(ideaName(expected))}<br>Model: ${original ? esc(ideaName(original)) : 'No suggestion'}</p></li>`).join('');
    confirmDialog('Your labels vs the model',
      `<p>At ${pct(cutoff)}: ${report.correct} agree · ${report.wrong} disagree · ${report.held} held.</p>
        <ol class="preview" tabindex="0" aria-label="Label comparison">${results}</ol>
        <p class="note">Save your choices, not the model’s. This updates links and priority. Cancel leaves these notes pending. This check measures agreement, not accuracy.</p>`,
      'Save my labels', async () => {
        if (!await save((project, previous, state) => {
          requireReviewInputs(previous, project, cutoff, state[cutoffKey()]);
          const byId = new Map(drafts.map(note => [note.id, note]));
          project.notes = project.notes.map(note => byId.get(note.id) || note);
        })) return;
        modal.close();
        labMode = 'reviews';
        labelFirstOnly = true;
        go('evaluation');
        flash('Your labels saved. Showing all label-first checks.');
      });
  };
}

let labelFirstOnly = false;

function labSwitch() {
  return `<div class="toggle" role="group" aria-label="Evaluation data">
    <button data-action="lab-set" data-id="sample" aria-pressed="${labMode === 'sample'}">Fictional cases</button>
    <button data-action="lab-set" data-id="reviews" aria-pressed="${labMode === 'reviews'}">Desk reviews</button>
  </div>`;
}

function reviewLab() {
  const checked = board().notes.filter(n => n.reviews?.[0].labelFirst && !Insights.pending(n)).length;
  if (!checked) labelFirstOnly = false;
  return intro('Learn from your reviews',
    'Replay predictions made before review. Preview a cutoff before applying it to this desk.', labSwitch()) +
    `<section class="paper lab">
      <div class="cutoff">
        <div class="row"><label for="trial">Preview cutoff</label><output for="trial" id="trial-label"></output></div>
        <input type="range" id="trial" min="0" max="100" step="1" value="${Math.round(threshold() * 100)}">
        <div class="row caption"><span>Suggest more</span><span>Review more</span></div>
        <p>Current cutoff: ${pct(threshold())} · ${esc(board().name)} only</p>
        <button class="primary" data-action="apply-cutoff" disabled>Apply to this desk</button>
      </div>
      <div id="metrics" aria-live="polite"></div>
    </section>
    <section class="paper">
      <div class="row tools"><h2>Review replay</h2>${labelFirstButton()}</div>
      ${checked ? `<label class="check"><input id="first-only" type="checkbox" ${labelFirstOnly ? 'checked' : ''}>Label-first checks only (${checked})</label>` : ''}
      <p class="note">All reviews use your current labels. Label-first checks alone use your choices from before the reveal.
        Neither is an independent accuracy test. Starter labels, links without a prediction and pending notes are excluded.</p>
      <div id="cases"></div>
    </section>`;
}

function previewReviews(cutoff) {
  const result = Insights.replay(board().notes, cutoff, labelFirstOnly);
  const { rows, correct, offered, precision, coverage, wrong, held } = result;
  $('#trial-label').textContent = pct(cutoff);
  $('[data-action=apply-cutoff]').disabled = cutoff === threshold();
  $('#metrics').innerHTML = `<div><h3>Precision</h3><b>${pct(precision)}</b>
    <small>${offered ? correct + ' of ' + offered + ' match your labels' : 'No suggestions'}</small></div>
    <div><h3>Coverage</h3><b>${pct(coverage)}</b>
    <small>${offered} of ${count(rows.length, 'reviewed note')}</small></div>
    <p>${labelFirstOnly ? 'Label-first checks' : 'All reviews'} · ${wrong} disagree · ${held} held for review</p>
    <p>Compared with original suggestions: ${count(result.avoided.length, 'error')} avoided · ${count(result.lost.length, 'correct suggestion')} lost · ${count(result.regressions.length, 'new error')}</p>`;
  const label = id => !id ? 'None' : board().ideas.find(idea => idea.id === id)?.title || 'Removed idea';
  $('#cases').innerHTML = rows.map(({ note, match, original, idea, expected, outcome }) =>
    `<details class="case"><summary><span class="tag ${outcome}">${outcome}</span>
      <span>${esc(note.text)}</span><small>${esc(Desk.similarity(match.score))} match</small></summary>
      <div><p><b>Original:</b> ${esc(label(original))} · <b>Preview:</b> ${esc(label(idea))} ·
        <b>Your label:</b> ${expected ? esc(label(expected)) : 'No fit'}</p></div></details>`).join('') ||
    empty('No reviews to replay yet', 'Confirm or set aside a pending note. Its prediction will be saved before the label is applied.',
      '<a href="#inbox">Review feedback →</a>');
}

function applyCutoff() {
  const cutoff = Number($('#trial').value) / 100;
  const prior = threshold();
  const key = cutoffKey();
  const result = Insights.replay(board().notes, cutoff, labelFirstOnly);
  confirmDialog('Apply ' + pct(cutoff) + ' to ' + esc(board().name) + '?',
    `<p>Changes all future suggestions on this desk, not confirmed links. The other workspace is unchanged.</p>
      ${labelFirstOnly ? '<p>Preview based on label-first checks only.</p>' : ''}
      <p>${result.rows.length ? `Compared with the original suggestions: ${count(result.regressions.length, 'new error')}, ${count(result.lost.length, 'correct suggestion')} lost and ${count(result.avoided.length, 'error')} avoided.` :
        'There are no reviewed notes yet to estimate the effect.'}</p>`,
    'Apply cutoff', async () => {
      if (!await save((project, previous, state) => {
        requireCurrent(previous, project);
        requireCurrent(prior, state[key]);
        state[key] = cutoff;
      }, key)) return;
      app[key] = cutoff;
      modal.close();
      go('evaluation');
      flash('Cutoff updated for ' + board().name + '.');
    });
}
