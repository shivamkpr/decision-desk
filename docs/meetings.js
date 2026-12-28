'use strict';

function meetingThread(initiative, title) {
  const key = Portfolio.seriesKey(initiative, title);
  return (board().meetings || []).find(m => Portfolio.seriesKey(m.initiative, m.title) === key);
}

function meetingsPage() {
  if (location.hash.startsWith('#meeting-')) {
    const meeting = currentRecord('meeting');
    return meeting ? meetingPage(meeting) : empty('Meeting not on this desk',
      'Switch desks or open an existing meeting.', '<a href="#meetings">Open meetings →</a>');
  }
  const upcoming = Portfolio.upcoming(board());
  const history = board().meetings || [];
  const drafts = board().drafts || [];
  const active = board().initiatives?.some(i => !i.archived);
  return intro('Meetings', 'Prepare from the last conversation. Carry decisions, questions and work into the next one.',
    active ? `<button class="secondary" data-action="prep">Prepare meeting</button>
      <button class="primary" data-action="capture">+ Capture meeting</button>` :
      '<button class="primary" data-action="initiative">+ New initiative</button>') +
    `<div class="spread daily portfolio">
      <div>
      ${drafts.length ? `<section class="paper"><h2>Saved drafts · ${drafts.length}</h2>
        ${drafts.map(d => `<article class="initiative-row"><div class="row tools">
          <b>${esc(d.session.title || 'Untitled meeting')}</b><span class="caption">Saved ${shortDate(Portfolio.dateOf(d.saved))}</span></div>
          ${initiativeLink(d.session.initiative)}
          <div class="actions"><button class="link" data-action="resume-capture" data-id="${d.id}">Resume draft</button>
            <button class="link danger" data-action="discard-capture" data-id="${d.id}">Discard</button></div></article>`).join('')}
      </section>` : ''}
      <section class="paper"><h2>Next conversations</h2>
        ${upcoming.map(m => `<article class="initiative-row"><div class="row tools">
          <a href="#${meetingAnchor(m.id)}">${esc(m.title)} →</a>
          <span class="${m.next <= shownDay ? 'danger' : 'caption'}">${m.next < shownDay ? 'Overdue · ' : m.next === shownDay ? 'Today · ' : ''}${shortDate(m.next)}</span></div>
          ${initiativeLink(m.initiative)}
          <div class="actions"><button class="link" data-action="prep-thread" data-id="${m.id}">Prepare</button>
            <button class="link" data-action="capture-thread" data-id="${m.id}">Capture next</button>
            <button class="link" data-action="schedule-meeting" data-id="${m.id}">Reschedule</button></div></article>`).join('') ||
          `<p class="note">${active ? 'Set a next date when you capture a meeting. Each series appears once.' :
            'Create an initiative first so the next meeting can pick up its decisions and actions.'}</p>`}
      </section>
      <section class="paper"><h2>Meeting history</h2>
        ${history.map(m => `<div class="entry"><a href="#${meetingAnchor(m.id)}">${esc(m.title)} →</a>
          <p class="caption">${shortDate(Portfolio.dateOf(m.at))} · ${esc(Portfolio.byId(board().initiatives, m.initiative).name)} · ${esc(m.format)}</p></div>`).join('') ||
          '<p class="note">Saved notes, decisions and tasks will appear here. Search their contents with Ctrl K.</p>'}
      </section></div>
      <aside><section class="paper"><div class="row tools"><h2>Meeting formats</h2>
        <button class="link" data-action="format">+ New format</button></div>
        <p class="note">Reuse an agenda and suggest the next check-in. You choose the date before saving.</p>
        ${[...(board().formats || []), ...Portfolio.formats].map(f => `<details class="entry"><summary>${esc(f.name)} · ${f.interval ? 'Every ' + count(f.interval, 'day') : 'One time'}</summary>
          <p class="verbatim">${esc(f.prompts)}</p>
          ${f.id ? `<button class="link" data-action="format" data-id="${f.id}">Edit format</button>` : ''}</details>`).join('')}
      </section></aside>
    </div>`;
}

// The decision log is newest first. Within a single session, use the order shown at capture.
function meetingCalls(id) {
  return board().decisions.filter(d => d.meeting === id).reverse();
}

function meetingPage(m) {
  const initiative = Portfolio.byId(board().initiatives, m.initiative);
  const latest = meetingThread(m.initiative, m.title);
  const calls = meetingCalls(m.id);
  const work = (board().tasks || []).filter(t => t.meeting === m.id);
  const sources = new Map(board().decisions.map(d => [d.uid, d]));
  const prior = board().meetings.filter(other => other !== m && other.initiative === m.initiative &&
    other.title.toLowerCase() === m.title.toLowerCase());
  return intro(esc(m.title), `<a href="#meetings">Meetings</a> / ${initiativeLink(m.initiative)} · ${shortDate(Portfolio.dateOf(m.at))} · ${esc(m.format)}`,
    `<button class="secondary" data-action="recap" data-id="${m.id}">Follow-up brief</button>` +
    (initiative.archived ? '' : `<button class="secondary" data-action="prep-thread" data-id="${latest.id}">Prepare next</button>
      <button class="primary" data-action="capture-thread" data-id="${latest.id}">Capture next</button>`)) +
    `<div class="spread daily portfolio">
      <div><section class="paper"><h2>Decisions</h2>
        ${calls.map(d => `<div class="entry"><a href="#${decisionAnchor(d.uid)}">${esc(d.title)} →</a>
          <p>${esc(d.reason)}</p><p class="caption">${esc(d.owner)}</p></div>`).join('') || '<p class="note">No linked decisions.</p>'}
      </section>
      <section class="paper"><h2>Actions · current status</h2>
        ${work.map(t => taskRow(t, sources.get(t.decision))).join('') || '<p class="note">No linked tasks.</p>'}
      </section>
      <section class="paper"><h2>Original notes</h2><p class="verbatim">${esc(m.notes || 'No notes saved.')}</p>
        <details><summary>Agenda at capture</summary><p class="verbatim">${esc(m.prompts || 'No agenda saved.')}</p></details>
      </section></div>
      <aside><section class="paper"><h2>Open questions at capture</h2>
        <p class="verbatim">${esc(m.questions || 'None recorded.')}</p>
        ${initiative.archived ? '<p class="note">Initiative archived. Meeting reminders paused.</p>' :
          latest !== m ? `<a class="source-link" href="#${meetingAnchor(latest.id)}">Open latest session →</a>` :
          `<button class="link" data-action="schedule-meeting" data-id="${m.id}">${m.next ? 'Next: ' + shortDate(m.next) + ' · Edit' : 'Schedule next meeting'}</button>`}
      </section>
      ${prior.length ? `<section class="paper"><h2>Other sessions</h2>${prior.map(other =>
        `<p><a class="source-link" href="#${meetingAnchor(other.id)}">${shortDate(Portfolio.dateOf(other.at))} · ${esc(other.format)} →</a></p>`).join('')}</section>` : ''}
      </aside>
    </div>`;
}

function formatDialog(id) {
  const format = Portfolio.byId(board().formats, id);
  deskEditor(format ? 'Edit format' : 'New meeting format', `
    <label>Format name<input name="name" required maxlength="60" value="${esc(format?.name || '')}" placeholder="Partner review"></label>
    <label>Agenda prompts<textarea name="prompts" required maxlength="1200" rows="5" placeholder="What changed?&#10;Which dependency needs help?">${esc(format?.prompts || '')}</textarea></label>
    <label>Days to next meeting (0 for one time)<input name="interval" type="number" required min="0" max="365" value="${format?.interval ?? 7}"></label>
    <p class="hint">Previous notes and saved dates never change. Choose this format in a new capture to use it.</p>
    <div class="row tools"><button class="primary">Save format</button>
      ${format ? '<button class="link danger" value="remove" formnovalidate>Delete format</button>' : ''}</div>`,
  (data, submitter) => saveBatch(project => {
    const current = Portfolio.byId(project.formats, id);
    requireCurrent(format, current);
    if (submitter?.value === 'remove') {
      project.formats = project.formats.filter(f => f.id !== id);
      return 'Deleted format. Existing sessions keep their agendas.';
    }
    uniqueName([...(project.formats || []), ...Portfolio.formats.map(f => ({ ...f, id: 0 }))], id, data.get('name'));
    const row = current || { id: Workspace.nextId(project) };
    Object.assign(row, { name: data.get('name'), prompts: data.get('prompts'), interval: Number(data.get('interval')) });
    if (!current) (project.formats ??= []).push(row);
    return 'Meeting format saved.';
  }, 'meetings'));
}

function scheduleMeetingDialog(id) {
  const meeting = Portfolio.byId(board().meetings, id);
  deskEditor('Next meeting', `<p><b>${esc(meeting.title)}</b></p>
    <label>Next date (clear to stop reminders)<input type="date" name="next" min="0001-01-01" max="9999-12-31" value="${meeting.next || ''}"></label>
    <button class="primary">Save schedule</button>`, data => saveBatch(project => {
    const latest = Portfolio.threads(project).find(m => m.id === id);
    requireCurrent(meeting, latest);
    latest.next = data.get('next') || null;
    return latest.next ? 'Next meeting scheduled.' : 'Meeting reminder removed.';
  }, location.hash.slice(1)));
}

function renderBrief(target, parts) {
  target.innerHTML = parts.map(part => `<article>
    <h2>${esc(part.title)}</h2><p class="caption">${esc(part.lead)}</p>
    <div class="brief-goal"><p>${esc(part.aim)}</p>${part.latest ? `<b>${esc(part.latest)}</b>` : ''}</div>
    ${part.sections.map(section => `<h3>${esc(section.label)}</h3>
      <ul>${section.rows.map(row => `<li>${esc(row)}</li>`).join('')}</ul>`).join('')}
  </article>`).join('');
  target.scrollTop = 0;
  $('#copy-status').textContent = '';
  return parts.map(Portfolio.markdown).join('\n');
}

function initiativeBrief(id) {
  const today = FollowUp.currentDate();
  const rows = Portfolio.overview(board(), today);
  const active = rows.filter(r => !r.initiative.archived);
  show('Create brief', `<div class="batch-sheet">
    <div class="fields"><label>Coverage<select id="brief-initiative">
      ${active.length ? choice(0, 'All active initiatives', id || 0) : ''}${(board().initiatives || []).map(i =>
      choice(i.id, i.name + (i.archived ? ' · Archived' : ''), id)).join('')}</select></label>
    <label>Audience<select id="brief-audience">${Workspace.audiences.map(a => choice(a, a, settings().audience)).join('')}</select></label></div>
    <p class="note" id="brief-description"></p>
    <div class="brief-body" tabindex="0" id="brief-body"></div>${briefButtons()}
  </div>`);
  const audience = $('#brief-audience');
  let body;
  const update = () => {
    const selected = audience.value;
    const coverage = Number($('#brief-initiative').value);
    $('#brief-description').textContent = {
      Team: 'All open commitments, blockers and recent decisions. No raw notes or quotes.',
      Leadership: 'Goal, risks, latest decision and next three unblocked tasks. No raw notes, rationale or blocker details.',
      Personal: 'Includes the initiative brief and full work list. Prepare a meeting for private notes and questions.'
    }[selected];
    const included = coverage ? rows.filter(r => r.initiative.id === coverage) : active;
    body = renderBrief($('#brief-body'), included.map(row => Portfolio.briefParts(board(), row, selected, today)));
  };
  audience.onchange = $('#brief-initiative').onchange = update;
  update();
  connectBrief('brief-' + today, () => body);
}

function briefButtons() {
  return `<div class="actions"><button class="secondary" id="copy-day">Copy</button>
    <button class="secondary" id="download-day">Download Markdown ↓</button></div>
    <p class="note" id="copy-status" role="status"></p>`;
}

function recapDialog(id) {
  const meeting = Portfolio.byId(board().meetings, id);
  const { plain } = FollowUp;
  const lines = ['# ' + plain(meeting.title) + ' | ' + Portfolio.dateOf(meeting.at), '',
    plain(Portfolio.byId(board().initiatives, meeting.initiative).name)];
  if (app.active === 'sample') lines.push('', 'Fictional demo workspace.');
  const section = (title, items) => {
    if (items.length) lines.push('', '## ' + title, '', ...items.map(s => '- ' + plain(s)));
  };
  section('Decisions', meetingCalls(id).map(d => d.title + ' | ' + d.owner + ' | ' + d.reason));
  section('Actions (current)', (board().tasks || []).filter(t => t.meeting === id)
    .map(t => t.title + ' | ' + t.owner + ' | Due ' + t.due + ' | ' + t.status));
  section('Open questions at capture', meeting.questions.split('\n').filter(Boolean));
  if (meeting.next && meetingThread(meeting.initiative, meeting.title).id === id) lines.push('', 'Next meeting: ' + meeting.next);
  const body = lines.join('\n') + '\n';
  show('Follow-up brief', `<p class="note">Includes decisions, current action owners and questions from this session. No raw notes. Nothing is sent.</p>
    <pre class="digest" tabindex="0">${esc(body)}</pre>${briefButtons()}`);
  connectBrief('meeting-' + id, () => body);
}

function activeInitiative(id) {
  const items = board().initiatives?.filter(i => !i.archived) || [];
  const item = id ? Portfolio.byId(items, id) : items[0];
  if (!item) show('Start with an initiative', `<p>Give your meetings a home so future check-ins can find the work and decisions.</p>
    <button class="primary" data-action="initiative">+ New initiative</button>`);
  return item;
}

function prepDialog(initiativeId, meetingId) {
  const meeting = Portfolio.byId(board().meetings, meetingId);
  const initiative = activeInitiative(meeting?.initiative || initiativeId);
  if (!initiative) return;
  const today = FollowUp.currentDate();
  const row = Portfolio.overview(board(), today).find(r => r.initiative.id === initiative.id);
  const threads = Portfolio.threads(board()).filter(m => m.initiative === initiative.id);
  const formats = [...(board().formats || []), ...Portfolio.formats];
  const selected = meeting || (meetingId === 0 ? null : row.next || threads[0]);
  show('Prepare meeting', `<div class="batch-sheet">
    <div class="fields">${initiativeField(initiative.id, true)}
      <label>Conversation<select id="prep-thread">${choice(0, 'New conversation', selected ? -1 : 0)}
        ${threads.map(m => choice(m.id, m.title, selected?.id)).join('')}</select></label></div>
    ${selected ? `<p class="note">Since ${shortDate(Portfolio.dateOf(selected.at))} · ${esc(selected.format)}. Private prep includes previous notes.</p>` :
      `<label>Format<select id="prep-format">${formats.map((f, i) => choice(i, f.name)).join('')}</select></label>`}
    <div class="brief-body" tabindex="0" id="prep-text"></div>
    <div class="row tools"><div>${briefButtons()}</div>
      <button class="primary" id="prep-capture">Capture meeting →</button></div>
  </div>`);
  const field = modal.querySelector('[name=initiative]');
  field.onchange = () => {
    if (field.value) prepDialog(Number(field.value));
    else field.value = initiative.id;
  };
  $('#prep-thread').onchange = event => {
    prepDialog(initiative.id, Number(event.target.value));
    $('#prep-thread').focus();
  };
  const format = () => formats[Number($('#prep-format')?.value || 0)];
  let body;
  const refresh = () => {
    body = renderBrief($('#prep-text'), [Portfolio.briefParts(board(), row, 'Personal', today, selected, format().prompts)]);
  };
  if (!selected) $('#prep-format').onchange = refresh;
  refresh();
  connectBrief('prep-' + initiative.id + '-' + today, () => body);
  $('#prep-capture').onclick = () => captureDialog(initiative.id, selected?.id, selected ? undefined : format());
}

function discardCapture(id) {
  const draft = Portfolio.byId(board().drafts, id);
  saveBatch(project => {
    requireCurrent(draft, Portfolio.byId(project.drafts, id));
    project.drafts = project.drafts.filter(d => d.id !== id);
    return 'Discarded draft. No meeting or tasks changed.';
  }, 'meetings');
}

function resumeCapture(id) {
  const draft = Portfolio.byId(board().drafts, id);
  const initiative = Portfolio.byId(board().initiatives, draft.session.initiative);
  if (initiative.archived) return flash('Restore the archived initiative before resuming this draft.');
  captureDialog(initiative.id, draft.base, undefined, draft);
}

function captureDialog(initiativeId, meetingId, selectedFormat, savedDraft) {
  const last = Portfolio.byId(board().meetings, meetingId);
  const initiative = activeInitiative(last?.initiative || initiativeId);
  if (!initiative) return;
  const today = FollowUp.currentDate();
  const owner = settings().owner;
  const formats = [...(board().formats || []), ...Portfolio.formats];
  const prior = savedDraft?.session || last;
  if (prior) formats.unshift({ name: prior.format, prompts: prior.prompts, interval: prior.interval });
  let draft;
  const form = deskEditor('Capture meeting', `<div id="capture-fields" class="batch-sheet">
    <div class="capture-body">
    <div class="fields">${initiativeField(initiative.id, true)}
      <label>Format<select name="format">${formats.map((f, index) =>
        choice(index, f.name + (prior && index === 0 ? savedDraft ? ' · Draft' : ' · Last session' : ''), Math.max(0, formats.indexOf(selectedFormat)))).join('')}</select></label>
    </div>
    <div class="fields">
      <label>Conversation name<input name="title" maxlength="100" required value="${esc(prior?.title || '')}" placeholder="Friday delivery review"></label>
      <label>Next date (optional)<input name="next" type="date" min="${today}" max="9999-12-31"></label>
    </div>
    <p class="note" id="series-note"></p>
    <button class="link" id="continue-series" type="button" hidden>Continue this series and bring forward its questions</button>
    <details class="agenda-prompts"><summary>Agenda and notes shortcuts</summary>
      <p class="verbatim" id="agenda-prompts"></p>
      <p>Start a line with one of these markers. Use a vertical bar between fields.</p>
      <pre class="example">Decision: choice | why | owner
Action: task | owner | YYYY-MM-DD
Question: what is still open?</pre>
      <p>Owner and action date default to ${esc(owner)} and today. A Markdown [ ] task works too.</p>
    </details>
    <label>Meeting notes<textarea name="notes" maxlength="12000" rows="4" placeholder="Paste rough notes or use Decision:, Action: and Question: lines."></textarea></label>
    <div class="row tools"><button type="button" id="extract-notes" class="link">Draft from marked lines</button>
      <p class="caption" id="extract-feedback" role="status"></p></div>
    <label>Questions for next time<textarea name="questions" rows="2" maxlength="1200" placeholder="Remove answered questions. Keep one per line.">${esc(prior?.questions || '')}</textarea></label>
    <div id="captured-calls"></div>
    <div id="captured-actions"></div>
    </div>
    <div class="sheet-end row tools">
      <div class="actions"><button type="button" class="secondary" id="add-call">+ Decision</button>
      <button type="button" class="secondary" id="add-action">+ Action</button></div>
      <button type="button" class="link" id="save-draft">Save draft</button>
      <button class="primary">Review capture →</button>
    </div>
  </div>
  <div id="capture-review" class="batch-sheet" hidden></div>`, reviewCapture);
  const fields = form.elements;
  const calls = $('#captured-calls'), actions = $('#captured-actions');
  const edit = $('#capture-fields'), preview = $('#capture-review');
  const chosen = () => formats[Number(fields.format.value)];
  const series = () => meetingThread(Number(fields.initiative.value), fields.title.value);
  const newer = last && series()?.id !== last.id;
  let bound = newer ? null : last;
  const refreshThread = () => {
    const existing = series();
    fields.initiative.disabled = fields.title.readOnly = Boolean(last || bound);
    $('#continue-series').hidden = !existing || Boolean(bound);
    $('#series-note').textContent = bound ? 'Continues ' + bound.title + ' from ' +
      shortDate(Portfolio.dateOf(bound.at)) + '. This replaces its next date.' :
      newer ? 'A newer session was saved. Check its questions below before continuing.' :
      existing ? 'This conversation already exists. Continue it below or choose a different name.' :
      'Use the same name and initiative to continue a conversation. Clear the date for a one-time meeting.';
  };
  fields.title.oninput = fields.initiative.onchange = refreshThread;
  refreshThread();
  if (last) fields.format.focus();
  let customDate = Boolean(savedDraft), customFormat = Boolean(savedDraft || selectedFormat);
  fields.next.oninput = () => { customDate = true; };
  function applyFormat() {
    const f = chosen();
    $('#agenda-prompts').textContent = f.prompts;
    if (!customDate) fields.next.value = f.interval ? Planner.shiftDate(today, f.interval) : '';
  }
  fields.format.onchange = () => {
    customFormat = true;
    applyFormat();
  };
  applyFormat();
  $('#continue-series').onclick = () => {
    const existing = series();
    if (!existing) return;
    const questions = [...new Set([existing.questions, fields.questions.value].join('\n').split('\n').filter(Boolean))].join('\n');
    if (questions.length > 1200) return reportError('Shorten your questions before carrying more forward (1,200 characters in total).');
    bound = existing;
    fields.title.value = bound.title;
    fields.questions.value = questions;
    if (!customFormat) {
      formats.push({ name: bound.format, prompts: bound.prompts, interval: bound.interval });
      fields.format.add(new Option(bound.format + ' · Last session', formats.length - 1));
      fields.format.value = formats.length - 1;
      applyFormat();
    }
    refreshThread();
    modal.querySelector('[role=alert]')?.remove();
    fields.questions.focus();
  };

  let serial = 0;
  const rows = node => [...node.children];
  function updateLinks() {
    for (const select of actions.querySelectorAll('[name=actionLink]')) {
      const selected = select.value;
      select.innerHTML = choice('', 'Meeting only') + rows(calls).map((row, i) =>
        choice(row.dataset.key, (i + 1) + '. ' + (row.querySelector('[name=callTitle]').value || 'Decision'), selected)).join('');
    }
  }
  function add(container, content, focus) {
    const row = document.createElement('fieldset');
    row.dataset.key = ++serial;
    const noun = container === calls ? 'Decision' : 'Action';
    row.innerHTML = `<legend>${noun}</legend>${content}
      <button type="button" class="link danger">Remove ${noun.toLowerCase()}</button>`;
    container.append(row);
    row.querySelector('button').onclick = () => {
      row.remove();
      updateLinks();
      $(container === calls ? '#add-call' : '#add-action').focus();
    };
    if (focus) row.querySelector('input').focus();
    return row;
  }
  function addCall(values) {
    const row = add(calls, callFields(values?.owner ?? owner), !values);
    const title = row.querySelector('[name=callTitle]');
    title.value = values?.title || '';
    row.querySelector('[name=reason]').value = values?.reason || '';
    row.querySelector('[name=option]').value = values?.option || '';
    row.querySelector('[name=measure]').value = values?.measure || '';
    if (values?.measure || values?.option) row.querySelector('details').open = true;
    title.oninput = updateLinks;
    updateLinks();
  }
  function addAction(values) {
    const row = add(actions, `<label>Task<input name="actionTitle" required maxlength="140" value="${esc(values?.title || '')}"></label>
      <div class="fields"><label>Owner<input name="actionOwner" required maxlength="48" value="${esc(values?.owner ?? owner)}"></label>
        <label>Due<input name="actionDue" type="date" required min="0001-01-01" max="9999-12-31" value="${values?.due ?? today}"></label></div>
      <label>Link to<select name="actionLink"></select></label>`, !values);
    updateLinks();
    if (values?.link != null) row.querySelector('select').value = rows(calls)[values.link].dataset.key;
    if (values?.include !== undefined) row.dataset.include = values.include;
    row.oninput = () => { if (row.dataset.include === 'true') delete row.dataset.include; };
  }
  $('#add-call').onclick = () => addCall();
  $('#add-action').onclick = () => addAction();
  $('#extract-notes').onclick = () => {
    const parsed = Portfolio.extract(fields.notes.value, owner, today);
    const report = $('#extract-feedback');
    const questions = [fields.questions.value, ...parsed.questions].filter(Boolean).join('\n');
    if (questions.length > 1200 || parsed.calls.length + parsed.actions.length > 100) {
      report.textContent = 'Use at most 100 marked decisions and actions, and 1,200 characters of questions.';
      return;
    }
    parsed.calls.forEach(addCall);
    parsed.actions.forEach(addAction);
    fields.questions.value = questions;
    report.textContent = [count(parsed.calls.length, 'decision'), count(parsed.actions.length, 'action'),
      count(parsed.questions.length, 'question')].join(' · ') +
      (parsed.skipped.length ? '. Only in notes, check line(s): ' + parsed.skipped.join(', ') : '');
    if (parsed.calls.length || parsed.actions.length || parsed.questions.length) $('#extract-notes').disabled = true;
  };

  if (savedDraft) {
    fields.notes.value = prior.notes;
    fields.next.value = prior.next || '';
    savedDraft.decisions.forEach(addCall);
    savedDraft.tasks.forEach(addAction);
    $('#extract-notes').disabled = savedDraft.extracted;
  }

  function captureInputs() {
    const initiative = Number(fields.initiative.value);
    const f = chosen();
    const session = { initiative, title: fields.title.value.trim(), format: f.name, prompts: f.prompts, interval: f.interval,
      next: fields.next.value || null, notes: fields.notes.value.trim(), questions: fields.questions.value.trim() };
    const decisions = rows(calls).map(readCall);
    const tasks = rows(actions).map(row => {
      const value = name => row.querySelector('[name="' + name + '"]').value.trim();
      const key = value('actionLink');
      return { title: value('actionTitle'), owner: value('actionOwner'), due: value('actionDue'),
        ...(row.dataset.include !== undefined ? { include: row.dataset.include === 'true' } : {}),
        link: key ? rows(calls).findIndex(c => c.dataset.key === key) : null };
    });
    return { session, decisions, tasks };
  }

  $('#save-draft').onclick = () => {
    if (!fields.initiative.reportValidity()) return;
    const inputs = captureInputs();
    const extracted = $('#extract-notes').disabled;
    if ([fields.next, ...form.querySelectorAll('[name=actionDue]')].some(field =>
      field.validity.badInput || field.value && field.value > '9999-12-31')) return reportError('Check dates before saving the draft.');
    saveBatch((project, previous) => {
      const current = Portfolio.byId(project.drafts, savedDraft?.id);
      requireCurrent(savedDraft, current);
      checkedInitiative(project, previous, inputs.session.initiative);
      const record = { id: current?.id ?? Workspace.nextId(project), saved: new Date().toISOString(),
        base: bound?.id || last?.id || null, extracted, ...inputs };
      project.drafts = [record, ...(project.drafts || []).filter(d => d.id !== record.id)];
      return 'Draft saved. No meeting, decision or task created.';
    }, 'meetings');
  };

  function reviewCapture() {
    if (!bound && series()) {
      $('#continue-series').focus();
      return;
    }
    const { session, decisions, tasks } = captureInputs();
    if (!session.notes && !session.questions && !decisions.length && !tasks.length) {
      return reportError('Add notes, a question, a decision or an action to save this meeting.');
    }
    modal.querySelector('[role=alert]')?.remove();
    draft = { session, decisions, tasks, context: Portfolio.context(board(), session.initiative) };
    const key = t => JSON.stringify([t.title.toLowerCase(), t.owner.toLowerCase(), t.due]);
    const seen = new Set(draft.context.tasks.filter(t => !t.completed).map(key));
    const repeats = tasks.map(t => {
      if (seen.has(key(t))) return true;
      seen.add(key(t));
      return false;
    });
    const existing = bound;
    preview.innerHTML = `<div class="capture-body" tabindex="0" aria-label="Meeting summary">
      <h2 tabindex="-1">Review capture</h2>
      <p>${esc(draft.context.initiative.name)} / <b>${esc(session.title)}</b> · ${esc(session.format)}</p>
      <p class="note">${existing ? 'Continues the ' + shortDate(Portfolio.dateOf(existing.at)) + ' meeting. ' : 'New conversation. '}
        ${session.next ? 'Next date: ' + shortDate(session.next) : 'No next meeting scheduled.'}</p>
      <h3>${count(decisions.length, 'decision')}</h3>
      ${decisions.map(d => `<div class="entry"><b>${esc(d.title)}</b> · ${esc(d.owner)}<p>${esc(d.reason)}</p>
        ${d.option ? `<p>Alternative: ${esc(d.option)}</p>` : ''}${d.measure ? `<p>Measure: ${esc(d.measure)}</p>` : ''}</div>`).join('')}
      <h3>${count(tasks.length, 'action')}</h3>
      ${tasks.map((t, i) => `<label class="check"><input type="checkbox" class="include-action" ${(t.include ?? !repeats[i]) ? 'checked' : ''}>
        <span><b>${esc(t.title)}</b> · ${esc(t.owner)} · Due ${shortDate(t.due)}
        <br>${t.link == null ? 'Meeting only' : 'Decision: ' + esc(decisions[t.link].title)}
        ${repeats[i] ? '<span class="danger"> · Possible repeat</span>' : ''}</span></label>`).join('')}
      ${session.questions ? `<h3>Carry forward</h3><p class="verbatim">${esc(session.questions)}</p>` : ''}
      ${session.notes ? `<details><summary>Original notes</summary><p class="verbatim">${esc(session.notes)}</p></details>` : ''}
      </div>
      <div class="sheet-end row tools"><button type="button" id="edit-capture" class="secondary">Back to edit</button>
        <button type="button" id="save-capture" class="primary">Save meeting</button></div>`;
    edit.hidden = true;
    preview.hidden = false;
    modal.scrollTop = 0;
    preview.querySelector('h2').focus();
    $('#edit-capture').onclick = () => {
      preview.querySelectorAll('.include-action').forEach((box, i) => {
        if (!box.checked || repeats[i]) actions.children[i].dataset.include = box.checked;
        else delete actions.children[i].dataset.include;
      });
      preview.hidden = true;
      edit.hidden = false;
      modal.scrollTop = 0;
      (bound ? fields.format : fields.title).focus();
    };
    $('#save-capture').onclick = saveCapture;
  }

  function saveCapture() {
    const { session, decisions, tasks, context } = draft;
    const checked = preview.querySelectorAll('.include-action');
    const included = tasks.filter((t, i) => checked[i].checked);
    if (!session.notes && !session.questions && !decisions.length && !included.length) return reportError('Choose an action or go back and add notes.');
    let saved;
    saveBatch(project => {
      if (today !== FollowUp.currentDate()) throw new DeskError('It’s a new day. Copy your draft and reopen capture to check the dates.');
      requireCurrent(context, Portfolio.context(project, session.initiative));
      if (savedDraft) {
        requireCurrent(savedDraft, Portfolio.byId(project.drafts, savedDraft.id));
        project.drafts = project.drafts.filter(d => d.id !== savedDraft.id);
      }
      saved = Portfolio.capture(project, session, decisions, included);
      return 'Meeting saved · ' + count(decisions.length, 'decision') + ' · ' + count(included.length, 'task') + '.';
    }, () => meetingAnchor(saved.id));
  }
}
