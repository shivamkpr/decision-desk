'use strict';

let taskView = 'open';
let taskOwner = '';
let taskQuery = '';
let taskScope = 'all';
let taskPriority = '';
let taskSort = 'smart';
let savedTaskViewId;

function taskFilters() {
  return Planner.normalizeFilters({ status: taskView, owner: taskOwner, query: taskQuery, scope: taskScope,
    priority: taskPriority, sort: taskSort });
}

function applyTaskFilters(filters, viewId) {
  ({ status: taskView, owner: taskOwner, query: taskQuery, scope: taskScope,
    priority: taskPriority, sort: taskSort } = Planner.normalizeFilters(filters));
  savedTaskViewId = viewId;
}

function resetTaskFilters() {
  applyTaskFilters({});
}

function demoWork() {
  const project = sampleStudio();
  const pilot = Desk.record(project, 'ready', 'value', 'Explore',
    'Try reminders for two weeks before adding more storage shelves.', true);
  pilot.date = FollowUp.later(-14) + 'T10:00:00.000Z';
  pilot.plan = { owner: 'Me', phase: 'In progress', direction: 'At most', target: 4, unit: 'days',
    due: FollowUp.currentDate(), results: [] };
  project.decisions.push(pilot);
  const add = (title, owner, days, status) => Workspace.putTask(project, null,
    { title, owner, due: FollowUp.later(days), status }, pilot);
  const completed = add('Collect the pickup dates from the kiln log', 'Me', 0, 'Open');
  add('Ask three members if the reminder helped', 'Me', 2, 'Open');
  add('Compare pickup times with the previous fortnight', 'Me', 0, 'In progress');
  const log = add('Get the weekend pickup log', 'Sam', -3, 'Open');
  const goal = { id: Workspace.nextId(project), name: 'Clear the pickup shelf sooner', direction: 'At most',
    target: 4, unit: 'days', due: FollowUp.later(7), archived: false,
    readings: [{ id: Workspace.nextId(project), day: FollowUp.later(-12), value: 8, note: 'Median for the previous month.' }] };
  project.goals = [goal];
  const pickup = { id: Workspace.nextId(project), name: 'Weekend pickup pilot', owner: 'Sam',
    brief: 'Try a reminder before buying more shelving. Check whether the weekend shift sees the same change as weekdays.',
    goal: goal.id, archived: false, created: FollowUp.later(-14) };
  project.initiatives = [pickup, { id: Workspace.nextId(project), name: 'Late cancellations', owner: 'Lee',
    brief: 'Fill last-minute openings without creating extra work for the front desk.', goal: null,
    archived: false, created: FollowUp.later(-18) }];
  Workspace.assignDecision(project, pilot, pickup.id);
  Portfolio.capture(project, { initiative: pickup.id, title: 'Studio check-in', format: 'Weekly check-in',
    prompts: Portfolio.formats[0].prompts, interval: 7, next: FollowUp.currentDate(),
    notes: 'Weekday staff have started logging pickups. Weekend counts are still on paper.',
    questions: 'Should the pilot run for one more weekend?' }, [], [], FollowUp.later(-7) + 'T10:00:00.000Z');
  Workspace.putTask(project, log.id, { ...log, status: 'Blocked', blocker: 'Waiting for a copy from the weekend shift',
    due: FollowUp.later(-1) }, pilot, FollowUp.later(-4));
  Workspace.putTask(project, completed.id, { ...completed, status: 'Done' }, pilot);
  goal.readings.push({ id: Workspace.nextId(project), day: FollowUp.later(-1), value: 6, note: 'Weekday sample only.' });
  return project;
}

function shortDate(day) {
  return new Date(day + 'T00:00:00Z').toLocaleDateString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC'
  });
}

function taskRow(task, source) {
  const late = !task.completed && task.due < shownDay;
  const date = task.completed ? 'Done ' + shortDate(task.completed) :
    task.due === shownDay ? 'Due today' : (late ? 'Overdue · ' : 'Due ') + shortDate(task.due);
  return `<div class="work-row">
    <button class="complete" data-action="toggle-task" data-id="${task.id}"
      aria-label="${task.completed ? 'Reopen' : 'Complete'}: ${esc(task.title)}"><span aria-hidden="true">${task.completed ? '✓' : ''}</span></button>
    <div>
      <button class="work-title" data-action="task" data-id="${task.id}">${esc(task.title)}</button>
      <p class="caption"><span>${esc(task.owner)} · <span class="${late ? 'danger' : ''}">${date}</span>${task.status === 'In progress' ? ' · In progress' : ''}</span>
        ${task.planned && !task.completed ? `<span>Planned ${task.planned === shownDay ? 'today' : shortDate(task.planned)}</span>` : ''}
        ${task.priority && task.priority !== 2 ? '<span>' + (task.priority === 1 ? 'High' : 'Low') + ' priority</span>' : ''}
        ${task.estimate ? '<span>' + task.estimate + ' min</span>' : ''}
        ${view !== 'portfolio' && task.initiative ? initiativeLink(task.initiative) : ''}
        ${source ? `<a class="source-link" href="#${decisionAnchor(source.uid)}">${source.call}: ${esc(source.title)} →</a>` : ''}</p>
      ${task.blocker ? `<p class="block-note"><b>${FollowUp.blockerLabel(task, shownDay, settings().escalate)}</b> · ${esc(task.blocker)}</p>` : ''}
    </div>
  </div>`;
}

function taskResults(project) {
  const filters = taskFilters();
  const open = Planner.select(project.tasks, { ...filters, status: 'open' }, shownDay);
  const blocked = open.filter(t => t.blocker);
  const done = Planner.select(project.tasks, { ...filters, status: 'done' }, shownDay);
  const work = { open, blocked, done };
  const sources = new Map(project.decisions.map(item => [item.uid, item]));
  const group = (title, rows) => rows.length ?
    `<section class="work-group"><h3>${title}</h3>${rows.map(t => taskRow(t, sources.get(t.decision))).join('')}</section>` : '';
  const active = open.filter(t => !t.blocker && t.planned !== shownDay);
  const list = taskView === 'done' ? group('Completed', taskSort === 'smart' ? FollowUp.workload(done, shownDay).done : done) :
    taskView === 'blocked' ? group('Blocked', blocked) : taskSort !== 'smart' ?
    group(taskSort === 'due' ? 'By deadline' : 'By priority', open) :
    group('Today’s plan', open.filter(t => !t.blocker && t.planned === shownDay)) +
    group('Blocked', blocked) + group('Overdue', active.filter(t => t.due < shownDay)) +
    group('Due today', active.filter(t => t.due === shownDay)) +
    group('Missed work dates', active.filter(t => t.due > shownDay && t.planned && t.planned < shownDay)) +
    group('Upcoming', active.filter(t => t.due > shownDay && (!t.planned || t.planned > shownDay)));
  const tabs = [['open', 'Open'], ['blocked', 'Blocked'], ['done', 'Done']];
  return `<div class="toggle" role="group" aria-label="Task status">
      ${tabs.map(([key, label]) => `<button data-action="task-view" data-id="${key}" aria-pressed="${taskView === key}">${label} ${work[key].length}</button>`).join('')}
    </div>
    ${list || empty(!project.tasks?.length ? 'What needs doing?' : taskView === 'open' ? 'No open tasks' :
      taskView === 'done' ? 'No completed tasks' : 'No blocked tasks',
    !project.tasks?.length ? 'Add a task with an owner and date. Link it to a decision now or later.' :
      'Try a different date range, status or filter.')}`;
}

function activeTaskView() {
  const filters = taskFilters();
  return board().views?.find(v => v.id === savedTaskViewId && Object.keys(filters).every(k => filters[k] === v.filters[k]));
}

function renderTaskResults() {
  $('#task-results').innerHTML = taskResults(board());
  const saved = activeTaskView();
  if ($('#saved-task-view')) $('#saved-task-view').value = saved?.id || '';
  const edit = $('#edit-view');
  edit.hidden = !saved;
  edit.dataset.id = saved?.id || '';
}

function taskPanel(project) {
  const owners = [...new Set((project.tasks || []).map(t => t.owner))].sort();
  if (taskOwner && !owners.includes(taskOwner)) owners.push(taskOwner);
  const saved = activeTaskView();
  return `<section class="paper work" aria-labelledby="tasks-heading">
    <div class="row tools"><h2 id="tasks-heading">Tasks</h2>
      <div class="actions"><button class="link" data-action="paste-tasks">Paste tasks</button>
      <button class="link" data-action="plan-day">Plan my day →</button></div>
    </div>
    <div class="task-filters">
      <input id="find-task" aria-label="Find tasks by title, owner or blocker" type="search" maxlength="200" placeholder="Find tasks" value="${esc(taskQuery)}">
      <select id="task-scope" aria-label="Task date range">${[['all','All dates'],['today','Today'],['week', taskView === 'done' ? 'Last 7 days' : 'Next 7 days']].map(([id, label]) => choice(id, label, taskScope)).join('')}</select>
      <select id="task-owner" aria-label="Filter tasks by owner">${choice('', 'All owners')}${owners.map(o => choice(o, o, taskOwner)).join('')}</select>
    </div>
    <details class="task-options" ${taskSort !== 'smart' || taskPriority || saved ? 'open' : ''}>
      <summary>Sort, priority &amp; saved views</summary>
      <div class="task-filters">
        <select id="task-priority" aria-label="Task priority">${choice('', 'All priorities')}${['High','Normal','Low'].map((name, i) => choice(String(i + 1), name, taskPriority)).join('')}</select>
        <select id="task-sort" aria-label="Sort tasks">${[['smart','Smart order'],['due','Deadline'],['priority','Priority']].map(([id, label]) => choice(id, label, taskSort)).join('')}</select>
        ${project.views?.length ? `<select id="saved-task-view" aria-label="Saved views">${choice('', 'Saved views')}${project.views.map(v => choice(v.id, v.name, saved?.id)).join('')}</select>` : ''}
      </div>
      <div class="actions"><button class="link" data-action="clear-tasks">Clear filters</button>
        <button class="link" data-action="save-view">Save view</button>
        <button class="link" id="edit-view" data-action="manage-view" data-id="${saved?.id || ''}" ${saved ? '' : 'hidden'}>Edit view</button></div>
    </details>
    <div id="task-results">${taskResults(project)}</div>
  </section>`;
}

function savedViewDialog(id) {
  const saved = board().views?.find(view => view.id === id);
  const filters = taskFilters();
  show(saved ? 'Edit saved view' : 'Save task view', `<p>Reuse these filters as tasks change. Dates move with the day.</p>
    <label>View name<input id="view-name" maxlength="48" value="${esc(saved?.name || '')}" required></label>
    <p class="note">${esc([filters.query, filters.owner || 'All owners', filters.status,
      { all: 'All dates', today: 'Today', week: filters.status === 'done' ? 'Last 7 days' : 'Next 7 days' }[filters.scope],
      ['All priorities', 'High', 'Normal', 'Low'][Number(filters.priority)], filters.sort + ' order'].filter(Boolean).join(' · '))}</p>
    <div class="row tools"><button class="primary" id="save-task-view">Save view</button>
      ${saved ? '<button class="link danger" id="remove-task-view">Delete view</button>' : ''}</div>`);
  const name = $('#view-name');
  async function commit(remove) {
    if (!remove && (!name.reportValidity() || !name.value.trim())) return reportError('Enter a view name.');
    let updated;
    if (!await save((project, previous) => {
      requireCurrent(previous.views, project.views);
      if (remove) Workspace.removeView(project, id);
      else {
        if (project.views?.some(v => v.id !== id && v.name.toLowerCase() === name.value.trim().toLowerCase())) {
          throw new DeskError('Choose a unique name for this view.');
        }
        if (!saved && project.views?.length >= 20) throw new DeskError('Delete a saved view before adding another. The limit is 20.');
        updated = Workspace.putView(project, id, name.value, filters);
      }
    })) return;
    savedTaskViewId = updated?.id;
    modal.close();
    go('today');
    flash(remove ? 'View deleted. Tasks unchanged.' : 'View saved. Find it with Ctrl K.');
  }
  $('#save-task-view').onclick = () => commit(false);
  if (saved) $('#remove-task-view').onclick = () => commit(true);
}

function decisionWork(item, index, tasks) {
  const linked = tasks.filter(t => t.decision === item.uid);
  const done = linked.filter(t => t.completed).length;
  return `<section class="delivery">
    <div class="row tools"><h3>Delivery${linked.length ? ' · ' + done + ' of ' + linked.length + ' done' : ''}</h3>
      <button class="link" data-action="linked-task" data-id="${index}">+ Add task</button></div>
    ${linked.map(t => taskRow(t)).join('')}
  </section>`;
}

function addReviewTasks(project, previous, rows, planned) {
  if (!rows.length) return;
  const available = new Set(FollowUp.reviewTasks(project).filter(row => !row.existing).map(row => row.item));
  for (const { index, task } of rows) {
    const item = currentDecision(previous, project, index);
    if (!available.delete(item)) throw new DeskError('Review tasks changed. Reopen the list to see the latest tasks.');
    Workspace.putTask(project, null, planned ? { ...task, planned } : task, item);
  }
}

function planDayDialog() {
  const today = FollowUp.currentDate();
  const owner = taskOwner;
  const prefs = settings();
  const { ready, blocked, reviews, picks } = Planner.dayPlan(board(), today, owner);
  const review = new Map(reviews.filter(row => row.existing).map(row => [row.existing.id, row]));
  const drafts = reviews.filter(row => !row.existing).slice(0, Workspace.batchLimit);
  const separate = reviews.filter(({ existing }) => existing && (existing.completed || owner && existing.owner !== owner));
  const line = task => `<div class="plan-line">
    <label class="check"><input type="checkbox" name="plan" value="${task.id}" ${picks.has(task.id) ? 'checked' : ''}>
      <span><b>${esc(task.title)}</b><br><span class="caption">${esc(task.owner)} · ${task.status}
        ${task.planned ? ' · Planned ' + shortDate(task.planned) : ''}${task.estimate ? ' · ' + task.estimate + ' min' : ''}
        ${review.has(task.id) ? ' · Check ' + esc(FollowUp.target(review.get(task.id).item.plan)) : ''}</span></span>
    </label><span class="plan-date">${task.due < today ? 'Overdue' : 'Due'} ${shortDate(task.due)}</span>
  </div>`;
  show('Plan my day', `<div class="batch-sheet plan-day">
    <p>${shortDate(today)} · ${esc(owner || 'All owners')} · All open work, regardless of the other filters.</p>
    <p class="note">Keep today’s picks, then suggest up to ${count(prefs.focus, 'task')} total${prefs.minutes ? ' within ' + prefs.minutes + ' min' : ''}, overdue first.
      ${prefs.minutes ? 'Reserve ' + prefs.allowance + ' min per missing estimate.' : ''} Uncheck to clear today’s work date. Deadlines never move.</p>
    <div class="sheet-list" tabindex="0" aria-label="Plan and handoffs">
      ${blocked.length ? `<h3>Unblock · ${blocked.length}</h3>
        ${blocked.map(t => `<p><b>${esc(t.title)}</b> · ${esc(t.owner)} · ${esc(FollowUp.blockerLabel(t, today, prefs.escalate))}<br>${esc(t.blocker)}</p>`).join('')}` : ''}
      ${drafts.length ? `<h3>Add review tasks · ${drafts.length}</h3>
        ${drafts.map(({ item, task }, i) => `<div class="plan-line">
          <label class="check"><input type="checkbox" name="review" value="${i}">
            <span><b>${esc(task.title)}</b><br><span class="caption">${esc(task.owner)} · ${esc(FollowUp.target(item.plan))} · ${item.call} on ${item.date.slice(0, 10)}</span></span>
          </label><span class="plan-date">Due ${shortDate(task.due)}</span>
        </div>`).join('')}` : ''}
      ${separate.length ? `<h3>Results still due · ${separate.length}</h3>
        ${separate.map(({ item, existing }) => `<p>${esc(item.title)} · Task: ${esc(existing.owner)} · ${existing.status}</p>`).join('')}` : ''}
      ${reviews.length ? '<p class="note">Record results separately in Decision reviews on Today.</p>' : ''}
      ${ready.length ? '<h3>Choose work for today</h3>' + ready.map(line).join('') :
        '<p>No unblocked tasks. Add a task or resolve a blocker to plan work.</p>'}
    </div>
    <div class="sheet-end row tools"><p id="day-count" role="status"></p>
      <div class="actions"><button class="secondary" data-action="close">Close</button>
        <button class="primary" id="commit-day">Save plan</button></div></div>
  </div>`);
  const boxes = [...modal.querySelectorAll('[name=plan]')];
  const button = $('#commit-day');
  function update() {
    const selected = ready.filter((task, i) => boxes[i].checked);
    const changes = ready.filter((task, i) => boxes[i].checked !== (task.planned === today));
    const minutes = selected.reduce((sum, task) => sum + (task.estimate || 0), 0);
    const added = [...modal.querySelectorAll('[name=review]:checked')].map(box => drafts[Number(box.value)]);
    const missing = selected.filter(task => !task.estimate).length + added.length;
    const total = selected.length + added.length;
    const used = minutes + missing * prefs.allowance;
    const over = total > prefs.focus || prefs.minutes && used > prefs.minutes;
    $('#day-count').textContent = count(total, 'task') + (prefs.minutes ? ' · ' + used + ' / ' + prefs.minutes + ' min' :
      minutes ? ' · ' + minutes + ' min' : '') + (missing ? ' · ' + missing + ' without estimates' : '') +
      (over ? ' · Above your limits' : '');
    $('#day-count').classList.toggle('over', Boolean(over));
    button.disabled = !changes.length && !added.length;
    button.textContent = added.length ? 'Save plan + add ' + count(added.length, 'task') : 'Save plan';
    return { changes, added };
  }
  modal.querySelector('.sheet-list').onchange = update;
  update();
  button.onclick = () => {
    const { changes, added } = update();
    if (button.disabled) return;
    saveBatch((project, previous) => {
      if (FollowUp.currentDate() !== today) throw new DeskError('It’s a new day. Reopen the plan to use today’s date.');
      requireCurrent(prefs, FollowUp.preferences(project));
      requireCurrent(ready, Planner.dayPlan(project, today, owner).ready);
      const latest = new Map((project.tasks || []).map(t => [t.id, t]));
      for (const task of changes) {
        const current = latest.get(task.id);
        current.planned = task.planned === today ? null : today;
      }
      addReviewTasks(project, previous, added, today);
      return [changes.length && 'Updated ' + count(changes.length, 'work date') + '.',
        added.length && 'Added ' + count(added.length, 'review task') + '.', 'Deadlines unchanged.'].filter(Boolean).join(' ');
    }, 'today', { scope: 'today', owner });
  };
}

function followUpsDialog() {
  const today = FollowUp.currentDate();
  const rows = FollowUp.reviewTasks(board(), today);
  const drafts = rows.filter(row => !row.existing).slice(0, Workspace.batchLimit);
  const existing = rows.filter(row => row.existing);
  show('Prepare follow-ups', `<div class="batch-sheet">
    <p>Turn due and overdue reviews into tasks. Each keeps its decision, owner and review date. No messages or outcomes are sent or recorded.</p>
    ${drafts.length ? `<div class="sheet-list" tabindex="0" aria-label="Tasks to create">
      ${drafts.map(({ item, task }, i) => `<div class="plan-line">
        <label class="check"><input type="checkbox" value="${i}" checked><span>
          <b>${esc(task.title)}</b><br><span class="caption">${esc(task.owner)} · ${esc(FollowUp.target(item.plan))} · ${item.call} on ${item.date.slice(0, 10)}</span>
        </span></label>
        <span class="plan-date">${task.due < today ? 'Overdue' : 'Due'} ${shortDate(task.due)}</span>
      </div>`).join('')}
    </div>` : '<p class="note">' + (existing.length ? 'All due reviews already have tasks.' : 'No reviews due today.') + '</p>'}
    ${existing.length ? `<details><summary>${count(existing.length, 'existing task')} · skipped</summary>${existing.map(({ existing: task }) =>
      `<p>${esc(task.title)} · ${esc(task.owner)} · ${task.status}</p>`).join('')}</details>` : ''}
    <div class="sheet-end row tools"><p id="follow-count" role="status"></p>
      <div class="actions"><button class="secondary" data-action="close">${drafts.length ? 'Cancel' : 'Close'}</button>
        <button class="primary" id="commit-follow-ups" ${drafts.length ? '' : 'hidden'}>Add tasks</button></div></div>
  </div>`);
  if (!drafts.length) return;
  const button = $('#commit-follow-ups');
  function update() {
    const selected = [...modal.querySelectorAll('input:checked')].map(box => drafts[Number(box.value)]);
    $('#follow-count').textContent = selected.length + ' selected · ' + rows.length + ' due';
    button.textContent = 'Add ' + count(selected.length, 'task');
    button.disabled = !selected.length;
    return selected;
  }
  modal.querySelector('.sheet-list').onchange = update;
  update();
  button.onclick = () => {
    const selected = update();
    if (!selected.length) return;
    saveBatch((project, previous) => {
      addReviewTasks(project, previous, selected);
      return 'Added ' + count(selected.length, 'review task') + '. Log results separately.';
    }, 'today');
  };
}

function pasteTasksDialog() {
  const today = FollowUp.currentDate();
  show('Paste tasks', `<div class="batch-sheet capture-list">
    <label>One task per line<textarea id="task-list" rows="4" placeholder="Check the weekend schedule&#10;Ask about class sizes"></textarea></label>
    <p class="note">Paste a list or spreadsheet: title, owner, due date (YYYY-MM-DD), separated by tabs. Blank columns use the defaults below. Checked items are skipped.</p>
    <div class="fields">
      <label>Default owner<input id="list-owner" maxlength="48" value="${esc(taskOwner || settings().owner)}" required></label>
      <label>Default due date<input id="list-date" type="date" min="0001-01-01" max="9999-12-31" value="${today}" required></label>
    </div>
    ${board().initiatives?.some(i => !i.archived) ? initiativeField() : ''}
    <div id="list-preview" class="sheet-list" tabindex="0" aria-label="New tasks"></div>
    <label class="check" hidden><input id="list-repeats" type="checkbox">Include repeats with the same title, owner and date</label>
    <div class="sheet-end row tools"><p id="list-summary" role="status"></p>
      <div class="actions"><button class="secondary" data-action="close">Cancel</button>
        <button class="primary" id="commit-list">Add tasks</button></div></div>
  </div>`);
  const list = $('#task-list'), owner = $('#list-owner'), due = $('#list-date');
  const preview = $('#list-preview'), repeats = $('#list-repeats'), summary = $('#list-summary');
  const button = $('#commit-list');
  function update(event) {
    if (event?.target !== repeats) repeats.checked = false;
    let parsed;
    const raw = list.value, name = owner.value.trim(), date = due.value;
    try {
      parsed = Workspace.taskList(raw, name, date, board().tasks);
    } catch (error) {
      preview.textContent = '';
      repeats.parentElement.hidden = button.disabled = true;
      summary.textContent = error.message;
      button.textContent = 'Add tasks';
      return;
    }
    const { rows, checked } = parsed;
    const skipped = rows.filter(row => row.duplicate).length;
    repeats.parentElement.hidden = !skipped;
    const included = rows.filter(row => !row.duplicate || repeats.checked);
    preview.innerHTML = rows.map(({ task, duplicate }) => `<div class="plan-line">
      <div><b>${esc(task.title)}</b><span class="caption"> · ${esc(task.owner)}</span></div>
      <span class="plan-date">${duplicate && !repeats.checked ? 'Repeat · skip' : task.due}</span></div>`).join('');
    summary.textContent = !rows.length && !checked ? 'Up to ' + Workspace.batchLimit + ' open tasks.' :
      [checked ? checked + ' checked' : '', !repeats.checked && skipped ? count(skipped, 'repeat') : ''].filter(Boolean).join(' · ') || 'No repeats';
    button.disabled = !included.length;
    button.textContent = 'Add ' + count(included.length, 'task');
    button.onclick = () => {
      const selected = modal.querySelector('[name=initiative]')?.value;
      saveBatch((project, previous) => {
        requireCurrent(parsed, Workspace.taskList(raw, name, date, project.tasks));
        const initiative = checkedInitiative(project, previous, selected);
        Workspace.addTasks(project, initiative ? included.map(row => ({ task: { ...row.task, initiative } })) : included);
        return 'Added ' + count(included.length, 'task') + ' to Today.';
      }, 'today');
    };
  }
  modal.querySelector('.batch-sheet').oninput = update;
  update();
}

function taskFields(task) {
  return `<label>Task<input name="taskTitle" maxlength="140" required placeholder="What happens next?" value="${esc(task?.title || '')}"></label>
    <div class="fields">
      <label>Task owner<input name="taskOwner" maxlength="48" required value="${esc(task?.owner || settings().owner)}"></label>
      <label>Due date<input name="taskDue" type="date" required min="0001-01-01" max="9999-12-31" value="${task?.due || FollowUp.currentDate()}"></label>
    </div>
    <div class="actions date-choices">${[[0, 'Today'], [1, 'Tomorrow'], [7, 'In a week']].map(([days, label]) =>
      `<button type="button" class="link" data-action="task-date" data-id="${days}">${label}</button>`).join('')}</div>
    <details class="task-planning" ${task?.planned || task?.estimate || (task?.priority && task.priority !== 2) ? 'open' : ''}>
      <summary>Plan work separately from the deadline</summary>
      <label>Work date (optional)<input type="date" name="taskPlanned" min="0001-01-01" max="9999-12-31" value="${task?.planned || ''}"></label>
      <div class="fields"><label>Priority<select name="taskPriority">${['High', 'Normal', 'Low'].map((label, i) =>
        choice(i + 1, label, task?.priority || 2)).join('')}</select></label>
        <label>Minutes (0 if unknown)<input name="taskEstimate" type="number" min="0" max="1440" step="1" value="${task?.estimate || 0}" required></label>
      </div>
    </details>`;
}

function taskDialog(id, index, initiative) {
  const task = board().tasks?.find(t => t.id === Number(id));
  const selectedIndex = task ? board().decisions.findIndex(item => item.uid === task.decision) : index;
  const initial = task?.initiative || initiative || board().decisions[selectedIndex]?.initiative;
  const origin = Portfolio.byId(board().meetings, task?.meeting);
  show(task ? 'Edit task' : 'Add task', `<form data-form="task" data-id="${task?.id || ''}">
    ${taskFields(task)}
    <label>Status<select name="taskStatus">${Workspace.taskStates.map(s => choice(s, s, task?.status)).join('')}</select></label>
    <label id="blocker">What is blocking this?<input name="blocker" required maxlength="240" value="${esc(task?.blocker || '')}"></label>
    <label>Linked decision<select name="taskLink">${choice(-1, 'Standalone task')}
      ${board().decisions.map((item, i) => choice(i, item.call + ': ' + item.title + ' · ' + item.date.slice(0, 10) + ' · ' + item.reason,
        selectedIndex)).join('')}
    </select></label>
    ${board().initiatives?.length ? initiativeField(initial) : ''}
    <p class="hint" id="task-context"></p>
    ${origin && location.hash !== '#' + meetingAnchor(origin.id) ? `<p class="note">From <a href="#${meetingAnchor(origin.id)}">${esc(origin.title)} · ${shortDate(Portfolio.dateOf(origin.at))}</a></p>` : ''}
    <div class="row"><button class="primary">${task ? 'Save task' : 'Add task'}</button>
      ${task ? `<button type="button" class="link danger" data-action="remove-task" data-id="${task.id}">Delete task</button>` : ''}</div>
  </form>`);
  const status = modal.querySelector('[name=taskStatus]');
  const link = modal.querySelector('[name=taskLink]');
  const field = modal.querySelector('[name=initiative]');
  let own = initial;
  if (field) field.onchange = () => { own = Number(field.value) || undefined; };
  link.onchange = () => {
    const fixed = board().decisions[Number(link.value)]?.initiative;
    if (field) {
      const key = fixed || own;
      if (key && ![...field.options].some(o => Number(o.value) === key)) {
        field.add(new Option(Portfolio.byId(board().initiatives, key).name + ' · Archived', key));
      }
      field.value = key || '';
      field.disabled = Boolean(fixed);
    }
    $('#task-context').textContent = fixed ? 'This task follows its decision’s initiative.' :
      'Owners are labels, not accounts. Turn on local alerts in Today → Reminders.';
  };
  link.onchange();
  const update = () => {
    $('#blocker').hidden = $('#blocker input').disabled = status.value !== 'Blocked';
  };
  status.onchange = update;
  update();
}

function saveTask(project, previous, id, data, newDecision) {
  const index = Number(data.get('taskLink'));
  const decision = newDecision || (index >= 0 ? currentDecision(previous, project, index) : null);
  if (id) requireCurrent(previous.tasks.find(t => t.id === id), project.tasks?.find(t => t.id === id));
  return Workspace.putTask(project, id, {
    title: data.get('taskTitle'), owner: data.get('taskOwner'), due: data.get('taskDue'),
    planned: data.get('taskPlanned') || null, priority: Number(data.get('taskPriority')), estimate: Number(data.get('taskEstimate')),
    status: data.get('taskStatus') || 'Open', blocker: data.get('blocker'),
    initiative: decision?.initiative || checkedInitiative(project, previous, data.get('initiative'))
  }, decision);
}

async function toggleTask(id) {
  const task = board().tasks.find(t => t.id === id);
  const status = task.completed ? 'Open' : 'Done';
  const active = app.active;
  if (!await save(project => {
    requireCurrent(task, project.tasks?.find(t => t.id === id));
    const decision = project.decisions.find(item => item.uid === task.decision);
    Workspace.putTask(project, id, { ...task, status }, decision);
  })) return;
  if (active !== app.active || modal.open) return;
  flash(task.completed ? 'Task reopened.' : 'Task completed. Find it in Today → Done.');
  (main.querySelector(`[data-action="toggle-task"][data-id="${id}"]`) ||
    main.querySelector('[data-action="task-view"][aria-pressed=true]'))?.focus({ preventScroll: true });
}

function weeklyReview() {
  const week = Planner.weekly(board(), shownDay);
  const section = (label, rows, format) => `<section class="paper agenda"><h2>${label} · ${rows.length}</h2>
    ${rows.map(row => '<div class="agenda-item"><div>' + format(row) + '</div></div>').join('') || '<p class="note">None this week.</p>'}</section>`;
  return intro('Weekly review', shortDate(week.from) + ' – ' + shortDate(week.to) + ' · All owners',
    '<button class="secondary" data-action="focus-tasks" data-id="week">Next 7 days</button><button class="primary" data-action="week-brief">Week brief</button>') +
    `<div class="spread daily">
      <div>
        ${section('Completed', week.completed, t => `<b>${esc(t.title)}</b><p>${esc(t.owner)} · ${shortDate(t.completed)}</p>`)}
        ${section('Decisions', week.decisions, d => `<b>${d.call}: ${esc(d.title)}</b><p>${esc(d.reason)}</p>`)}
      </div>
      <aside>
        ${portfolioPulse(true)}
        ${section('Measured outcomes', week.outcomes, ({ item, result }) => `<b>${esc(item.title)}</b>
          <p>${esc(FollowUp.measured(result.actual, item.plan.unit))} vs ${esc(FollowUp.target(item.plan))} · ${result.action}</p><p>${esc(result.lesson)}</p>`)}
        <section class="paper agenda"><h2>Still open</h2>
          <div class="row tools"><button class="link" data-action="focus-tasks">${week.overdue.length} overdue</button>
            <button class="link" data-action="blocked-tasks">${week.blocked.length} blocked</button>
            <button class="link" data-action="follow-ups">${count(week.reviewsDue.length, 'review')} due</button></div>
        </section>
      </aside>
    </div>`;
}

function weekBriefDialog() {
  const week = Planner.weekly(board());
  const lines = ['# ' + board().name + ' | ' + week.from + ' to ' + week.to];
  if (app.active === 'sample') lines.push('', 'Fictional demo workspace.');
  function section(name, rows, format) {
    lines.push('', '## ' + name + ' (' + rows.length + ')', ...rows.map(row => '- ' + FollowUp.plain(format(row))));
  }
  section('Completed', week.completed, t => t.title + ' | ' + t.owner + ' | ' + t.completed);
  section('Decisions', week.decisions, d => d.call + ': ' + d.title + ' | ' + d.reason);
  section('Outcomes', week.outcomes, ({ item, result }) => item.title + ' | ' + FollowUp.measured(result.actual, item.plan.unit) +
    ' vs ' + FollowUp.target(item.plan) + ' | ' + result.action + ': ' + result.lesson);
  section('Blocked', week.blocked, t => t.title + ' | ' + t.owner + ' | ' + t.blocker);
  section('Other overdue work', week.overdue.filter(t => !t.blocker), t => t.title + ' | ' + t.owner + ' | ' + t.due);
  section('Reviews due', week.reviewsDue, ({ item }) => item.title + ' | ' + item.plan.owner + ' | ' + item.plan.due);
  briefDialog('Week brief', 'desk-week-' + week.to, lines.join('\n') + '\n' + portfolioDigest(week.to), shortDate(week.from) + ' – ' + shortDate(week.to));
}

function dayDialog() {
  const today = FollowUp.currentDate();
  briefDialog('Day brief', 'desk-' + today, FollowUp.dayBrief(board(), today) + portfolioDigest(today), shortDate(today));
}

function briefDialog(title, file, body, dates) {
  show(title, `<p class="note">All owners · ${dates}. Open work stays on Today until you close it. No source quotes included.</p>
    <pre class="digest" tabindex="0">${esc(body)}</pre>
    <div class="actions"><button class="secondary" id="copy-day">Copy</button><button class="primary" id="download-day">Download Markdown ↓</button></div>
    <p class="note" id="copy-status" role="status"></p>`);
  connectBrief(file, () => body);
}

function connectBrief(file, contents) {
  $('#download-day').onclick = () => download(file + '.md', contents(), 'text/markdown');
  $('#copy-day').onclick = async () => {
    const status = $('#copy-status');
    try {
      await navigator.clipboard.writeText(contents());
      status.textContent = 'Copied to clipboard.';
    } catch {
      status.textContent = 'Clipboard unavailable. Select the text above or download the brief.';
    }
  };
}

function notificationAccess() {
  return window.isSecureContext && typeof window.Notification?.requestPermission === 'function'
    ? Notification.permission : 'unsupported';
}

async function checkReminders() {
  const desk = app.active;
  const setting = app.reminders?.[desk];
  const now = new Date();
  if (!Reminders.ready(setting, now) || notificationAccess() !== 'granted') return;
  let day;
  try {
    const claim = await store.claimReminder(desk, now);
    day = claim.day;
    if (app.reminders?.[desk] === setting) app.reminders[desk] = claim.setting;
  } catch {
    if (desk === app.active) flash('Could not check reminders. Open Today to see what is due.');
    return;
  }
  if (!day || desk !== app.active) return;
  const title = desk === 'sample' ? 'Decision Desk · Kiln Club demo' : 'Decision Desk · My desk';
  const body = Reminders.summary(day);
  const fallback = () => {
    if (desk === app.active) flash(title + ': ' + body + '. Browser alert unavailable.');
  };
  try {
    const notice = new Notification(title, { body, tag: 'decision-desk-' + desk + '-' + day.date });
    notice.onerror = fallback;
    notice.onclick = () => {
      notice.close();
      window.focus();
      if (modal.open || writing || app.active !== desk) return;
      resetTaskFilters();
      go('today');
    };
  } catch {
    fallback();
  }
}

function reminderDialog() {
  const desk = app.active;
  const project = board();
  const saved = app.reminders?.[desk]?.time;
  const access = notificationAccess();
  const blocked = access === 'denied' || access === 'unsupported';
  const enabled = Reminders.validTime(saved) && access === 'granted';
  const status = access === 'denied' ? 'Notifications blocked. Allow them in site settings or use the calendar.' :
    access === 'unsupported' ? 'Browser alerts unavailable. Use the calendar instead.' :
    enabled ? 'On at ' + saved + ' in this browser.' : 'Off. Only this browser will be notified.';
  show('Reminders', `<p class="note">${esc(project.name)}${desk === 'sample' ? ' (demo)' : ''} · All owners. Tasks, outcome reviews, goals, meeting check-ins and blockers older than ${count(settings().escalate, 'day')}.</p>
    <label>Remind me at (local time)<input id="reminder-time" type="time" required value="${Reminders.validTime(saved) ? saved : '09:00'}"></label>
    <section class="manage">
      <h3>While this desk is open</h3>
      <p>${status}</p>
      <p class="note">One alert per day if work needs attention. Counts only. If the tab is asleep, it catches up when you return that day.</p>
      <div class="actions">
        <button class="primary" id="enable-alert" ${blocked ? 'disabled' : ''}>${enabled ? 'Save time' : 'Turn on browser alerts'}</button>
        ${saved ? '<button class="secondary" id="disable-alert">Turn off</button>' : ''}
      </div>
    </section>
    <section class="manage">
      <h3>When the desk is closed</h3>
      <p id="calendar-preview" role="status"></p>
      <label class="check"><input id="calendar-titles" type="checkbox">Include task, decision, meeting and goal titles</label>
      <p class="note">Import this snapshot into your calendar and check its alerts. Later changes won’t sync.</p>
      <button class="secondary" id="download-calendar">Download calendar (.ics) ↓</button>
    </section>`);
  const time = $('#reminder-time');
  const enable = $('#enable-alert');
  const disable = $('#disable-alert');
  const exportButton = $('#download-calendar');
  const preview = $('#calendar-preview');
  let days;
  function update() {
    const valid = Reminders.validTime(time.value);
    days = valid ? Reminders.calendarDays(project, time.value, new Date()) : [];
    enable.disabled = blocked || !valid || (enabled && saved === time.value);
    exportButton.disabled = !days.length;
    preview.textContent = !valid ? 'Choose a time in hours and minutes.' : !days.length ?
      'No upcoming work, goals or meetings yet.' :
      count(days.length, 'reminder') + ' · First: ' + shortDate(days[0].date) + ' at ' + time.value + ' · ' + Reminders.summary(days[0]);
  }
  time.oninput = update;
  update();

  async function configure(value) {
    if (value && notificationAccess() !== 'granted') {
      enable.disabled = true;
      let permission;
      try { permission = await Notification.requestPermission(); } catch { permission = 'unsupported'; }
      if (!modal.open || !enable.isConnected || desk !== app.active) return;
      if (permission !== 'granted') {
        enable.disabled = permission !== 'default';
        reportError('Browser alerts were not enabled. Allow notifications in site settings or use the calendar file.');
        return;
      }
    }
    if (!await save((_, previous, state) => {
      state.reminders ??= {};
      const latest = state.reminders[desk];
      requireCurrent(saved, latest?.time);
      state.reminders[desk] = { time: value, last: latest?.last };
    }, 'reminders')) {
      update();
      return;
    }
    modal.close();
    flash(value ? 'Browser reminders on at ' + value + ' for ' + project.name + '.' : 'Browser reminders off for ' + project.name + '.');
  }
  enable.onclick = () => configure(time.value);
  if (disable) disable.onclick = () => configure(null);
  exportButton.onclick = () => {
    try {
      const now = new Date();
      const current = Reminders.calendarDays(project, time.value, now);
      if (current[0]?.date !== days[0]?.date) {
        update();
        reportError('That time has passed. Check the new first reminder, then download again.');
        return;
      }
      const latest = store.read()[desk];
      requireCurrent(days, Reminders.calendarDays(latest, time.value, now));
      const body = Reminders.calendar(latest.name, days, time.value, $('#calendar-titles').checked, now);
      modal.querySelector('[role=alert]')?.remove();
      download('decision-desk-' + desk + '.ics', body, 'text/calendar;charset=utf-8');
    } catch {
      reportError('Could not export the current schedule. Close and reopen Reminders to refresh it.');
    }
  };
}
