'use strict';

function waitingDialog() {
  const today = FollowUp.currentDate();
  const rows = FollowUp.waiting(board(), today);
  const owners = [...new Set(rows.map(r => r.task.owner))];
  show('Waiting on', `<div class="batch-sheet">
    <p class="note">Other owners’ open work and requests you’re tracking. An assignment isn’t a sent request. Escalations appear after ${settings().responseDays ?? 7} days without a logged reply, once a check-in is due.</p>
    <div class="fields"><label>Owner<select id="waiting-owner">${choice('', 'All owners')}${owners.map(o => choice(o, o)).join('')}</select></label>
      <label>Show<select id="waiting-scope">${choice('all', 'All delegated work')}${choice('due', 'Follow-ups due')}${choice('late', 'Overdue tasks')}${choice('escalate', 'Escalations')}</select></label></div>
    <p class="note" role="status" id="waiting-count"></p>
    <div class="sheet-list" id="waiting-rows"></div>
    <div class="actions"><button class="secondary" data-action="task">+ Add task</button>
      <button class="link" data-action="preferences">Change escalation threshold</button></div></div>`);
  const filter = $('#waiting-scope');
  const owner = $('#waiting-owner');
  const render = () => {
    const visible = rows.filter(r => (!owner.value || r.task.owner === owner.value) &&
      (filter.value === 'all' || (filter.value === 'late' ? r.task.due < today : r[filter.value])));
    $('#waiting-count').textContent = count(visible.length, 'commitment') + ' · ' +
      count(visible.filter(r => r.due).length, 'follow-up') + ' due · ' + count(visible.filter(r => r.escalate).length, 'escalation');
    $('#waiting-rows').innerHTML = visible.map(({ task: t, status, due, escalate }) => `
      <div class="plan-line"><div><button class="work-title" data-action="task" data-id="${t.id}">${esc(t.title)}</button>
        <p class="caption">${esc(t.owner)} · Due ${shortDate(t.due)}${t.due < today ? ' · Overdue' : ''}
          ${t.initiative ? initiativeLink(t.initiative) : ''}</p>
        <p class="${due ? 'danger' : 'caption'}">${esc(status)}${t.followUp?.nudged ? ' · Nudged ' + shortDate(t.followUp.nudged) : ''}</p></div>
        <button class="secondary" data-action="request" data-id="${t.id}">${escalate ? 'Draft escalation' : !t.followUp || t.followUp.replied ? 'Track request' : 'Follow up'}</button>
      </div>`).join('') || '<p class="note">No matching work. Give a task another owner to track it here.</p>';
  };
  filter.onchange = owner.onchange = render;
  render();
}

function requestDialog(id) {
  const today = FollowUp.currentDate();
  const row = FollowUp.waiting(board(), today).find(r => r.task.id === id);
  if (!row) return reportError('This task is no longer waiting for an owner.');
  const { task, status, escalate } = row;
  const log = task.followUp, pending = log && !log.replied;
  const actions = pending ? [['edit', 'Update check-in'], ['nudged', 'I followed up today'],
    ['escalated', 'I escalated today'], ['replied', 'I received a reply today'], ['stop', 'Stop tracking']] :
    [['asked', 'Log a request'], ...(log ? [['stop', 'Clear response history']] : [])];
  const form = deskEditor('Track a request', `<div><b>${esc(task.title)}</b>
    <p class="caption">${esc(task.owner)} · Due ${shortDate(task.due)} · ${esc(status)}</p>
    ${log ? `<p class="caption">${[['asked', 'Asked'], ['nudged', 'Followed up'], ['escalated', 'Escalated'], ['replied', 'Replied']]
    .filter(([k]) => log[k]).map(([k, label]) => label + ' ' + shortDate(log[k])).join(' · ')}</p>` : ''}</div>
    <div class="fields">
      <label>Draft<select name="audience">${choice('owner', 'Owner follow-up', !escalate ? 'owner' : '')}
        ${choice('manager', 'Escalation', escalate ? 'manager' : '')}</select></label>
      <label>Manager (optional)<input name="manager" maxlength="48" value="${esc(log?.manager || '')}"></label></div>
    <label>Editable draft<textarea id="request-draft" rows="6"></textarea></label>
    <div class="row tools"><button type="button" class="secondary" id="copy-request">Copy draft</button><span id="draft-status" role="status" class="caption">Nothing is sent or logged.</span></div>
    <fieldset><legend>Record what happened</legend>
      <label>Action<select name="change">${actions.map(([code, label]) => choice(code, label)).join('')}</select></label>
      <div class="fields">
        <label>Asked on<input name="asked" type="date" required value="${pending ? log.asked : today}" max="${today}" min="0001-01-01"></label>
        <label>Next check-in<input name="next" type="date" required value="${pending ? log.next : FollowUp.later(3)}" min="0001-01-01" max="9999-12-31"></label>
      </div>
      <p class="note">Saving logs the selected action, not the draft text. A reply doesn’t complete the task. A new request replaces the previous request.</p>
    </fieldset>
    <div class="actions"><button type="button" class="secondary" data-action="waiting">Back to list</button>
      <button class="primary">Save tracking</button></div>`, data => saveBatch((project, previous) => {
    const current = Portfolio.byId(project.tasks, id);
    requireCurrent(task, current);
    requireCurrent(previous.preferences, project.preferences);
    if (today !== FollowUp.currentDate()) throw new DeskError('It’s a new day. Reopen this request.');
    const action = data.get('change');
    if (action === 'stop') delete current.followUp;
    else {
      const record = pending ? { ...log } : { asked: data.get('asked') };
      record.manager = data.get('manager');
      if (action !== 'replied') record.next = data.get('next');
      if (record.next < record.asked) throw new DeskError('Choose a check-in on or after the request date.');
      if (['nudged', 'escalated', 'replied'].includes(action)) record[action] = today;
      current.followUp = record;
    }
    return action === 'stop' ? 'Tracking removed. Task unchanged.' : 'Updated follow-up for ' + current.owner + '. No message sent.';
  }, 'today', taskFilters()));
  const { manager, audience, asked, next, change } = form.elements;
  const draft = $('#request-draft');
  const note = $('#draft-status');
  const edits = new Map();
  draft.oninput = () => {
    edits.set(audience.value, draft.value);
    note.textContent = 'Edited. Not logged or sent.';
  };
  const update = () => {
    draft.value = edits.get(audience.value) ?? FollowUp.draftRequest(board(), task, audience.value === 'manager', manager.value.trim());
    note.textContent = edits.has(audience.value) ? 'Your edits are kept. Check the greeting before copying.' : 'Nothing is sent or logged.';
  };
  audience.onchange = update;
  manager.oninput = () => { if (audience.value === 'manager') update(); };
  update();
  $('#copy-request').onclick = async () => {
    try { await navigator.clipboard.writeText(draft.value); note.textContent = 'Copied. Not logged or sent.'; }
    catch { draft.select(); note.textContent = 'Use your copy shortcut.'; }
  };
  change.onchange = () => {
    const hidden = ['stop', 'replied'].includes(change.value);
    asked.disabled = Boolean(pending) || hidden;
    next.disabled = hidden;
    next.value = ['nudged','escalated'].includes(change.value) ? FollowUp.later(3) : pending ? log.next : FollowUp.later(3);
  };
  change.onchange();
}
