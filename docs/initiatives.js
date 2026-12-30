'use strict';

function currentRecord(type) {
  const match = new RegExp('^#' + type + '-(sample|own)-([1-9]\\d{0,14})$').exec(location.hash);
  if (!match || match[1] !== app.active) return null;
  return Portfolio.byId(type === 'initiative' ? board().initiatives : board().meetings, Number(match[2]));
}

function deskEditor(title, contents, submit) {
  show(title, `<form class="desk-editor">${contents}</form>`);
  const form = modal.querySelector('form');
  form.onsubmit = event => {
    event.preventDefault();
    event.stopPropagation();
    const data = new FormData(form);
    if (event.submitter?.formNoValidate) return submit(data, event.submitter);
    for (const field of form.elements) {
      if (!field.matches('input:enabled,textarea:enabled,select:enabled') || !field.name) continue;
      if (field.required && !field.value.trim()) {
        field.setCustomValidity('Enter more than spaces.');
        field.reportValidity();
        return;
      }
      if (field.type !== 'checkbox') data.set(field.name, field.value.trim());
    }
    submit(data, event.submitter);
  };
  return form;
}

function uniqueName(rows, id, name) {
  if (rows?.some(row => row.id !== id && row.name.toLowerCase() === name.toLowerCase())) {
    throw new DeskError('That name is already in use. Choose another name.');
  }
}

function initiativeField(id, required = false) {
  const choices = (board().initiatives || []).filter(i => !i.archived || i.id === id);
  return `<label>Initiative<select name="initiative" ${required ? 'required' : ''}>
    ${choice('', required ? 'Choose an initiative…' : 'No initiative')}
    ${choices.map(i => choice(i.id, i.name + (i.archived ? ' · Archived' : ''), id)).join('')}
  </select></label>`;
}

function checkedInitiative(project, previous, value) {
  if (!value) return null;
  const id = Number(value);
  const item = Portfolio.byId(project.initiatives, id);
  if (!item) throw new DeskError('This initiative is no longer available.');
  requireCurrent(Portfolio.byId(previous.initiatives, id), item);
  return id;
}

function initiativeLink(id) {
  const item = Portfolio.byId(board().initiatives, id);
  return item ? `<a class="source-link" href="#${initiativeAnchor(id)}">${esc(item.name)}${item.archived ? ' · Archived' : ''} →</a>` : '';
}

function goalFields(goal) {
  const fixed = goal?.readings.length;
  return `<label>Goal name<input name="goalName" value="${esc(goal?.name || '')}" required maxlength="96" placeholder="Reduce time to pickup"></label>
    <div class="fields target">
      <label>Direction<select name="direction" ${fixed ? 'disabled' : ''}>${FollowUp.directions.map(d => choice(d, d, goal?.direction)).join('')}</select></label>
      <label>Target<input name="target" type="number" min="-1000000000000" max="1000000000000" step="any" required
        ${fixed ? 'readonly' : ''} value="${goal?.target ?? ''}"></label>
      <label>Unit<input name="unit" maxlength="24" required ${fixed ? 'readonly' : ''} value="${esc(goal?.unit || '')}" placeholder="% or days"></label>
    </div>
    <label>Target date<input name="goalDue" type="date" required min="0001-01-01" max="9999-12-31" value="${goal?.due || FollowUp.later(30)}" ${fixed ? 'readonly' : ''}></label>
    ${fixed ? '<p class="hint">The target stays fixed after the first reading. Start a new goal to change it.</p>' : ''}`;
}

function putGoal(project, data, goal) {
  const name = data.get('goalName');
  uniqueName(project.goals, goal?.id, name);
  if (!goal) {
    goal = { id: Workspace.nextId(project), readings: [], archived: false };
    (project.goals ??= []).push(goal);
  }
  goal.name = name;
  if (!goal.readings.length) Object.assign(goal, { direction: data.get('direction'), unit: data.get('unit'),
    target: Number(data.get('target')), due: data.get('goalDue') });
  return goal.id;
}

function initiativeDialog(id) {
  const item = Portfolio.byId(board().initiatives, id);
  const goals = (board().goals || []).filter(g => !g.archived || g.id === item?.goal);
  let savedId;
  const form = deskEditor(item ? 'Edit initiative' : 'New initiative', `
    <label>Initiative name<input name="name" maxlength="80" required value="${esc(item?.name || '')}" placeholder="Weekend pickup pilot"></label>
    <label>Lead<input name="owner" maxlength="48" required value="${esc(item?.owner || settings().owner)}"></label>
    <label>Brief (optional)<textarea name="brief" rows="3" maxlength="1000" placeholder="Why this matters, constraints and scope">${esc(item?.brief || '')}</textarea></label>
    <label>Goal<select name="goal">${choice('', 'No goal yet')}
      ${goals.map(g => choice(g.id, g.name + (g.archived ? ' · Archived' : ''), item?.goal)).join('')}
      ${choice('new', '+ Create a goal')}</select></label>
    <fieldset id="new-goal" hidden disabled><legend>New goal</legend>${goalFields()}</fieldset>
    ${item ? `<label class="check"><input type="checkbox" name="archived" ${item.archived ? 'checked' : ''}>Archive initiative</label>
      <p class="hint">Pauses meetings, repeat schedules and automatic picks. Existing tasks, reviews and shared goals stay live. Repeats catch up when restored.</p>` : ''}
    <button class="primary">${item ? 'Save initiative' : 'Create initiative'}</button>`, data => {
    saveBatch((project, previous) => {
      const current = Portfolio.byId(project.initiatives, id);
      requireCurrent(item, current);
      uniqueName(project.initiatives, id, data.get('name'));
      const goal = data.get('goal');
      const goalId = goal === 'new' ? putGoal(project, data) : Number(goal) || null;
      if (goalId && goal !== 'new') requireCurrent(Portfolio.byId(previous.goals, goalId), Portfolio.byId(project.goals, goalId));
      const row = current || { id: Workspace.nextId(project), created: FollowUp.currentDate() };
      Object.assign(row, { name: data.get('name'), owner: data.get('owner'), brief: data.get('brief'),
        goal: goalId, archived: data.has('archived') });
      if (!current) (project.initiatives ??= []).push(row);
      savedId = row.id;
      return row.archived ? 'Initiative archived. Open tasks and goals are unchanged.' : 'Initiative saved.';
    }, () => initiativeAnchor(savedId));
  });
  form.elements.goal.onchange = () => {
    $('#new-goal').hidden = $('#new-goal').disabled = form.elements.goal.value !== 'new';
  };
}

function goalDialog(id) {
  const goal = Portfolio.byId(board().goals, id);
  deskEditor(goal ? 'Edit goal' : 'New goal', goalFields(goal) + `
    ${goal ? `<label class="check"><input type="checkbox" name="archived" ${goal.archived ? 'checked' : ''}>Archive goal and stop reminders</label>` : ''}
    <button class="primary">Save goal</button>`, data => saveBatch(project => {
    const current = Portfolio.byId(project.goals, id);
    requireCurrent(goal, current);
    putGoal(project, data, current);
    if (current) current.archived = data.has('archived');
    return 'Goal saved. Link initiatives to this goal from Edit initiative.';
  }, 'portfolio'));
}

function readingDialog(id) {
  const goal = Portfolio.byId(board().goals, id);
  const today = FollowUp.currentDate();
  const { latest, future } = Portfolio.readingsAsOf(goal, today);
  const date = `<label>Measured on<input name="day" type="date" min="${latest?.day || '0001-01-01'}" max="${today}" value="${today}" required></label>`;
  if (future) {
    return deskEditor('Correct reading date', `<p><b>${esc(goal.name)}</b> · ${esc(FollowUp.measured(future.value, goal.unit))} on ${shortDate(future.day)}</p>
      <p class="note">This reading is in the future and doesn’t count yet. Check your local date or correct the measurement date before adding more readings.</p>
      ${date}<button class="primary">Save corrected date</button>`, data => saveBatch(project => {
      const current = Portfolio.byId(project.goals, id);
      requireCurrent(goal, current);
      if (future.day <= FollowUp.currentDate()) throw new DeskError('This reading is no longer in the future. Reopen the goal.');
      Portfolio.byId(current.readings, future.id).day = data.get('day');
      return 'Reading date corrected for ' + goal.name + '.';
    }, 'portfolio'));
  }
  deskEditor('Log a reading', `<p><b>${esc(goal.name)}</b> · ${esc(FollowUp.target(goal))} by ${shortDate(goal.due)}</p>
    <div class="fields"><label>Actual (${esc(goal.unit)})${numberField('actual', '0')}</label>
    ${date}</div>
    <label>Source or explanation (optional)<textarea name="note" maxlength="300" rows="2"></textarea></label>
    <p class="hint">Appends a reading for every initiative sharing this goal. Task progress stays separate.</p>
    <button class="primary">Save reading</button>`, data => saveBatch(project => {
    const current = Portfolio.byId(project.goals, id);
    requireCurrent(goal, current);
    current.readings.push({ id: Workspace.nextId(project), day: data.get('day'), value: Number(data.get('actual')), note: data.get('note') });
    return 'Reading saved for ' + goal.name + '.';
  }, view === 'portfolio' ? location.hash.slice(1) : 'portfolio'));
}

function goalCard(goal, links = false) {
  const { latest, previous, future, label, alert } = Portfolio.goalStatus(goal, shownDay, settings().stale);
  const delta = previous && Number((latest.value - previous.value).toFixed(6));
  const initiatives = (board().initiatives || []).filter(i => i.goal === goal.id);
  return `<article class="goal-row" id="goal-${goal.id}">
    <div class="row tools"><b>${esc(goal.name)}${goal.archived ? ' · Archived' : ''}</b>
      <button class="link" data-action="edit-goal" data-id="${goal.id}">Edit goal</button></div>
    <p class="caption">Target · ${esc(FollowUp.target(goal))} by ${shortDate(goal.due)}</p>
    <p class="goal-reading">${latest ? `<strong>${esc(FollowUp.measured(latest.value, goal.unit))}</strong> on ${shortDate(latest.day)} · ` : ''}${label}</p>
    ${previous ? `<p class="caption">${delta > 0 ? '+' : ''}${esc(FollowUp.measured(delta, goal.unit === '%' ? 'percentage points' : goal.unit))} since ${shortDate(previous.day)}</p>` : ''}
    ${alert ? `<p class="danger">${esc(alert)}</p>` : ''}
    ${links ? `<div class="goal-links">${initiatives.map(i => initiativeLink(i.id)).join('') || '<span class="caption">No initiatives linked</span>'}</div>` : ''}
    ${future ? `<p class="danger">Future readings don’t count until their measurement date.</p>
      <button class="link" data-action="reading" data-id="${goal.id}">Correct reading date</button>` : ''}
    ${goal.readings.length ? `<details><summary>Reading history · ${goal.readings.length}</summary>${[...goal.readings].reverse().map(r =>
      `<p>${shortDate(r.day)} · <b>${esc(FollowUp.measured(r.value, goal.unit))}</b>${r.note ? ' · ' + esc(r.note) : ''}</p>`).join('')}</details>` : ''}
    ${goal.archived || future ? '' : `<button class="link" data-action="reading" data-id="${goal.id}">+ Log reading</button>`}
  </article>`;
}

function portfolioPage() {
  const rows = Portfolio.overview(board(), shownDay);
  if (location.hash.startsWith('#initiative-')) {
    const item = currentRecord('initiative');
    return item ? initiativePage(rows.find(r => r.initiative.id === item.id)) :
      empty('Initiative not on this desk', 'Switch desks or open an existing initiative.', '<a href="#portfolio">Open portfolio →</a>');
  }
  const active = rows.filter(r => !r.initiative.archived);
  const goals = board().goals || [];
  const live = goals.filter(g => !g.archived);
  const archived = rows.filter(r => r.initiative.archived);
  const past = goals.filter(g => g.archived);
  const flags = active.filter(r => r.flags.length);
  const list = ({ initiative: i, work, last, flags, next, goal }) => `<article class="initiative-row">
    <div class="row tools"><a href="#${initiativeAnchor(i.id)}">${esc(i.name)} →</a>
      <span class="caption">${esc(i.owner)} · ${work.open.length} open · ${work.done.length} done</span></div>
    <p class="caption">${goal ? esc(goal.name) + (goal.archived ? ' · Archived goal' : '') : 'No goal linked'} · Last activity ${shortDate(last)}</p>
    ${!i.archived && flags.length ? `<p class="danger">${esc(flags[0])}${flags.length > 1 ? ' · +' + (flags.length - 1) + ' more' : ''}</p>` : ''}
    ${!i.archived ? `<div class="row tools"><span class="caption">${next ? 'Next: ' + esc(next.title) + ' · ' + shortDate(next.next) :
      work.open.length ? 'Next due: ' + shortDate(work.open[0].due) : 'No upcoming meeting'}</span>
      <button class="link" data-action="prep" data-id="${i.id}">Prepare →</button></div>` : ''}
  </article>`;
  return intro('Portfolio', `${count(active.length, 'active initiative')} · ${flags.length} need attention · ${count(live.length, 'active goal')}`,
    `<button class="secondary" data-action="delivery">What if?</button>
    <button class="secondary" data-action="preferences">Customize desk</button>
    <button class="secondary" data-action="goal">+ New goal</button>
    <button class="primary" data-action="initiative">+ New initiative</button>`) +
    `<div class="spread daily portfolio">
      <div><section class="paper"><div class="row tools"><h2>Initiatives</h2>
      ${active.length ? '<button class="link" data-action="brief">Portfolio brief →</button>' : ''}</div>
      ${active.length ? [...flags, ...active.filter(r => !r.flags.length)].map(list).join('') :
        empty('Start with a responsibility', app.active === 'sample' && !archived.length ?
          'Your saved Kiln Club data predates the sample portfolio. Open the desk in a private window to try the Studio check-in without changing your saved work.' :
          'Name the work you own. Link a goal now or later, then capture a meeting or make the first decision.',
          '<button class="link" data-action="initiative">Create an initiative →</button>')}
      </section>
      ${archived.length ? `<details class="paper"><summary>Archived initiatives · ${archived.length}</summary>${archived.map(list).join('')}</details>` : ''}</div>
      <aside><section class="paper"><h2>Goals</h2>
        ${live.map(g => goalCard(g, true)).join('') || '<p class="note">Track one outcome across several initiatives. Completing a task won’t change a reading.</p>'}
      </section>
      ${past.length ? `<details class="paper"><summary>Archived goals · ${past.length}</summary>${past.map(g => goalCard(g, true)).join('')}</details>` : ''}</aside>
    </div>`;
}

function portfolioPulse(advice) {
  const project = board();
  const next = Portfolio.upcoming(project)[0];
  if (advice) {
    const active = project.initiatives?.some(i => !i.archived);
    const rows = advice.filter(a => a.kind !== 'review').map(a => a.summary ? { ...a, reason: a.summary } : a);
    if (next && !rows.some(a => a.action === 'prep-thread')) {
      rows.push({ title: next.title, reason: 'Next meeting · ' + shortDate(next.next),
        action: 'prep-thread', id: next.id, label: 'Prepare' });
    }
    const visible = rows.slice(0, 2);
    return `<section class="paper agenda desk-pulse">
      <div class="row tools"><h2>What needs me?</h2><button class="link" data-action="ask">Ask the desk →</button></div>
      ${visible.map(suggestionRow).join('') || `<p class="note">${active ? 'No other pressing follow-ups.' :
        'Connect a goal to meeting notes, decisions and work in an initiative.'}</p>`}
      ${rows.length > visible.length ? `<details><summary>${rows.length - visible.length} more to check</summary>
        ${rows.slice(visible.length).map(suggestionRow).join('')}</details>` : ''}
      <div class="actions">${active ? '<button class="link" data-action="capture">Capture meeting</button>' :
        '<button class="link" data-action="initiative">+ New initiative</button>'}
        <button class="link" data-action="direct">Record a decision</button></div></section>`;
  }
  const active = Portfolio.overview(project, shownDay).filter(r => !r.initiative.archived);
  const goals = (project.goals || []).filter(g => !g.archived && g.due <= shownDay &&
    !Portfolio.goalStatus(g, shownDay, settings().stale).met);
  if (!active.length && !goals.length) return '';
  const meeting = next && `<div class="agenda-item">
    <div><b>${esc(next.title)}</b><p>${next.next < shownDay ? 'Overdue · ' : next.next === shownDay ? 'Today · ' : ''}${shortDate(next.next)} · ${esc(Portfolio.byId(project.initiatives, next.initiative).name)}</p></div>
    <button class="link" data-action="prep-thread" data-id="${next.id}">Prepare →</button></div>`;
  return `<section class="paper agenda desk-pulse">
    <div class="row tools"><h2>Portfolio</h2><a href="#portfolio">View all →</a></div>
    ${meeting || ''}
    ${goals.length ? `<div class="agenda-item"><div><b>${count(goals.length, 'goal')} due</b><p>${esc(goals[0].name)}</p></div>
      <button class="link" data-action="reading" data-id="${goals[0].id}">Log reading</button></div>` : ''}
    ${active.map(row => `<div class="agenda-item"><div><b>${esc(row.initiative.name)}</b>
      <p>${esc(row.flags[0] || 'No open flags')}${row.goal ? ' · ' + esc(row.target.label) : ''}</p></div>
      <a href="#${initiativeAnchor(row.initiative.id)}">Open →</a></div>`).join('')}
    <div class="actions"><button class="link" data-action="capture">Capture meeting</button>
      <button class="link" data-action="direct">Record decision</button></div>
  </section>`;
}

function portfolioDigest(today) {
  const rows = Portfolio.overview(board(), today).filter(r => !r.initiative.archived);
  if (!rows.length) return '';
  const lines = rows.map(({ initiative, flags, target, goal, next }) => {
    const actual = target?.latest;
    return '- ' + FollowUp.plain([initiative.name, initiative.owner,
      goal && goal.name + ': ' + (actual ? FollowUp.measured(actual.value, goal.unit) + ' on ' + actual.day : 'Not measured') +
        ' vs ' + FollowUp.target(goal) + ' by ' + goal.due, ...flags, next && next.title + ' on ' + next.next].filter(Boolean).join(' | '));
  });
  return '\n## Portfolio\n\n' + lines.join('\n') + '\n';
}

function initiativePage(row) {
  const { initiative: i, work, flags, goal, meetings, decisions } = row;
  const sources = new Map(decisions.map(d => [d.uid, d]));
  const action = (name, label, style = 'link') => `<button class="${style}" data-action="${name}" data-id="${i.id}">${label}</button>`;
  return intro(esc(i.name), `<a href="#portfolio">Portfolio</a> / ${esc(i.owner)}${i.archived ? ' · Archived' : ''}`,
    action('initiative', 'Edit initiative', 'secondary') + action('brief', 'Create brief', 'secondary') +
    (i.archived ? '' : action('prep', 'Prepare meeting', 'primary'))) +
    `<div class="spread daily portfolio">
      <div>
        <section class="paper">
          <div class="row tools"><h2>Commitments · ${work.open.length} open</h2>${i.archived ? '' : action('initiative-task', '+ Add task')}</div>
          ${work.open.map(t => taskRow(t, sources.get(t.decision))).join('') || '<p class="note">No open work. Add a task or capture commitments from a meeting.</p>'}
          ${work.done.length ? `<details><summary>Completed · ${work.done.length}</summary>${work.done.map(t => taskRow(t, sources.get(t.decision))).join('')}</details>` : ''}
        </section>
        <section class="paper"><div class="row tools"><h2>Decisions</h2>${i.archived ? '' : action('direct', '+ Record decision')}</div>
          ${decisions.map(d => `<div class="entry"><a href="#${decisionAnchor(d.uid)}">${esc(d.title)} →</a>
            <p>${esc(d.reason)}</p><p class="caption">${shortDate(Portfolio.dateOf(d.date))} · ${d.call}${d.plan?.due ? ' · Review ' + shortDate(d.plan.due) : ''}</p></div>`).join('') ||
          '<p class="note">Make a call here or link an existing decision from the <a href="#decisions">decision log</a>.</p>'}
        </section>
      </div>
      <aside>
        <section class="paper">
          <h2>${i.archived ? 'Archived initiative' : flags.length ? 'Needs attention' : 'No open flags'}</h2>
          ${!i.archived && flags.length ? `<ul class="attention">${flags.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}
          ${i.brief ? `<p class="verbatim">${esc(i.brief)}</p>` : ''}
          ${goal ? goalCard(goal) : '<p class="note">No goal linked. Edit this initiative to add one.</p>'}
        </section>
        <section class="paper"><div class="row tools"><h2>Meetings</h2>${i.archived ? '' : action('capture', '+ Capture')}</div>
          ${meetings.map(m => `<div class="entry"><a href="#${meetingAnchor(m.id)}">${esc(m.title)} →</a>
            <p class="caption">${shortDate(Portfolio.dateOf(m.at))} · ${esc(m.format)}</p></div>`).join('') ||
            '<p class="note">Save decisions, actions and open questions for the next discussion.</p>'}
        </section>
      </aside>
    </div>`;
}

function preferencesDialog() {
  const p = { responseDays: 7, ...settings() };
  const field = (name, title, min, max) => `<label>${title}<input name="${name}" type="number" min="${min}" max="${max}" step="1" required value="${p[name]}"></label>`;
  deskEditor('Customize desk', `<p class="note">${esc(board().name)} only. Existing owners, dates and saved plans won’t change.</p>
    <div class="fields"><label>Default owner<input name="owner" required maxlength="48" value="${esc(p.owner)}"></label>
      <label>Default brief<select name="audience">${Workspace.audiences.map(a => choice(a, a, p.audience)).join('')}</select></label></div>
    <fieldset><legend>Day planning</legend>
      <div class="fields">${field('minutes', 'Daily minutes (0 = no limit)', 0, 1440)}${field('focus', 'Focus tasks', 1, 20)}</div>
      ${field('allowance', 'Minutes to reserve per unestimated task', 1, 1440)}
      <label class="check"><input name="autoPlan" type="checkbox" ${p.autoPlan ? 'checked' : ''}>Plan my day automatically</label>
      <p class="hint">Once a day, starting when you save or next open this desk. Only the default owner’s unblocked work with no work date. Keeps your dates and respects both limits. Adjust or undo on Today.</p>
    </fieldset>
    <fieldset><legend>Follow-through · calendar days</legend>
      ${field('escalate', 'Raise blockers older than', 0, 90)}
      ${field('responseDays', 'Escalate unanswered requests older than', 1, 90)}
      ${field('stale', 'Flag quiet initiatives and old readings after', 1, 365)}
      ${field('reviewDays', 'Suggest outcome reviews in', 1, 365)}
    </fieldset>
    <button class="primary">Save preferences</button>`, data => saveBatch((project, previous) => {
    requireCurrent(previous.preferences, project.preferences);
    project.preferences = { owner: data.get('owner'), audience: data.get('audience'), autoPlan: data.has('autoPlan') };
    for (const key of ['focus', 'minutes', 'allowance', 'escalate', 'stale', 'reviewDays', 'responseDays']) project.preferences[key] = Number(data.get(key));
    const changes = Routine.run(project, FollowUp.currentDate());
    if (changes?.added.length) return 'Desk preferences saved. Planned ' + count(changes.added.length, 'task') + ' for today.';
    return 'Desk preferences saved.';
  }, () => location.hash.slice(1) || 'today'));
}

function callFields(owner) {
  return `<label>What did you decide?<input name="callTitle" required maxlength="120" placeholder="Keep a single weekend pickup window"></label>
    <label>Why?<textarea name="reason" rows="2" required maxlength="500"></textarea></label>
    <label>Decision owner<input name="callOwner" required maxlength="48" value="${esc(owner)}"></label>
    <details><summary>Alternative and success measure</summary>
      <label>Alternative considered<textarea name="option" rows="2" maxlength="240"></textarea></label>
      <label>What would tell you it worked?<textarea name="measure" rows="2" maxlength="180"></textarea></label>
    </details>`;
}

function readCall(node) {
  const value = name => node.querySelector('[name="' + name + '"]').value.trim();
  return { title: value('callTitle'), owner: value('callOwner'), reason: value('reason'), option: value('option'), measure: value('measure') };
}

function directDialog(id) {
  let savedId;
  const form = deskEditor('Record a decision', `
    ${initiativeField(id)}
    ${callFields(settings().owner)}
    <label class="check"><input id="direct-task" type="checkbox">Add a linked commitment</label>
    <fieldset disabled hidden id="direct-delivery"><legend>Commitment</legend>${taskFields()}</fieldset>
    <label class="check"><input id="direct-target" type="checkbox">Schedule a measurable review</label>
    <fieldset disabled hidden id="direct-plan"><legend>Outcome</legend>${planFields()}</fieldset>
    <button class="primary">Save decision</button>`, data => saveBatch((project, previous) => {
    const initiative = checkedInitiative(project, previous, data.get('initiative'));
    const decision = Portfolio.decide(project, readCall(form), initiative);
    if (data.has('target')) decision.plan = makePlan(data);
    if (data.has('taskTitle')) saveTask(project, previous, null, data, decision);
    savedId = decision.uid;
    return 'Decision recorded' + (data.has('taskTitle') ? ' with a linked task.' : '.');
  }, () => decisionAnchor(savedId)));
  for (const [toggle, group] of [['#direct-task', '#direct-delivery'], ['#direct-target', '#direct-plan']]) {
    $(toggle).onchange = () => {
      $(group).disabled = $(group).hidden = !$(toggle).checked;
    };
  }
  setupRepeat();
}

function linkDecisionDialog(index) {
  const item = board().decisions[index];
  const linked = project => item.uid ? (project.tasks || []).filter(t => t.decision === item.uid) : [];
  let uid;
  deskEditor('Link decision', `<p><b>${esc(item.title)}</b></p>
    ${initiativeField(item.initiative)}
    <p class="note">This sets the initiative for the decision and all ${count(linked(board()).length, 'linked task')}. The original record won’t change.</p>
    <button class="primary">Save link</button>`, data => saveBatch((project, previous) => {
    const current = currentDecision(previous, project, index);
    requireCurrent(linked(previous), linked(project));
    const id = checkedInitiative(project, previous, data.get('initiative'));
    Workspace.assignDecision(project, current, id);
    uid = current.uid;
    return 'Updated the initiative link.';
  }, () => uid ? decisionAnchor(uid) : 'decisions'));
}
