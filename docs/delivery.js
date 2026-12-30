'use strict';

const Delivery = (() => {
  const workspace = typeof module !== 'undefined' ? require('./workspace.js') : Workspace;
  const follow = typeof module !== 'undefined' ? require('./followup.js') : FollowUp;
  const planner = typeof module !== 'undefined' ? require('./planner.js') : Planner;
  const guidance = typeof module !== 'undefined' ? require('./guidance.js') : Guidance;
  const ownerKey = name => name.trim().toLowerCase();
  const capacity = project => follow.preferences(project).minutes || 360;
  const remaining = project => (project.tasks || []).filter(t => !t.completed)
    .sort((a, b) => a.due.localeCompare(b.due) || (a.priority || 2) - (b.priority || 2) || a.id - b.id);

  // Express team capacity in weekday minutes. A handoff is ready on the next weekday.
  function calendar(today) {
    const weekday = day => new Date(day + 'T00:00:00Z').getUTCDay() || 7;
    const base = planner.shiftDate(today, 1 - weekday(today));
    function offset(day) {
      const diff = (Date.parse(day) - Date.parse(base)) / 86400000;
      return Math.floor(diff / 7) * 5 + Math.min(diff % 7, 5);
    }
    const start = offset(today);
    return {
      index: day => day > today ? offset(day) - start : 0,
      day: n => {
        const index = start + n;
        const date = planner.shiftDate(base, Math.floor(index / 5) * 7 + index % 5);
        if (offset(date) < index || weekday(date) > 5) throw new Error('The projection goes beyond the supported calendar.');
        return date;
      }
    };
  }

  function forecast(project, today, options = {}) {
    const minutes = options.minutes ?? capacity(project);
    const delay = options.delay ?? 0;
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440 ||
        !Number.isInteger(delay) || delay < 0 || delay > 365) throw new Error('Choose a valid delay and daily capacity.');
    const rows = remaining(project).map(t => {
      if (t.id !== options.id) return t;
      const owner = (options.owner ?? t.owner).trim();
      if (!owner || owner.length > 48) throw new Error('Enter an owner for this scenario.');
      const after = Object.hasOwn(options, 'after') ? options.after || undefined : t.after;
      return { ...t, owner, after };
    });
    if (options.id && !rows.some(t => t.id === options.id)) throw new Error('Choose an open task.');
    const tasks = [...rows, ...(project.tasks || []).filter(t => t.completed)];
    workspace.checkDependencies(tasks);
    const signals = guidance.signals({ ...project, tasks: rows.map(t => ({ ...t, after: undefined })) }, today);
    const { allowance } = follow.preferences(project);
    const days = calendar(today);
    const assigned = new Map(), pending = new Map(), available = new Map();
    for (const task of rows) {
      const signal = signals.get(task.id);
      const held = signal?.hold ? signal.reason : task.blocker && !(task.id === options.id && options.release) ? 'Blocked' : '';
      if (held) assigned.set(task.id, { task, held });
      else pending.set(task.id, { task, earliest: days.index(task.planned) + (task.id === options.id ? delay : 0) });
    }
    // Select the earliest ready job, breaking ties by deadline, priority and ID. Owners work in parallel.
    while (pending.size) {
      const before = pending.size;
      let chosen, first = Infinity;
      for (const [id, { task, earliest }] of pending) {
        if (pending.has(task.after)) continue;
        const parent = assigned.get(task.after);
        if (parent?.held) {
          assigned.set(id, { task, held: 'Waiting on ' + parent.task.title });
          pending.delete(id);
          continue;
        }
        const ready = Math.max(earliest, parent ? parent.last + 1 : 0);
        const start = Math.max(available.get(ownerKey(task.owner)) || 0, ready * minutes);
        if (start < first) { chosen = task; first = start; }
      }
      if (!chosen) {
        // A chain of held work may need another pass to propagate its reason.
        if (pending.size === before) throw new Error('Cannot schedule the remaining tasks. Check their prerequisites.');
        continue;
      }
      const finish = first + (chosen.estimate || allowance);
      const start = days.day(Math.floor(first / minutes));
      const last = Math.floor((finish - 1) / minutes);
      const end = days.day(last);
      assigned.set(chosen.id, { task: chosen, start, end, last, late: end > chosen.due });
      pending.delete(chosen.id);
      available.set(ownerKey(chosen.owner), finish);
    }
    return rows.map(t => assigned.get(t.id));
  }

  function compare(project, today, options) {
    const before = forecast(project, today);
    const after = forecast(project, today, options);
    const baseline = new Map(before.map(r => [r.task.id, r]));
    const rows = after.map(row => {
      const prior = baseline.get(row.task.id);
      return { ...row, prior, different: prior.start !== row.start || prior.end !== row.end || prior.held !== row.held ||
        prior.task.owner !== row.task.owner || prior.task.after !== row.task.after };
    });
    return { rows, wasLate: before.filter(r => r.late).length, late: after.filter(r => r.late).length,
      held: rows.filter(r => r.held).length, changed: rows.filter(r => r.different).length };
  }

  function changes({ task, start, prior }, overwrite) {
    const assign = task.owner !== prior.task.owner;
    const link = task.after !== prior.task.after;
    const plan = start && !task.blocker && (!task.planned || overwrite) && start !== task.planned;
    return assign || link || plan ? { assign, link, plan } : null;
  }

  function apply(project, rows, overwrite) {
    const tasks = new Map(project.tasks.map(t => [t.id, t]));
    let changed = 0;
    for (const row of rows) {
      const change = changes(row, overwrite);
      if (!change) continue;
      const { assign, link, plan } = change;
      const { task, start } = row;
      const current = tasks.get(task.id);
      if (assign) {
        current.owner = task.owner;
        delete current.followUp;
      }
      if (link) {
        if (task.after) current.after = task.after;
        else delete current.after;
      }
      if (plan) current.planned = start;
      workspace.keepManual(project, current.id);
      changed++;
    }
    return changed;
  }

  return { remaining, capacity, forecast, compare, changes, apply };
})();

function deliveryDialog(selectedId) {
  const today = FollowUp.currentDate();
  const project = board();
  const open = Delivery.remaining(project);
  if (!open.length) return show('What if?', '<p>Add a task with an owner and a deadline to compare delivery plans.</p><button class="primary" data-action="task">+ Add task</button>');
  const selected = open.find(t => t.id === selectedId) || open[0];
  const taskOption = (t, id) => choice(t.id, t.title + ' · ' + t.owner + ' · ' + t.due, id);
  show('What if?', `<div class="batch-sheet simulation">
    <p class="note">All open tasks · Each owner has ${Delivery.capacity(project)} min per weekday${settings().minutes ? '' : ' (unlimited desk assumption)'}. Changes stay here until you review them.</p>
    <label>Change one commitment<select id="sim-task">${open.map(t => taskOption(t, selected.id)).join('')}</select></label>
    <div class="fields">
      <label>Owner<input id="sim-owner" maxlength="48" list="sim-owners" required></label>
      <datalist id="sim-owners">${[...new Set(open.map(t => t.owner))].map(o => choice(o, o)).join('')}</datalist>
      <label>Must finish first<select id="sim-after"></select></label>
    </div>
    <div class="fields">
      <label>Delay earliest start (workdays)<input id="sim-delay" type="number" step="1" min="0" max="365" value="0" required></label>
      <label>Minutes per owner / day<input id="sim-minutes" type="number" min="1" max="1440" value="${Delivery.capacity(project)}" required></label>
    </div>
    <label class="check" hidden><input id="sim-release" type="checkbox">Assume the blocker clears by the simulated start</label>
    <details><summary>How dates are calculated</summary>
      <p class="note">Start no earlier than today or the saved work date. Earlier deadlines win ties. Owners work in parallel; a handoff starts the next weekday. Unknown effort uses ${settings().allowance} min. Capacity and blocker assumptions are never saved.</p></details>
    <div id="sim-projection" role="status"></div>
    <div class="sheet-list" id="projected-tasks" tabindex="0" aria-label="Projected finish dates"></div>
    <div class="actions"><button class="secondary" id="sim-reset">Reset</button><button class="secondary" id="sim-export">Download comparison</button>
      <button class="primary" id="sim-review">Review work dates →</button></div>
  </div>`);
  const pick = $('#sim-task'), owner = $('#sim-owner'), after = $('#sim-after'), delay = $('#sim-delay');
  const minutes = $('#sim-minutes'), release = $('#sim-release'), forecast = $('#sim-projection');
  const list = $('#projected-tasks'), review = $('#sim-review'), exportButton = $('#sim-export');
  const describe = row => row.held || row.end;
  let result;
  function update() {
    const id = Number(pick.value);
    try {
      result = Delivery.compare(project, today, { id, owner: owner.value, after: Number(after.value),
        delay: delay.valueAsNumber, minutes: minutes.valueAsNumber, release: release.checked });
    } catch (error) {
      result = null;
      list.innerHTML = '';
      review.disabled = exportButton.disabled = true;
      forecast.innerHTML = '<p class="danger">' + esc(error.message) + '</p>';
      return;
    }
    const { rows, wasLate, late, held, changed } = result;
    forecast.innerHTML = `<div class="planning-summary"><b>${wasLate} → ${late} projected late</b>
      <span>${held} without a finish date</span><span>${changed} changed</span></div>`;
    list.innerHTML = rows.map(row => {
      const { task, prior } = row;
      const assignment = task.owner === prior.task.owner ? task.owner : prior.task.owner + ' → ' + task.owner;
      return `<div class="plan-line"><div><b>${esc(task.title)}</b>
        <p class="caption">${esc(assignment)} · ${task.estimate || settings().allowance} min${task.estimate ? '' : ' assumed'} · Due ${task.due}</p>
        ${row.start ? `<p class="caption">Start ${row.start}${task.after ? ' · After ' + esc(Portfolio.byId(project.tasks, task.after).title) : ''}</p>` : ''}
      </div><div class="projection-date ${row.late || row.held ? 'danger' : ''}">
        ${row.different ? esc(describe(prior)) + ' → ' : ''}${esc(describe(row))}${row.late ? ' · Late' : ''}</div></div>`;
    }).join('');
    review.disabled = false;
    exportButton.disabled = false;
  }
  function reset() {
    const task = open.find(t => t.id === Number(pick.value));
    owner.value = task.owner;
    after.innerHTML = choice('', 'No prerequisite') + project.tasks.filter(t => t.id !== task.id && (!t.completed || t.id === task.after))
      .map(t => taskOption(t, task.after)).join('');
    delay.value = 0;
    release.checked = false;
    release.parentElement.hidden = !task.blocker;
    update();
  }
  pick.onchange = reset;
  for (const field of [owner, after, delay, minutes, release]) field.oninput = update;
  $('#sim-reset').onclick = () => { minutes.value = Delivery.capacity(project); reset(); };
  exportButton.onclick = () => {
    const lines = ['# ' + project.name + ' | Delivery scenario | ' + today, '',
      'Simulation only. No deadline changes. Baseline ' + Delivery.capacity(project) + ' vs ' + minutes.value + ' minutes per owner per weekday.',
      'Change: ' + FollowUp.plain(pick.selectedOptions[0].text) + ' | ' + delay.value + ' workdays delay | ' +
      FollowUp.plain(after.selectedOptions[0].text) + (release.checked ? ' | Assume unblocked' : ''), '',
      result.wasLate + ' → ' + result.late + ' projected late. ' + result.held + ' without a finish date.', '',
      ...result.rows.map(r => '- ' + FollowUp.plain([r.task.title, r.prior.task.owner + ' → ' + r.task.owner,
        'Due ' + r.task.due, 'Finish ' + describe(r.prior) + ' → ' + describe(r)].join(' | ')))];
    download('delivery-scenario-' + today + '.md', lines.join('\n') + '\n', 'text/markdown');
  };
  review.onclick = () => {
    const { rows } = result;
    const reviewPanel = document.createElement('div');
    reviewPanel.className = 'batch-sheet delivery-review';
    reviewPanel.innerHTML = `<p class="note">Only checked changes will be saved. A new owner clears request tracking. Blockers and deadlines stay unchanged.</p>
      <label class="check"><input type="checkbox" id="sim-overwrite">Allow changes to saved work dates</label>
      <div class="sheet-list" id="sim-changes"></div>
      <p class="note" id="sim-status" role="status"></p>
      <div class="actions"><button id="sim-back" class="secondary">Back to scenario</button>
        <button id="sim-save" class="primary">Apply selected</button></div>`;
    const inputs = modal.querySelector('.simulation');
    inputs.hidden = true;
    modal.append(reviewPanel);
    modal.scrollTop = 0;
    const overwrite = $('#sim-overwrite'), changesList = $('#sim-changes'), save = $('#sim-save');
    const selections = new Map();
    const included = () => [...changesList.querySelectorAll('input:checked')].map(el => rows[Number(el.value)]);
    const selectedCount = () => {
      const n = included().length;
      $('#sim-status').textContent = n ? count(n, 'task') + ' selected. A partial plan may finish differently.' : 'No changes selected.';
      save.disabled = !n;
    };
    const refresh = () => {
      changesList.innerHTML = rows.map((row, index) => {
        const change = Delivery.changes(row, overwrite.checked);
        if (!change) return '';
        const { task, start, prior } = row;
        const changes = [];
        if (change.assign) changes.push('Owner: ' + prior.task.owner + ' → ' + task.owner);
        if (change.link) changes.push('Requires: ' + (Portfolio.byId(project.tasks, task.after)?.title || 'none'));
        if (change.plan) changes.push('Work date: ' + (task.planned || 'unset') + ' → ' + start);
        const checked = selections.get(task.id) ?? (row.different && !task.planned);
        return `<label class="check plan-change"><input type="checkbox" ${checked ? 'checked' : ''} value="${index}">
          <span><b>${esc(task.title)}</b><br><span class="caption">${esc(changes.join(' · '))}</span></span></label>`;
      }).join('') || '<p class="note">No eligible changes. Saved work dates are protected by default.</p>';
      selectedCount();
    };
    changesList.onchange = event => {
      selections.set(rows[event.target.value].task.id, event.target.checked);
      selectedCount();
    };
    overwrite.onchange = refresh;
    refresh();
    $('#sim-back').onclick = () => {
      reviewPanel.remove();
      inputs.hidden = false;
      review.focus();
    };
    save.onclick = () => {
      const accepted = included();
      if (!accepted.length) return;
      saveBatch((current, previous) => {
        requireCurrent(previous, current);
        if (today !== FollowUp.currentDate()) throw new DeskError('Reopen the scenario for the new day.');
        const n = Delivery.apply(current, accepted, overwrite.checked);
        return 'Updated ' + count(n, 'task') + '. Deadlines and blockers unchanged.';
      }, 'today');
    };
    overwrite.focus();
  };
  reset();
}

if (typeof module !== 'undefined') module.exports = Delivery;
