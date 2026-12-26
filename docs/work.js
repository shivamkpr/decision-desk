'use strict';

let taskView = 'open';
let taskOwner = '';

function demoWork() {
  const project = sampleStudio();
  const pilot = Desk.record(project, 'ready', 'value', 'Explore',
    'Try reminders for two weeks before adding more storage shelves.', true);
  pilot.date = FollowUp.later(-14) + 'T10:00:00.000Z';
  pilot.plan = { owner: 'Me', phase: 'In progress', direction: 'At most', target: 4, unit: 'days',
    due: FollowUp.currentDate(), results: [] };
  project.decisions.push(pilot);
  const add = (title, owner, days, status, blocker) => Workspace.putTask(project, null,
    { title, owner, due: FollowUp.later(days), status, blocker }, pilot, FollowUp.later(blocker ? -4 : 0));
  add('Collect the pickup dates from the kiln log', 'Me', 0, 'Done');
  add('Ask three members if the reminder helped', 'Me', 2, 'Open');
  add('Compare pickup times with the previous fortnight', 'Me', 0, 'In progress');
  add('Get the weekend pickup log', 'Sam', -1, 'Blocked', 'Waiting for a copy from the weekend shift');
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
        ${source ? `<a class="source-link" href="#${decisionAnchor(source.uid)}">${source.call}: ${esc(source.title)} →</a>` : ''}</p>
      ${task.blocker ? `<p class="block-note"><b>${FollowUp.blockerLabel(task, shownDay)}</b> · ${esc(task.blocker)}</p>` : ''}
    </div>
  </div>`;
}

function taskPanel(project) {
  const tasks = project.tasks || [];
  const owners = [...new Set(tasks.map(t => t.owner))].sort();
  if (!owners.includes(taskOwner)) taskOwner = '';
  const work = FollowUp.workload(tasks.filter(t => !taskOwner || t.owner === taskOwner), shownDay);
  const sources = new Map(project.decisions.map(item => [item.uid, item]));
  const group = (title, rows) => rows.length ?
    `<section class="work-group"><h3>${title}</h3>${rows.map(t => taskRow(t, sources.get(t.decision))).join('')}</section>` : '';
  const active = rows => rows.filter(t => !t.blocker);
  const list = taskView === 'done' ? group('Completed', work.done) :
    group('Blocked', work.blocked) + (taskView === 'blocked' ? '' :
      group('Overdue', active(work.overdue)) + group('Due today', active(work.due)) + group('Upcoming', active(work.upcoming)));
  const tabs = [['open', 'Open'], ['blocked', 'Blocked'], ['done', 'Done']];
  return `<section class="paper work" aria-labelledby="tasks-heading">
    <div class="row tools"><h2 id="tasks-heading">Tasks</h2>
      ${owners.length > 1 ? `<select id="task-owner" aria-label="Filter tasks by owner">${choice('', 'All owners')}${owners.map(o => choice(o, o, taskOwner)).join('')}</select>` : ''}
    </div>
    <div class="toggle" role="group" aria-label="Task status">
      ${tabs.map(([key, label]) => `<button data-action="task-view" data-id="${key}" aria-pressed="${taskView === key}">${label} ${work[key].length}</button>`).join('')}
    </div>
    ${list || empty(!tasks.length ? 'What needs doing?' : taskView === 'open' ? 'No open tasks' :
      taskView === 'done' ? 'No completed tasks' : 'No blocked tasks',
    !tasks.length ? 'Add a task with an owner and date. Link it to a decision now or later.' :
      taskOwner ? 'Try another owner or change the status filter.' : 'Open a task to change its status.')}
  </section>`;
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

function taskFields(task) {
  return `<label>Task<input name="taskTitle" maxlength="140" required placeholder="What happens next?" value="${esc(task?.title || '')}"></label>
    <div class="fields">
      <label>Task owner<input name="taskOwner" maxlength="48" required value="${esc(task?.owner || 'Me')}"></label>
      <label>Due date<input name="taskDue" type="date" required min="0001-01-01" max="9999-12-31" value="${task?.due || FollowUp.currentDate()}"></label>
    </div>
    <div class="actions date-choices">${[[0, 'Today'], [1, 'Tomorrow'], [7, 'In a week']].map(([days, label]) =>
      `<button type="button" class="link" data-action="task-date" data-id="${days}">${label}</button>`).join('')}</div>`;
}

function taskDialog(id, index) {
  const task = board().tasks?.find(t => t.id === Number(id));
  const selectedIndex = task ? board().decisions.findIndex(item => item.uid === task.decision) : index;
  show(task ? 'Edit task' : 'Add task', `<form data-form="task" data-id="${task?.id || ''}">
    ${taskFields(task)}
    <label>Status<select name="taskStatus">${Workspace.taskStates.map(s => choice(s, s, task?.status)).join('')}</select></label>
    <label id="blocker">What is blocking this?<input name="blocker" required maxlength="240" value="${esc(task?.blocker || '')}"></label>
    <label>Linked decision<select name="taskLink">${choice(-1, 'Standalone task')}
      ${board().decisions.map((item, i) => choice(i, item.call + ': ' + item.title + ' · ' + item.date.slice(0, 10) + ' · ' + item.reason,
        selectedIndex)).join('')}
    </select></label>
    <p class="hint">Owners are labels on this desk. No notifications are sent.</p>
    <div class="row"><button class="primary">${task ? 'Save task' : 'Add task'}</button>
      ${task ? `<button type="button" class="link danger" data-action="remove-task" data-id="${task.id}">Delete task</button>` : ''}</div>
  </form>`);
  const status = modal.querySelector('[name=taskStatus]');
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
    status: data.get('taskStatus') || 'Open', blocker: data.get('blocker')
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

function dayDialog() {
  const today = FollowUp.currentDate();
  const body = FollowUp.dayBrief(board(), today);
  show('Day brief', `<p class="note">All owners · ${shortDate(today)}. Open work stays on Today until you close it. No source quotes included.</p>
    <pre class="digest" tabindex="0">${esc(body)}</pre>
    <div class="actions"><button class="secondary" id="copy-day">Copy</button><button class="primary" id="download-day">Download Markdown ↓</button></div>
    <p class="note" id="copy-status" role="status"></p>`);
  $('#download-day').onclick = () => download('desk-' + today + '.md', body, 'text/markdown');
  $('#copy-day').onclick = async () => {
    const status = $('#copy-status');
    try {
      await navigator.clipboard.writeText(body);
      status.textContent = 'Copied to clipboard.';
    } catch {
      status.textContent = 'Clipboard unavailable. Select the text above or download the brief.';
    }
  };
}
