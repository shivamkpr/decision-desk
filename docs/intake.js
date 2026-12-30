'use strict';

const Intake = (() => {
  const workspace = typeof module !== 'undefined' ? require('./workspace.js') : Workspace;
  const follow = typeof module !== 'undefined' ? require('./followup.js') : FollowUp;
  const planner = typeof module !== 'undefined' ? require('./planner.js') : Planner;
  const validDate = value => {
    try { return Boolean(planner.shiftDate(value, 0)); }
    catch { return false; }
  };

  function preview(project, records) {
    const bin = new Set(project.deleted?.map(entry => entry.item.sourceKey).filter(Boolean));
    const seen = new Set(project.tasks?.map(task => task.sourceKey).filter(Boolean));
    return records.map(row => {
      const duplicate = bin.has(row.sourceKey) ? 'In Deleted items' : seen.has(row.sourceKey) ? 'Already imported' : '';
      seen.add(row.sourceKey);
      return { ...row, duplicate, include: false };
    });
  }

  function merge(project, records, today = follow.currentDate()) {
    if (project.name !== 'My desk') throw new Error('Import into My desk, not the example.');
    const selected = records.filter(row => row.include && !row.duplicate);
    if (!selected.length || selected.length > workspace.batchLimit) throw new Error('Choose 1 to 500 new records.');
    const copy = structuredClone(project);
    for (const { title, owner, due, initiative, priority, sourceKey } of selected) {
      if (!title.trim() || !owner.trim()) throw new Error('Every selected record needs a title and owner.');
      if (!validDate(due)) throw new Error('Choose a deadline for “' + title + '”.');
      workspace.putTask(copy, null, { title, owner, due, initiative, priority, sourceKey, status: 'Open' }, null, today);
    }
    workspace.validate(copy, copy.name);
    workspace.replace(project, copy);
    return selected.length;
  }

  return { preview, merge };
})();

function reviewIntake(title, records, warnings, back) {
  if (app.active !== 'own') return;
  const rows = Intake.preview(board(), records);
  const limit = { title: 140, owner: 48 };
  const long = row => Object.keys(limit).some(name => row[name].length > limit[name]);
  const metadata = r => ['Task', r.owner, r.due, r.hint, r.duplicate].filter(Boolean).join(' · ');
  const editLabel = r => r.due ? 'Edit' : 'Edit · choose a deadline';
  const field = (name, text, value) =>
    `<label>${text} ${value.length > limit[name] ? '<span class="danger">Shorten to ' + limit[name] + ' characters</span>' : ''}
      <input name="${name}" value="${esc(value)}" maxlength="${limit[name]}"></label>`;
  show(title, `<div class="batch-sheet intake">
    <p class="note">Select commitments and edit their titles and deadlines. Only the chosen task fields, initiative and source IDs are saved. Message excerpts stay in this preview.</p>
    ${warnings.length ? `<details><summary>${count(warnings.length, 'import note')}</summary>
      <ul class="attention">${warnings.map(w => '<li>' + esc(w) + '</li>').join('')}</ul></details>` : ''}
    ${initiativeField()}
    <div class="row tools"><b>${count(rows.length, 'record')}</b>
      <button class="link" id="intake-clear">Clear selection</button></div>
    <div class="sheet-list" tabindex="0" aria-label="Records to import">
      ${rows.map((r, index) => `<div class="plan-line" data-record="${index}">
          <label class="check"><input type="checkbox" ${r.duplicate ? 'disabled' : ''}>
            <span><b data-title>${esc(r.title)}</b><br><span class="caption">${esc(metadata(r))}</span></span></label>
          ${r.duplicate ? '' : `<details ${long(r) ? 'open' : ''}><summary>${editLabel(r)}</summary>
            ${field('title', 'Title', r.title)}
            <div class="fields">${field('owner', 'Owner', r.owner)}
              <label>Deadline<input type="date" name="due" value="${esc(r.due)}" min="0001-01-01" max="9999-12-31"></label>
            </div>
          </details>`}
        </div>`).join('') || '<p class="note">Nothing to import.</p>'}
    </div>
    <div class="sheet-end row tools"><p id="intake-count" role="status"></p><div class="actions">
      <button class="secondary" id="intake-back">Back</button>
      <button class="primary" id="intake-save">Add to My desk</button></div></div></div>`);
  const panel = modal.querySelector('.intake');
  const items = [...panel.querySelectorAll('[data-record]')];
  const boxes = items.map(item => item.querySelector('input[type=checkbox]'));
  const button = $('#intake-save');
  const update = () => {
    const n = boxes.filter(box => box.checked).length;
    $('#intake-count').textContent = n + ' selected · ' + count(rows.filter(r => r.duplicate).length, 'duplicate');
    button.disabled = !n;
  };
  $('#intake-back').onclick = back;
  $('#intake-clear').onclick = () => { boxes.forEach(box => { box.checked = false; }); update(); };
  panel.onchange = update;
  panel.oninput = event => {
    const entry = event.target.closest('[data-record]');
    if (!entry || !event.target.name) return;
    modal.querySelector('[role=alert]')?.remove();
    const { name, value, maxLength } = event.target;
    const warning = event.target.closest('label')?.querySelector('.danger');
    if (warning) warning.hidden = value.length <= maxLength;
    const row = rows[entry.dataset.record];
    row[name] = value.trim();
    if (name === 'title') entry.querySelector('[data-title]').textContent = row.title;
    entry.querySelector('.caption').textContent = metadata(row);
    entry.querySelector('summary').textContent = editLabel(row);
  };
  update();
  button.onclick = () => {
    const initiative = Number(panel.querySelector('[name=initiative]')?.value) || undefined;
    const chosen = rows.map((row, i) => {
      const copy = { ...row, initiative, include: boxes[i].checked };
      for (const el of items[i].querySelectorAll('[name]')) copy[el.name] = el.value.trim();
      return copy;
    });
    const invalid = chosen.findIndex(r => r.include && (!r.title || !r.owner || !r.due || long(r)));
    if (invalid >= 0) {
      const details = items[invalid].querySelector('details');
      details.open = true;
      reportError('Check the title, owner and deadline for “' + chosen[invalid].title + '”.');
      const problem = [...details.querySelectorAll('[name]')].find(el =>
        !el.value.trim() || el.maxLength > 0 && el.value.length > el.maxLength);
      (problem || details.querySelector('input')).focus();
      return;
    }
    saveBatch((project, previous) => {
      requireCurrent(previous, project);
      try { return 'Imported ' + count(Intake.merge(project, chosen), 'record') + '. Existing records unchanged.'; }
      catch (error) { throw new DeskError(error.message); }
    }, 'today');
  };
}

if (typeof module !== 'undefined') module.exports = Intake;
