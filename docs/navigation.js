'use strict';

const DeskSearch = (() => {
  const repeats = typeof module !== 'undefined' ? require('./repeats.js') : Repeats;
  function find(project, query, commands = []) {
    const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const initiatives = new Map((project.initiatives || []).map(i => [i.id, i.name]));
    const groups = [
      commands.map(command => ({ ...command, kind: 'Command' })),
      (project.initiatives || []).map(i => ({ kind: 'Initiative', id: i.id, title: i.name,
        detail: i.owner + (i.archived ? ' · Archived' : ' · Active'), extra: i.brief })),
      (project.goals || []).map(g => ({ kind: 'Goal', id: g.id, title: g.name,
        detail: g.direction + ' ' + g.target + ' ' + g.unit + ' · ' + g.due + (g.archived ? ' · Archived' : ''),
        extra: g.readings.map(r => r.note).join(' ') })),
      (project.meetings || []).map(m => ({ kind: 'Meeting', id: m.id, title: m.title,
        detail: initiatives.get(m.initiative) + ' · ' + m.format + ' · ' + m.at.slice(0, 10) + ' UTC',
        extra: [m.prompts, m.notes, m.questions].join(' ') })),
      (project.tasks || []).map(task => ({ kind: 'Task', id: task.id, title: task.title,
        detail: task.owner + ' · ' + task.status + ' · Due ' + task.due +
          (task.repeat ? ' · Repeat ' + repeats.label(task.repeat) + (task.repeat.paused ? ' · Paused' : '') : ''),
        extra: [task.blocker, task.detail, task.followUp?.manager, initiatives.get(task.initiative)].join(' ') })),
      project.ideas.map(idea => ({ kind: 'Idea', id: idea.id, title: idea.title,
        detail: idea.days + ' days · Impact ' + idea.impact + '/3', extra: idea.measure })),
      project.decisions.map(item => ({ kind: 'Decision', id: item.uid, date: item.date, title: item.title,
        detail: item.call + ' · ' + item.reason,
        extra: [item.owner, item.option, item.measure, initiatives.get(item.initiative), ...(item.plan?.results || []).map(r => r.lesson)].join(' ') })),
      project.notes.map(note => ({ kind: 'Feedback', id: note.id, title: note.text,
        detail: note.person + ' · ' + note.source + ' · Note ' + note.id })),
      (project.views || []).map(view => ({ kind: 'Saved view', id: view.id, title: view.name,
        detail: view.filters.scope + ' · ' + view.filters.status + ' · ' + (view.filters.owner || 'All owners') }))
    ];
    let total = 0;
    const results = groups.flatMap(group => {
      const matches = group.filter(row => {
        const text = [row.kind, row.title, row.detail, row.extra || '', row.id || ''].join(' ').toLocaleLowerCase();
        return words.every(word => text.includes(word));
      });
      total += matches.length;
      return matches.slice(0, 8);
    });
    return { results, total };
  }
  return { find };
})();

function shortcutsDialog() {
  show('Keyboard shortcuts', `<div class="shortcut-list">
    <p><span>Find anything or run a command</span><kbd>Ctrl / Cmd K</kbd></p>
    <p><span>Add a task outside an editor</span><kbd>Alt N</kbd></p>
    <p><span>Move through search results</span><kbd>↑ / ↓</kbd></p>
    <p><span>Open selected result</span><kbd>Enter</kbd></p>
    <p><span>Close a dialog</span><kbd>Esc</kbd></p>
    </div><p class="note">Search only covers the active desk. Nothing is sent to a server.</p>`);
}

function searchDialog() {
  const commands = [
    { id: 'task', title: 'Add task', detail: 'Capture work with a deadline and planned date', action: 'task' },
    { id: 'plan-day', title: 'Plan my day', detail: 'Choose work without moving deadlines', action: 'plan-day' },
    { id: 'ask', title: 'Ask the desk', detail: 'What needs me? Find work that fits a time limit', action: 'ask' },
    { id: 'repeats', title: 'Repeating tasks', detail: 'Edit, pause or resume recurring work', action: 'repeats' },
    { id: 'waiting', title: 'Waiting on', detail: 'Delegated tasks, replies, follow-ups and escalation drafts', action: 'waiting' },
    { id: 'paste-tasks', title: 'Paste tasks', detail: 'Preview a checklist or spreadsheet before saving', action: 'paste-tasks' },
    { id: 'follow-ups', title: 'Prepare follow-ups', detail: 'Create linked tasks for reviews that are due', action: 'follow-ups' },
    { id: 'prep', title: 'Prepare meeting', detail: 'Check changes and open questions', action: 'prep' },
    { id: 'capture', title: 'Capture meeting', detail: 'Review notes, decisions and actions', action: 'capture' },
    { id: 'direct', title: 'Record decision', detail: 'Make a call without customer feedback', action: 'direct' },
    { id: 'initiative', title: 'New initiative', detail: 'Link a goal and brief', action: 'initiative' },
    { id: 'portfolio', title: 'Open portfolio', detail: 'Initiatives, stalled work and goals', page: 'portfolio' },
    { id: 'goal', title: 'New goal', detail: 'Set a measurable outcome', action: 'goal' },
    { id: 'meetings', title: 'Open meetings', detail: 'History and recurring conversations', page: 'meetings' },
    { id: 'format', title: 'New meeting format', detail: 'Reusable agenda template and cadence', action: 'format' },
    { id: 'preferences', title: 'Customize desk', detail: 'Automatic planning, owner, limits, thresholds and briefs', action: 'preferences' },
    { id: 'import', title: 'Import notes', detail: 'Paste customer feedback or open CSV', action: 'import' },
    { id: 'note', title: 'Add feedback', detail: 'Capture a customer quote', action: 'note' },
    { id: 'idea', title: 'New idea', detail: 'Define an opportunity and outcome', action: 'idea' },
    { id: 'today', title: 'Open Today', detail: 'Tasks, blockers and decision reviews', page: 'today' },
    { id: 'weekly', title: 'Weekly review', detail: 'Delivery and outcomes over the last seven days', page: 'weekly' },
    { id: 'leadership', title: 'Leadership update', detail: 'Weekly report or changes since your last update', action: 'leadership' },
    { id: 'inbox', title: 'Open inbox', detail: 'Review feedback and discover themes', page: 'inbox' },
    { id: 'backlog', title: 'Open backlog', detail: 'Rank ideas by evidence', page: 'backlog' },
    { id: 'decisions', title: 'Open decisions', detail: 'Rationale, alternatives and results', page: 'decisions' },
    { id: 'capacity', title: 'Plan capacity', detail: 'Compare work that fits the time available', action: 'capacity' },
    { id: 'delivery', title: 'What if?', detail: 'Delivery scenarios, delays, dependencies, capacity and reassignment', action: 'delivery' },
    { id: 'backup', title: 'Download backup', detail: 'Export this desk as JSON', action: 'backup' },
    { id: 'deleted', title: 'Deleted items', detail: 'Recover a deleted task, note, idea, decision, view, format or draft', action: 'deleted' },
    ...(app.active === 'own' ? [
      { id: 'connect', title: 'Connect Microsoft 365', detail: 'Outlook, Teams and OneDrive sync', action: 'connect' }
    ] : []),
    { id: 'reminders', title: 'Reminders', detail: 'Local alerts, background checks and calendar check-ins', action: 'reminders' },
    { id: 'day-brief', title: 'Day brief', detail: 'Preview a handoff without sending it', action: 'day-brief' },
    { id: 'evaluation', title: 'Model lab', detail: 'Inspect suggestions and mistakes', page: 'evaluation' }
  ];
  show('Search your desk', `<div class="command-palette">
    <label for="desk-query" class="note">Work, meetings, goals, feedback and commands · ${esc(board().name)}</label>
    <input id="desk-query" type="search" role="combobox" aria-expanded="true" aria-autocomplete="list"
      aria-controls="desk-results" autocomplete="off" placeholder="Try a task, a customer ID, or “weekly”…">
    <p id="search-count" class="caption" role="status"></p>
    <div id="desk-results" role="listbox" aria-label="Search results"></div>
    <p class="palette-hint caption"><kbd>↑ ↓</kbd> move <kbd>Enter</kbd> open <kbd>Esc</kbd> close</p>
    </div>`);
  const input = $('#desk-query'), list = $('#desk-results');
  let results = [], active = 0;
  function highlight() {
    list.querySelectorAll('[role=option]').forEach((option, index) => {
      option.setAttribute('aria-selected', index === active ? 'true' : 'false');
    });
    if (results.length) {
      input.setAttribute('aria-activedescendant', 'desk-result-' + active);
      list.children[active].scrollIntoView({ block: 'nearest' });
    } else input.removeAttribute('aria-activedescendant');
  }
  function update() {
    const found = DeskSearch.find(board(), input.value, commands);
    results = found.results;
    active = 0;
    $('#search-count').textContent = found.total ? results.length + ' of ' + found.total +
      ' matches · Up to 8 per type; type more to narrow' : 'No matches. Try fewer words or a different name.';
    list.innerHTML = results.map((row, index) => `<div id="desk-result-${index}" role="option"
      aria-selected="false" class="command-result" data-result="${index}">
      <span class="result-kind">${esc(row.kind)}</span><span><b>${esc(row.title)}</b><small>${esc(row.detail)}</small></span>
      </div>`).join('');
    highlight();
  }
  function open(index) {
    const row = results[index];
    if (!row) return;
    modal.close();
    sync();
    if (row.kind === 'Command') {
      if (row.page) go(row.page);
      else if (row.action === 'backup') {
        workspaceDialog();
        downloadBackup();
      }
      else act(row.action);
    } else if (row.kind === 'Initiative') go(initiativeAnchor(row.id));
    else if (row.kind === 'Meeting') go(meetingAnchor(row.id));
    else if (row.kind === 'Goal') {
      const goal = Portfolio.byId(board().goals, row.id);
      if (!goal) return flash('That goal was removed. Search again.');
      history.pushState(null, '', '#portfolio');
      render();
      const target = $('#goal-' + row.id);
      const details = target.closest('details');
      if (details) details.open = true;
      target.querySelector('button').focus();
      target.scrollIntoView({ block: 'center' });
    } else if (row.kind === 'Task') {
      if (!board().tasks?.some(task => task.id === row.id)) return flash('That task was removed. Search again.');
      taskDialog(row.id);
    } else if (row.kind === 'Idea') {
      if (!board().ideas.some(idea => idea.id === row.id)) return flash('That idea was removed. Search again.');
      selected = row.id;
      go('backlog');
    } else if (row.kind === 'Feedback') {
      if (!board().notes.some(note => note.id === row.id)) return flash('That note was removed. Search again.');
      feedbackDialog(row.id);
    } else if (row.kind === 'Decision') {
      const index = board().decisions.findIndex(item => row.id ? item.uid === row.id :
        item.date === row.date && item.title === row.title);
      if (index < 0) return flash('That decision was removed. Search again.');
      if (row.id) go(decisionAnchor(row.id));
      else {
        // Older decisions acquire a stable link only when delivery work is attached.
        history.replaceState(null, '', '#decisions');
        render();
        const item = main.querySelectorAll('.logged')[index];
        item.focus();
        item.scrollIntoView({ block: 'start' });
      }
    } else {
      const saved = board().views?.find(view => view.id === row.id);
      if (!saved) return flash('That saved view was removed. Search again.');
      applyTaskFilters(saved.filters, saved.id);
      go('today');
      focusPage();
    }
  }
  input.oninput = update;
  input.onkeydown = event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      modal.close();
    } else if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
      event.preventDefault();
      if (!results.length) return;
      active = (active + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
      highlight();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      open(active);
    }
  };
  list.onclick = event => {
    const option = event.target.closest('[data-result]');
    if (option) open(Number(option.dataset.result));
  };
  update();
}

if (typeof module !== 'undefined') module.exports = DeskSearch;
