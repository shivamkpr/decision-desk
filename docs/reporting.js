'use strict';

const Reporting = (() => {
  const workspace = typeof module !== 'undefined' ? require('./workspace.js') : Workspace;
  const follow = typeof module !== 'undefined' ? require('./followup.js') : FollowUp;
  const planner = typeof module !== 'undefined' ? require('./planner.js') : Planner;
  const portfolio = typeof module !== 'undefined' ? require('./portfolio.js') : Portfolio;

  // Keep IDs and comparison fields, not a second copy of private meeting notes or the exported text.
  function mark(project, day) {
    project.report = {
      day,
      tasks: (project.tasks || []).map(({ id, owner, due, status }) => ({ id, owner, due, status })),
      decisions: project.decisions.map(d => ({
        id: d.uid ??= workspace.nextId(project), round: d.plan?.results.length || 0
      })),
      goals: (project.goals || []).map(g => ({ id: g.id, reading: portfolio.readingsAsOf(g, day).latest?.id ?? null }))
    };
  }

  function update(project, today, sinceLast = false, initiative) {
    const baseline = sinceLast && project.report;
    const from = baseline ? baseline.day : planner.shiftDate(today, -6);
    if (from > today) throw new Error('The last update is dated in the future. Check the clock or choose the last 7 days.');
    const within = date => date >= from && date <= today;
    const included = item => !initiative || item.initiative === initiative;
    const names = new Map(project.initiatives?.map(i => [i.id, i.name]));
    const label = item => (!initiative && names.has(item.initiative) ? names.get(item.initiative) + ': ' : '') + item.title;
    const byId = rows => new Map(rows?.map(r => [r.id, r]));
    const tasks = byId(baseline?.tasks), calls = byId(baseline?.decisions), goals = byId(baseline?.goals);
    const end = planner.shiftDate(today, 7);
    const work = follow.workload((project.tasks || []).filter(included), today);
    const measured = [], completed = [], decisions = [], risks = [], next = [], changed = [], asks = [];
    for (const g of project.goals || []) {
      if (g.archived || initiative && portfolio.byId(project.initiatives, initiative)?.goal !== g.id) continue;
      const status = portfolio.goalStatus(g, today, follow.preferences(project).stale);
      const last = status.latest;
      const prior = baseline ? portfolio.byId(g.readings, goals.get(g.id)?.reading) :
        g.readings.findLast(r => r.day < from);
      if (last && within(last.day) && last.id !== prior?.id) {
        const previous = prior || status.previous;
        measured.push(g.name + ': ' + (previous ? follow.measured(previous.value, g.unit) + ' → ' : '') +
          follow.measured(last.value, g.unit) + ' on ' + last.day + ' | Target: ' + follow.target(g) +
          ' by ' + g.due + ' | ' + status.label);
      }
      if (status.alert) risks.push(g.name + ': ' + status.alert + ' | Target: ' + follow.target(g));
    }
    for (const t of work.done) {
      if (within(t.completed) && tasks.get(t.id)?.status !== 'Done') {
        completed.push(label(t) + ' | ' + t.owner + ' | ' + t.completed);
      }
    }
    for (const item of project.decisions.filter(included)) {
      const prior = calls.get(item.uid);
      const date = portfolio.dateOf(item.date);
      if (within(date) && !prior) {
        decisions.push(item.call + ': ' + label(item) + ' | ' + date + (item.owner ? ' | ' + item.owner : ''));
      }
      const plan = item.plan;
      if (!plan) continue;
      plan.results.forEach((r, index) => {
        if (!within(r.date) || index < (prior?.round || 0)) return;
        measured.push(label(item) + ': ' + follow.measured(r.actual, plan.unit) + ' on ' + r.date +
          ' | Target: ' + follow.target(plan) + ' | ' + r.action);
      });
      if (plan.due && plan.due <= today) risks.push('Review due: ' + label(item) + ' | ' + plan.owner + ' | ' + plan.due);
    }
    for (const t of work.open) {
      const prior = tasks.get(t.id);
      const change = [];
      if (baseline && !prior) change.push('New to this desk');
      if (prior) {
        if (prior.due !== t.due) change.push('Deadline ' + prior.due + ' → ' + t.due);
        if (prior.owner !== t.owner) change.push('Owner ' + prior.owner + ' → ' + t.owner);
        if (prior.status !== t.status) change.push(prior.status + ' → ' + t.status);
      }
      if (change.length) changed.push(label(t) + ' | ' + change.join(' | '));
      const line = label(t) + ' | ' + t.owner + ' | Due ' + t.due;
      if (t.blocker || t.due < today) risks.push((t.blocker ? 'Blocked since ' + t.blockedSince : 'Overdue') + ': ' + line);
      else if (t.due <= end) next.push(line);
    }
    for (const { task, escalate } of follow.waiting(project, today)) {
      if (escalate && included(task)) asks.push('Confirm an owner and date for ' + label(task) +
        ' | ' + task.owner + ' | No reply recorded since ' + task.followUp.asked);
    }
    const sections = [
      ['Help needed', asks], ['Measured outcomes', measured], ['Completed work', completed],
      ['Decisions', decisions], ['Commitment changes', changed], ['Current risks', risks], ['Due through ' + end, next]
    ].filter(([, rows]) => rows.length).map(([label, rows]) => ({ label, rows }));
    if (!sections.length) sections.push({ label: 'This period', rows: ['No recorded changes, risks or upcoming deadlines.'] });
    return {
      title: (names.get(initiative) || project.name) + ' · Leadership update',
      lead: (baseline ? 'Since the update marked ' + from : from) + ' to ' + today +
        (project.name === 'Kiln Club' ? ' · Fictional example' : ''),
      sections
    };
  }

  function markdown({ title, lead, sections }) {
    const lines = ['# ' + follow.plain(title), '', lead];
    for (const section of sections) lines.push('', '## ' + section.label, '', ...section.rows.map(r => '- ' + follow.plain(r)));
    return lines.join('\n') + '\n';
  }

  return { mark, update, markdown };
})();

function leadershipDialog() {
  const project = board();
  const previous = project.report;
  const today = FollowUp.currentDate();
  show('Leadership update', `<div class="batch-sheet">
    <div class="fields">
      <label>Coverage<select id="report-scope">${choice('', 'Whole desk')}${(project.initiatives || []).map(i =>
    choice(i.id, i.name + (i.archived ? ' · Archived' : ''))).join('')}</select></label>
      <label>Compare<select id="report-window">${previous && previous.day <= today ? choice('last', 'Since ' + previous.day) : ''}
        ${choice('week', 'Last 7 days')}</select></label>
    </div>
    <p class="note">Dated results, current risks and upcoming work. No meeting notes, quotes, private task notes, rationale or blocker details.</p>
    <div class="brief-body" tabindex="0" id="report-body"></div>
    ${briefButtons()}
    <div id="report-mark">
      <p class="note">Mark this point to compare future updates against today’s owners, deadlines, statuses and readings. Copying or downloading never changes the comparison.</p>
      <button id="mark-report" class="primary">Mark update as shared</button>
    </div></div>`);
  let body;
  const period = $('#report-window'), scope = $('#report-scope');
  const refresh = () => {
    const report = Reporting.update(project, today, period.value === 'last', Number(scope.value));
    body = Reporting.markdown(report);
    const dest = $('#report-body');
    dest.innerHTML = `<article><h2>${esc(report.title)}</h2><p class="caption">${esc(report.lead)}</p>
      ${report.sections.map(s => `<h3>${esc(s.label)}</h3><ul>${s.rows.map(row => '<li>' + esc(row) + '</li>').join('')}</ul>`).join('')}</article>`;
    dest.scrollTop = 0;
    $('#report-mark').hidden = Boolean(scope.value);
    $('#copy-status').textContent = scope.value ? 'Only a whole-desk update can set the comparison point.' : '';
  };
  period.onchange = scope.onchange = refresh;
  refresh();
  connectBrief('leadership-' + today, () => body);
  $('#mark-report').onclick = () => saveBatch((current, prior) => {
    requireCurrent(prior, current);
    if (today !== FollowUp.currentDate()) throw new DeskError('Reopen this update for the new day.');
    Reporting.mark(current, today);
    return 'Comparison saved. Next update will show changes since now. No message sent.';
  }, 'weekly');
}

if (typeof module !== 'undefined') module.exports = Reporting;
