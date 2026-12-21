'use strict';

function themeStrip() {
  const pending = inbox();
  if (!pending.length) return '';
  const { groups, passes, unmatched, examined } = Insights.discover(pending);
  if (!groups.length && board().ideas.length) return '';
  const extra = pending.length > examined ? ` Showing the newest ${examined} pending notes.` : '';
  return `<section class="paper themes">
    <div class="row tools"><h2>${groups.length ? count(groups.length, 'possible theme') : 'Start with a quote'}</h2>
      ${groups.length ? '<button class="link" data-action="discover">Review all themes →</button>' : ''}</div>
    <p class="note">${groups.length ?
      `Shared terms, not confirmed labels. ${unmatched} ungrouped. Review a group before it counts.` :
      'No strong group yet. Pick a note below to draft your first idea.'}${extra}</p>
    <div class="actions">${groups.slice(0, 4).map((group, i) =>
      `<button class="secondary" data-action="theme" data-id="${i}">${esc(group.title)} · ${group.notes.length}</button>`).join('')}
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
      `<button class="secondary" data-action="theme" data-id="${index}">${esc(group.title)} · ${count(group.notes.length, 'note')} →</button>`).join('')}</div>
    <p class="note">${search.examined} checked · ${search.unmatched} ungrouped. ${search.groups.length ? 'Unmatched' : 'Individual'} notes can become ideas too.</p>
    <button class="link" data-action="open-inbox">Review individual notes →</button>`);
}

function themeDialog(index, noteId) {
  const group = noteId ? { notes: inbox().filter(note => note.id === noteId) } : Insights.discover(inbox()).groups[index];
  const title = group.title || Insights.draftTitle(group.notes[0].text);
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
        <label>Idea<input name="title" value="${esc(title)}" maxlength="72" required></label>
        <div class="fields">
          <label>Impact<select name="impact">${['Convenience', 'Friction removed', 'Blocker removed'].map((name, i) => choice(i + 1, (i + 1) + ' · ' + name, 2)).join('')}</select></label>
          <label>Effort in days<input name="days" type="number" min="1" max="365" step="1" value="2" required></label>
        </div>
        <label>Measure next<textarea name="measure" maxlength="180" rows="2" required>Share of affected members who report the issue is resolved</textarea></label>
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

// Preserve unsaved routing choices across both dialog saves and updates from another tab.
function restoreRoutes(previous, drafts) {
  const before = new Map(previous.notes.map(note => [note.id, note]));
  const current = new Map(board().notes.map(note => [note.id, note]));
  const cards = new Map([...main.querySelectorAll('.review form')].map(form => [Number(form.dataset.id), form]));
  for (const draft of drafts) {
    const id = Number(draft.form?.dataset.id || draft.value);
    const form = cards.get(id);
    if (!form || JSON.stringify(before.get(id)) !== JSON.stringify(current.get(id))) continue;
    if (draft.matches('.pick')) {
      const box = form.closest('.review').querySelector('.pick');
      if (box) box.checked = true;
    } else {
      const target = form.querySelector('select');
      if ([...target.options].some(option => option.value === draft.value)) {
        target.value = draft.value;
        target.dataset.edited = 'true';
      }
    }
  }
  if ($('#select-all')) selectBatch();
}

function selectBatch() {
  const picked = [...main.querySelectorAll('.pick:checked')];
  $('#batch-count').textContent = picked.length + ' selected';
  $('#review-batch').disabled = !picked.length;
  $('#select-all').checked = picked.length === inbox().length;
  $('#select-all').indeterminate = picked.length > 0 && picked.length < inbox().length;
}

function batchDialog() {
  const chosen = [...main.querySelectorAll('.pick:checked')].map(control => {
    const note = board().notes.find(row => row.id === Number(control.value));
    const target = control.closest('.review').querySelector('select').value;
    return { note, target };
  });
  if (!chosen.length) return;
  const cutoff = threshold();
  show('Review selected notes', `<p>Confirm each destination below or choose a single destination for the whole batch.</p>
    <label>Route ${count(chosen.length, 'note')}<select id="batch-destination">
      ${choice('', 'Use individual choices')}${board().ideas.map(i => choice(i.id, i.title)).join('')}${choice('park', 'Set aside · no fit')}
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
      `<li><b>${esc(note.person)} → ${!target ? 'Choose an idea' : esc(ideaName(target))}</b><p>${esc(note.text)}</p></li>`).join('');
  };
  destination.onchange = preview;
  preview();
  $('#commit-batch').onclick = async () => {
    const rows = targets();
    if (!await save((project, previous, state) => {
      requireCurrent(previous, project);
      requireCurrent(cutoff, state[cutoffKey()]);
      const review = Insights.reviewer(previous.notes);
      for (const { note, target } of rows) {
        const current = project.notes.find(row => row.id === note.id);
        Insights.route(current, target, review(note.text, cutoff), cutoff);
      }
    })) return;
    modal.close();
    go('inbox');
    flash('Reviewed ' + count(rows.length, 'note') + '.');
  };
}

function labSwitch() {
  return `<div class="toggle" role="group" aria-label="Evaluation data">
    <button data-action="lab-set" data-id="sample" aria-pressed="${labMode === 'sample'}">Fictional cases</button>
    <button data-action="lab-set" data-id="reviews" aria-pressed="${labMode === 'reviews'}">Desk reviews</button>
  </div>`;
}

function reviewLab() {
  return intro('Learn from your reviews',
    'Replay the first prediction for each reviewed note against its current label. Preview a cutoff before applying it to this desk.', labSwitch()) +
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
      <h2>Review replay</h2>
      <p class="note">These are your own judgments, not an independent accuracy test. A missing suggestion counts as held.
        Starter labels, older links without a prediction, and notes returned to Pending are excluded.</p>
      <div id="cases"></div>
    </section>`;
}

function previewReviews(cutoff) {
  const result = Insights.replay(board().notes, cutoff);
  const { rows, correct, offered, precision, coverage, wrong, held } = result;
  $('#trial-label').textContent = pct(cutoff);
  $('[data-action=apply-cutoff]').disabled = cutoff === threshold();
  $('#metrics').innerHTML = `<div><h3>Precision</h3><b>${pct(precision)}</b>
    <small>${offered ? correct + ' of ' + offered + ' match your labels' : 'No suggestions'}</small></div>
    <div><h3>Coverage</h3><b>${pct(coverage)}</b>
    <small>${offered} of ${count(rows.length, 'reviewed note')}</small></div>
    <p>${wrong} wrong · ${held} held for review</p>
    <p>Compared with original suggestions: ${count(result.avoided.length, 'error')} avoided · ${count(result.lost.length, 'correct suggestion')} lost · ${count(result.regressions.length, 'new error')}</p>`;
  const label = id => !id ? 'None' : board().ideas.find(idea => idea.id === id)?.title || 'Removed idea';
  $('#cases').innerHTML = rows.map(({ note, match, original, idea, expected, outcome }) =>
    `<details class="case"><summary><span class="tag ${outcome}">${outcome}</span>
      <span>${esc(note.text)}</span><small>${esc(Desk.similarity(match.score))} match</small></summary>
      <div><p><b>Original:</b> ${esc(label(original))} · <b>Preview:</b> ${esc(label(idea))} ·
        <b>Your label:</b> ${expected ? esc(label(expected)) : 'No fit'}</p></div></details>`).join('') ||
    empty('No reviews to replay yet', 'Confirm or set aside a pending note. Its suggestion will be saved before the label is applied.',
      '<a href="#inbox">Review feedback →</a>');
}

function applyCutoff() {
  const cutoff = Number($('#trial').value) / 100;
  const prior = threshold();
  const key = cutoffKey();
  const result = Insights.replay(board().notes, cutoff);
  confirmDialog('Apply ' + pct(cutoff) + ' to ' + esc(board().name) + '?',
    `<p>Changes future suggestions, not confirmed links. The other workspace is unchanged.</p>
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
