'use strict';

function welcome() {
  return `<section class="welcome">
    <div class="pitch">
      <div class="eyebrow">A working desk for product managers</div>
      <h1>What changed<br> since last time?</h1>
      <p>Open an initiative before your next meeting. See what moved, make a decision and give the next step an owner.</p>
      <div class="actions">
        <button class="primary" data-action="portfolio-demo">Explore the portfolio →</button>
        <button class="secondary" data-action="start" data-id="own">${app.own.notes.length || app.own.ideas.length || app.own.decisions.length || app.own.tasks?.length || app.own.initiatives?.length || app.own.goals?.length ? 'Open my desk' : 'Start my desk'}</button>
      </div>
      <button class="link" data-action="start" data-id="sample">Explore the demo · Feedback to roadmap →</button>
      <p class="note">Local to this browser by default. Microsoft 365 is optional.</p>
    </div>
    <aside class="specimen" aria-label="Example decision">
      <div class="row"><h3>Kiln Club</h3><span>Fictional example</span></div>
      <blockquote>Should we run the pickup pilot for one more weekend?</blockquote>
      <p class="byline">Studio check-in · Open question</p>
      <div class="comparison">
        <div><b>Median pickup time</b><span>8 → 6 days · Goal ≤ 4</span></div>
        <div><b>Weekend log</b><span>Blocked · Sam</span></div>
      </div>
      <p>Weekday pickups got faster. The weekend numbers are still missing.</p>
    </aside>
  </section>
  <section class="steps" aria-label="How it works">
    <div><h3>01 / Prepare</h3><p>Check the latest reading, changed deadlines and open questions for each initiative.</p></div>
    <div><h3>02 / Decide</h3><p>Capture a meeting or rank customer requests. Save the reason and who owns the work.</p></div>
    <div><h3>03 / Follow through</h3><p>Plan a day that fits. Share a brief, review results and carry questions into the next meeting.</p></div>
  </section>`;
}

function gettingStarted() {
  const notes = inbox().length;
  return intro(notes ? 'Find your first opportunity' : 'Start with customer feedback',
    notes ? count(notes, 'comment') + ' waiting. Pick a theme or turn a single comment into an idea.' :
      'Paste spreadsheet rows or load a CSV. The desk finds shared terms before you have any labels.',
    importNotes + addIdea) +
    `<section class="paper kickoff"><h2>${notes ? 'Review the evidence' : 'From raw comments to a ranked idea'}</h2>
      <p>${notes ? 'Only notes you confirm count toward reach. You can change a link later.' :
        'Use one anonymous ID per customer. Start with two or three related comments, then choose the quotes that support each idea.'}</p>
      ${notes ? '<a href="#inbox">Review themes and notes →</a>' : '<button class="link" data-action="note">Or add one comment →</button>'}
    </section>`;
}

function tourGuide() {
  if (!tour) return '';
  const step = view === 'decisions' ? 4 : view === 'inbox' ? 2 : tour === 1 ? 1 : 3;
  const copy = [
    ['Compare the trade-off', 'Switch to Reach. Does the idea at the top change when effort stops counting?', 'Review feedback'],
    ['Check a suggestion', 'Open Why? to inspect a match. Confirm, reroute or set aside a note. Nothing links itself.', 'Choose an idea'],
    ['Make a call', 'Record a decision. Give the first task an owner and set a target for the pilot.', ''],
    ['Close the loop', 'Open Today to finish tasks, check blockers and compare a result against its target.', '']
  ][step - 1];
  return `<aside class="guide row" aria-label="Guided demo">
    <div><h3>Demo · ${step} of 4 / ${copy[0]}</h3><p>${copy[1]}</p></div>
    <div class="actions">${copy[2] ? `<button class="primary" data-action="tour" data-id="${step + 1}">${copy[2]} →</button>` :
      step === 4 ? '<a href="#today">See Today →</a>' : ''}
      <button class="link" data-action="tour" data-id="0">End tour</button></div>
  </aside>`;
}

function today() {
  const project = board();
  const agenda = FollowUp.agenda(project, shownDay);
  const { due, upcoming, changed, unplanned, reconsider } = agenda;
  const advice = Guidance.suggestions(project, shownDay, agenda);
  const reviews = new Map(advice.filter(a => a.kind === 'review').map(a => [a.id, a]));
  const work = FollowUp.workload(project.tasks, shownDay);
  const pending = inbox().length;
  const top = Desk.rank(project, app.mode)[0];
  const row = ({ item, index, change }) => !change && reviews.has(index) ? suggestionRow(reviews.get(index)) : `<div class="agenda-item">
    <div><b>${esc(item.title)}</b><p>${change ? esc(change) : item.plan ?
      `${esc(item.plan.owner)} · ${esc(FollowUp.target(item.plan))} · ${item.plan.due < shownDay ? 'Overdue · ' : ''}${shortDate(item.plan.due)}` : 'No target or review date yet'}</p></div>
    ${change && item.kind === 'direct' ? `<a href="#${decisionAnchor(item.uid)}">Revisit →</a>` :
      change ? `<button class="link" data-action="inspect" data-id="${esc(item.id)}">Revisit →</button>` :
      `<button class="link" data-action="${item.plan ? 'result' : 'plan'}" data-id="${index}">${item.plan ? 'Review' : 'Set target'} →</button>`}
    </div>`;
  const section = (title, list) => list.length ? `<h3>${title}</h3>${list.map(row).join('')}` : '';
  const title = new Date().toLocaleDateString('en', { weekday: 'long' }) + ', ' + shortDate(shownDay);
  return intro('Today', title + ' · Make room for what matters.',
    '<button class="secondary" data-action="day-brief">Day brief</button><button class="secondary" data-action="reminders">Reminders</button>' +
    '<button class="primary" data-action="task" aria-keyshortcuts="Alt+N">+ Add task</button>') +
    `<div class="daily-summary" aria-label="Desk overview">
      <button data-action="focus-tasks"><strong>${Planner.select(project.tasks, { scope: 'today' }, shownDay).length}</strong> due or planned by today</button>
      <button data-action="blocked-tasks"><strong>${work.blocked.length}</strong> blocked</button>
      <button data-action="follow-ups"><strong>${due.length}</strong> outcome review${due.length === 1 ? '' : 's'} due</button>
      <span class="caption">${work.finished.length} completed today · All owners</span>
    </div><div class="spread daily">
      ${taskPanel(project)}
      <aside>
      ${portfolioPulse(advice)}
      <section class="paper agenda">
        <div class="row tools"><h2>Decision reviews</h2>
          ${due.length ? '<button class="link" data-action="follow-ups">Prepare follow-ups →</button>' : ''}</div>
        ${section('Review now', due)}
        ${section('You chose to reconsider', reconsider)}
        ${section('Changed since the last call', changed)}
        ${section('Needs a review plan', unplanned)}
        ${upcoming.length ? `<details><summary>${count(upcoming.length, 'upcoming review')} · Next ${shortDate(upcoming[0].item.plan.due)}</summary>${upcoming.map(row).join('')}</details>` : ''}
        ${!due.length && !upcoming.length && !unplanned.length && !reconsider.length && !changed.length ? '<p class="note">No reviews due. Record a decision with a target and date to see it here.</p>' : ''}
        <div class="row tools"><h3>Feedback</h3><button class="link" data-action="import">Import notes</button></div>
        <div class="agenda-item">
          <div><b>${pending ? count(pending, 'note') + ' to review' : project.notes.length ? 'Inbox up to date' : 'Start with one quote'}</b></div>
          ${project.notes.length ? `<a href="#inbox">${pending ? 'Review notes' : 'Open inbox'} →</a>` :
            '<button class="link" data-action="note">Add feedback →</button>'}
        </div>
        ${labelFirstButton()}
      </section>
        ${top?.reach ? `<div class="feature spotlight"><h3>Leading by ${app.mode === 'reach' ? 'reach' : 'value per day'}</h3>
          <h2>${esc(top.title)}</h2>
          <p>${count(top.reach, 'member')} · ${count(top.days, 'day')} · ${score(top.score)} points</p>
          <button class="link" data-action="inspect" data-id="${esc(top.id)}">See the evidence →</button>
        </div>` : ''}
        ${project.decisions.length ? `<details class="paper receipt"><summary>Latest decision · ${esc(project.decisions[0].call)}</summary>${decisionDigest(project.decisions[0])}</details>` : ''}
      </aside>
    </div>`;
}

function decisionDigest(item) {
  const latest = item.plan?.results.at(-1);
  return `<p><b>${item.call}: ${esc(item.title)}</b></p>
    <p>${latest ? esc(latest.action + ' · ' + FollowUp.compare(item.plan, latest.actual).delta) : esc(item.reason)}</p>
    <a href="#decisions">Open decision log →</a>`;
}

// Keep only deliberate overrides. New decisions can still change the default eligibility.
const scenarios = {};

function capacityDialog() {
  const project = board();
  const ranked = Desk.rank(project).filter(idea => idea.reach);
  if (!ranked.length) {
    show('Plan capacity', '<p>Link at least one note to an idea first. Unconfirmed demand is not a planning input.</p>' +
      '<button class="primary" data-action="discover">Find themes →</button>');
    return;
  }
  const latest = FollowUp.latestByIdea(project.decisions);
  const scenario = scenarios[app.active] ??= { budget: 5, overrides: new Map() };
  const weights = new Map();
  const rows = ranked.map(idea => {
    const { item, result } = latest.get(idea.id) || {};
    const phase = item?.plan?.phase;
    const skip = ['Build', 'Defer', 'Decline'].includes(item?.call) || result?.action === 'Stop' ||
      (phase && phase !== 'Planned');
    weights.set(idea.id, scenario.overrides.get(idea.id) ?? (skip ? 0 : 100));
    return `<div class="option-row" data-idea="${idea.id}">
      <div><button class="link" data-action="inspect" data-id="${idea.id}">${esc(idea.title)} →</button>
        <small>${count(idea.reach, 'member')} · Impact ${idea.impact}/3 · ${count(idea.days, 'day')}${item ? ' · ' + item.call + (phase ? ' / ' + phase : '') : ''}</small></div>
      <span class="caption"></span>
      <select aria-label="Confidence for ${esc(idea.title)}">${[[100, 'High · 100%'], [80, 'Medium · 80%'], [50, 'Low · 50%'], [0, 'Exclude']]
        .map(([id, name]) => choice(id, name, weights.get(idea.id))).join('')}</select>
    </div>`;
  }).join('');
  show('Plan capacity', `<div class="capacity">
    <p>Compare combinations without changing the desk. Download this scenario or review a delivery schedule before committing.</p>
    <div class="plan-summary">
      <label>Workdays<input id="budget" type="number" min="1" max="365" step="1" value="${scenario.budget}" required></label>
      <div id="projection" role="status"></div>
    </div>
    <div class="row tools"><h3>Ideas with evidence</h3><span class="caption">Your confidence</span></div>
    <div class="options">${rows}</div>
    <details><summary>Why this combination?</summary>
      <p>Maximizes total members × impact × confidence within the budget. Ties favor fewer days, then the first combination found in value/day order. A member can benefit from two ideas but counts once in the audience.</p>
      <p>Weights are assumptions, not model probabilities. Existing Builds, deferred, declined, stopped and non-planned work start excluded. Adjust the weights to compare them. Dependencies and parallel work are not modeled.</p>
    </details>
    <div class="actions"><button class="link" data-action="reset-scenario">Reset scenario</button>
      <button class="secondary" id="save-scenario">Download scenario ↓</button>
      <button class="primary" id="draft-roadmap">Review roadmap →</button></div>
  </div>`);
  const budget = $('#budget');
  const output = $('#projection');
  const saveButton = $('#save-scenario');
  const draft = $('#draft-roadmap');
  const options = modal.querySelectorAll('.option-row');
  function update() {
    const days = budget.valueAsNumber;
    const plan = budget.validity.valid && Insights.plan(ranked, days, weights);
    const picks = new Set(plan ? plan.picks.map(i => i.id) : []);
    options.forEach(row => {
      const id = row.dataset.idea;
      row.classList.toggle('in-plan', picks.has(id));
      row.querySelector('span').textContent = !plan ? '' : picks.has(id) ? 'In plan' : weights.get(id) ? 'Outside plan' : 'Excluded';
    });
    draft.disabled = saveButton.disabled = !picks.size;
    if (!plan || !picks.size) {
      output.textContent = !plan ? 'Enter 1 to 365 whole days.' : 'No eligible idea fits. Increase the budget or include another idea.';
      return;
    }
    output.innerHTML = `<b>${plan.days} of ${count(days, 'day')} · ${plan.points} points</b>
      <p>${count(picks.size, 'idea')} · ${plan.members} distinct ${plan.members === 1 ? 'member' : 'members'}</p>`;
    saveButton.onclick = () => download('capacity-' + days + '-days.md',
      FollowUp.capacityBrief(project, ranked, days, weights, plan), 'text/markdown');
    draft.onclick = () => roadmapDialog(plan.picks, days, weights, latest);
  }
  budget.oninput = () => {
    if (budget.validity.valid) scenario.budget = budget.valueAsNumber;
    update();
  };
  options.forEach(row => {
    row.querySelector('select').onchange = event => {
      weights.set(row.dataset.idea, Number(event.target.value));
      scenario.overrides.set(row.dataset.idea, Number(event.target.value));
      update();
    };
  });
  update();
}

function roadmapDialog(picks, budget, weights, latest) {
  const today = FollowUp.currentDate();
  const rows = picks.map(idea => {
    const previous = latest.get(idea.id)?.item;
    const facts = count(idea.reach, 'member') + ' · Impact ' + idea.impact + '/3 · ' +
      count(idea.days, 'day') + ' · ' + weights.get(idea.id) + '% confidence';
    return { idea, previous, facts };
  });
  show('Review roadmap', `<div class="batch-sheet roadmap">
    <p>Record one <b>Build</b> and one task per checked idea. Weekday estimates are sequential and ignore holidays and other commitments.</p>
    <div class="fields">
      <label>Task owner<input id="road-owner" maxlength="48" required value="${esc(settings().owner)}"></label>
      <label>Start date<input id="road-start" type="date" min="${today}" max="9999-12-31" value="${today}" required></label>
    </div>
    ${board().initiatives?.some(i => !i.archived) ? initiativeField() : ''}
    <label>Reason (each idea’s numbers are added below)
      <textarea id="road-reason" rows="2" maxlength="380" required>Prioritize reach × impact × confidence within ${count(budget, 'workday')}.</textarea>
    </label>
    <div class="sheet-list" tabindex="0" aria-label="Proposed delivery order">
      ${rows.map(({ idea, previous, facts }) => `<div class="plan-line">
        <label class="check"><input type="checkbox" ${!previous ? 'checked' : previous.call === 'Build' ? 'disabled' : ''}>
          <span><b>Deliver: ${esc(idea.title)}</b><br><span class="caption">${facts}</span>
          ${previous ? `<br>${previous.call === 'Build' ? 'Build already recorded' : 'Last decision: ' + previous.call}` : ''}</span>
        </label><span class="plan-date"></span>
        <details><summary>${count(idea.evidence.length, 'source note')} · Measure next</summary>
          <p>${esc(idea.measure)}</p>${idea.evidence.map(quote).join('')}</details>
      </div>`).join('')}
    </div>
    <div class="sheet-end row tools"><p id="road-summary" role="status"></p>
      <div class="actions"><button class="secondary" data-action="capacity">Adjust capacity</button>
        <button class="primary" id="commit-roadmap">Save roadmap</button></div></div>
  </div>`);
  const owner = $('#road-owner'), start = $('#road-start'), reason = $('#road-reason');
  const button = $('#commit-roadmap');
  modal.querySelectorAll('.plan-line').forEach((line, i) => {
    rows[i].include = line.querySelector('input');
    rows[i].date = line.querySelector('.plan-date');
  });
  function update() {
    const selected = rows.filter(row => row.include.checked);
    const dates = start.validity.valid && FollowUp.deadlines(selected.map(row => row.idea), start.value);
    const days = selected.reduce((sum, row) => sum + row.idea.days, 0);
    for (const row of rows) row.date.textContent = '';
    if (dates) selected.forEach((row, i) => { row.date.textContent = 'Due ' + shortDate(dates[i]); });
    $('#road-summary').textContent = !dates ? 'Choose a valid start date that fits the schedule.' :
      !days ? 'Select an idea without a current Build.' : count(selected.length, 'task') + ' · ' + days + ' of ' + count(budget, 'day');
    button.textContent = 'Record ' + count(selected.length, 'Build');
    button.disabled = !dates || !days || !reason.value.trim() || !owner.value.trim();
    return { selected, dates };
  }
  modal.querySelector('.batch-sheet').oninput = update;
  update();
  button.onclick = () => {
    const { selected, dates } = update();
    if (button.disabled) return;
    const name = owner.value.trim(), why = reason.value.trim();
    const initiativeId = modal.querySelector('[name=initiative]')?.value;
    const startDate = start.value;
    saveBatch((project, previous) => {
      requireRankingInputs(previous, project);
      requireCurrent(previous.decisions, project.decisions);
      const initiative = checkedInitiative(project, previous, initiativeId);
      if (startDate < FollowUp.currentDate()) throw new DeskError('The start date has passed. Choose today or a later date.');
      selected.forEach(({ idea, facts }, i) => {
        const decision = Workspace.addDecision(project, idea.id, 'value', 'Build', why + ' ' + facts + '.');
        if (initiative) Workspace.assignDecision(project, decision, initiative);
        Workspace.putTask(project, null, { title: 'Deliver: ' + idea.title, owner: name, due: dates[i], status: 'Open' }, decision);
      });
      return 'Recorded ' + count(selected.length, 'Build') + ' and ' + count(selected.length, 'linked task') + '.';
    }, 'today');
  };
}

function suggestionRow({ title, reason, action, id, label }) {
  return `<div class="agenda-item suggestion"><div><b>${esc(title)}</b><p>${esc(reason)}</p></div>
    <button class="link" data-action="${esc(action)}" data-id="${esc(id ?? '')}">${esc(label)} →</button></div>`;
}

function assistantDialog(id) {
  const project = board();
  const ranking = Desk.rank(project, app.mode);
  const today = FollowUp.currentDate();
  const questions = [['needs', 'What needs me?'], ['fits', 'What fits before my next meeting?']];
  if (ranking.length) questions.push(['why', 'Why this rank?'], ['gaps', 'What evidence is missing?'],
    ['effort', 'What if effort doubles?'], ['change', 'What changed since the decision?']);
  show('Ask the desk', `<p class="note">Based on this desk’s records. No external model. Nothing changes until you save.</p>
    <label>Question<select id="ask-question">${questions.map(([key, label]) => choice(key, label, id ? 'why' : 'needs')).join('')}</select></label>
    <label class="question" hidden>Time available<select id="ask-minutes">${[15, 30, 45, 60, 90].map(n => choice(n, n + ' minutes', 30)).join('')}</select></label>
    <label class="question" hidden>Idea<select id="ask-idea">${ranking.map(idea => choice(idea.id, idea.title, id)).join('')}</select></label>
    <div id="answer" aria-live="polite"></div>`);
  function answer() {
    const question = $('#ask-question').value;
    const fits = question === 'fits';
    const desk = fits || question === 'needs';
    $('#ask-idea').parentElement.hidden = desk;
    $('#ask-minutes').parentElement.hidden = !fits;
    $('#answer').classList.toggle('desk-advice', desk);
    if (desk) {
      const rows = fits ? Guidance.fits(project, today, Number($('#ask-minutes').value)) : Guidance.suggestions(project, today);
      const hint = fits ? esc(settings().owner) + ' · Each task fits individually. Today’s picks first. Unknown estimates reserve ' +
        settings().allowance + ' min.' : 'All owners · Blockers and reviews first. Meetings through tomorrow.';
      const empty = fits ? 'No ready task fits this gap. Try a longer window or add an estimate.' :
        'No pressing follow-ups found. Plan your day or start a new commitment.';
      $('#answer').innerHTML = `<p class="note">${hint}</p>
        ${rows.map(suggestionRow).join('') || `<p>${empty}</p>
          <div class="actions"><button class="link" data-action="plan-owner">Plan my day</button>
          <button class="link" data-action="task">+ Add task</button></div>`}`;
      return;
    }
    const idea = ranking.find(row => row.id === $('#ask-idea').value);
    const other = ranking.find(row => row.id !== idea.id && row.reach);
    const { item: last, result, resultPlan } = FollowUp.latestByIdea(project.decisions).get(idea.id) || {};
    const comparison = result && FollowUp.compare(resultPlan, result.actual);
    let title, body;
    switch (question) {
      case 'why':
        title = 'Rank ' + (ranking.indexOf(idea) + 1) + ' of ' + ranking.length;
        body = Desk.formula({ ...idea, mode: app.mode }) + ' = ' + score(idea.score) + ' points. ' +
          (other ? 'Best alternative: ' + other.title + ' (' + score(other.score) + '). ' +
            (idea.score === other.score ? 'Ties favor reach, then lower effort, then ID.' : '') : 'No competing idea has linked evidence.');
        break;
      case 'gaps': {
        const channels = new Set(idea.evidence.map(note => note.source));
        title = count(idea.reach, 'member') + ' across ' + count(channels.size, 'source');
        body = !idea.reach ? 'No confirmed support yet. Review pending notes before making a call.' :
          idea.reach === 1 ? 'Only one person supports this bet. Check with another member before extrapolating.' :
          channels.size === 1 ? 'All quotes come from ' + [...channels][0] + '. Look for another channel to check for selection bias.' :
          result ? 'Compare the measured result with a similar group that did not receive the change.' :
          'Quotes establish demand, not impact. Collect a baseline for: ' + idea.measure;
        break;
      }
      case 'effort': {
        const scenario = Desk.rank({ ...project, ideas: project.ideas.map(i =>
          i.id === idea.id ? { ...i, days: i.days * 2 } : i) });
        const before = Desk.rank(project).findIndex(i => i.id === idea.id) + 1;
        const after = scenario.findIndex(i => i.id === idea.id) + 1;
        title = 'Value / day: rank ' + before + ' to ' + after;
        body = 'At ' + (idea.days * 2) + ' days, the score would be ' + score(scenario[after - 1].score) +
          '. ' + (scenario[0].reach ? scenario[0].title + ' would lead.' : 'There is no linked evidence yet.') + ' Reach is unchanged. This does not edit your estimates.';
        break;
      }
      case 'change':
        title = last ? last.call + ' · ' + last.date.slice(0, 10) : 'No recorded decision';
        body = last ? FollowUp.signal(last, Desk.rank(project, last.mode)) || 'No change to linked evidence, estimates or rank.' :
          'Save the current evidence and estimates to compare them later.';
        break;
    }
    $('#answer').innerHTML = `<h3>${esc(title)}</h3><p>${esc(body)}</p>
      ${result ? `<p><b>Latest result:</b> ${esc(FollowUp.measured(result.actual, resultPlan.unit))} · ${esc(comparison.delta)}.
        ${esc(comparison.advice)}</p><p><b>${result.action}:</b> ${esc(result.lesson)}</p>` : ''}
      ${idea.evidence.length ? quote(idea.evidence[0]) : ''}
      <button class="link" data-action="inspect" data-id="${esc(idea.id)}">Review idea →</button>`;
  }
  $('#ask-idea').onchange = $('#ask-question').onchange = $('#ask-minutes').onchange = answer;
  answer();
}

function planFields(owner = settings().owner) {
  return `<div class="fields">
    <label>Owner<input name="owner" value="${esc(owner)}" maxlength="48" required></label>
    <label>Review date<input type="date" name="due" value="${FollowUp.later(settings().reviewDays)}" min="0001-01-01" max="9999-12-31" required></label>
    </div>
    <label>Implementation<select name="phase">${FollowUp.phases.map(p => choice(p, p)).join('')}</select></label>
    <div class="fields target">
      <label>Goal<select name="direction">${FollowUp.directions.map(d => choice(d, d)).join('')}</select></label>
      <label>Target${numberField('target', '20')}</label>
      <label>Unit<input name="unit" maxlength="24" placeholder="% or days" required></label>
    </div>`;
}

function numberField(name, example) {
  return `<input type="number" name="${name}" min="-1000000000000" max="1000000000000" step="any" required placeholder="${example}">`;
}

function makePlan(data) {
  return { owner: data.get('owner'), due: data.get('due'), phase: data.get('phase'), direction: data.get('direction'),
    target: Number(data.get('target')), unit: data.get('unit'), results: [] };
}

function planDialog(index) {
  const item = board().decisions[index];
  const plan = item.plan;
  show(plan ? 'Schedule a review' : 'Set a target', `<p><b>${esc(item.title)}</b>${item.measure ? ' · ' + esc(item.measure) : ''}</p>
    <form data-form="plan" data-id="${index}">
      ${plan ? `<p>Target: ${esc(FollowUp.target(plan))}</p>
        <label>Owner<input name="owner" value="${esc(plan.owner)}" maxlength="48" required></label>
        <label>Implementation<select name="phase">${FollowUp.phases.map(p => choice(p, p, plan.phase)).join('')}</select></label>
        <label>Review date<input type="date" name="due" value="${plan.due || FollowUp.later(settings().reviewDays)}" min="0001-01-01" max="9999-12-31" required></label>` : planFields(item.owner)}
      <p class="hint">Today shows the reminder on this device. The target stays fixed for comparison.</p>
      <button class="primary">Save review plan</button>
    </form>`);
}

function resultDialog(index) {
  const item = board().decisions[index];
  const plan = item.plan;
  show('Review outcome', `<p><b>${esc(item.title)}</b><br>${item.measure ? esc(item.measure) + ' · ' : ''}${esc(FollowUp.target(plan))}</p>
    <form data-form="result" data-id="${index}">
      <label>Implementation<select name="phase">${FollowUp.phases.map(p => choice(p, p, plan.phase)).join('')}</select></label>
      <label>Actual result (${esc(plan.unit)})${numberField('actual', '5')}</label>
      <p class="hint" id="comparison" role="status"></p>
      <label>Next decision<select name="action" required>${choice('', 'Choose an action…')}${FollowUp.actions.map(a => choice(a, a)).join('')}</select></label>
      <label>What did you learn?<textarea name="lesson" rows="3" maxlength="500" required></textarea></label>
      <label>Next review (optional)<input type="date" name="due" min="0001-01-01" max="9999-12-31"></label>
      <p class="hint">Leave blank to close this review. Original estimates and previous results stay in the log.</p>
      <button class="primary">Save outcome</button>
    </form>`);
  const field = modal.querySelector('[name=actual]');
  field.oninput = () => {
    const comparison = FollowUp.compare(plan, field.valueAsNumber);
    $('#comparison').textContent = field.validity.valid ? comparison.delta + '. ' + comparison.advice : '';
  };
}

function planSummary(item, index) {
  const { plan } = item;
  if (!plan) return `<button class="link" data-action="plan" data-id="${index}">Set target and review date →</button>`;
  return `<div class="outcome">
    <div class="row tools"><h3>${plan.phase} · ${esc(plan.owner)}</h3>
      <span class="caption">${plan.due ? (plan.due <= FollowUp.currentDate() ? 'Review due · ' : 'Next review · ') + plan.due : 'Review closed'}</span></div>
    <p><b>Target:</b> ${esc(FollowUp.target(plan))}</p>
    ${plan.results.slice().reverse().map(r => {
      const result = FollowUp.compare(plan, r.actual);
      return `<div class="result"><p class="caption">${r.date} · ${r.phase} · ${r.action}</p>
        <p><b>${esc(FollowUp.measured(r.actual, plan.unit))} · ${result.met ? 'Target met' : 'Target missed'}</b> (${esc(result.delta)})</p>
        <p>${esc(r.lesson)}</p></div>`;
    }).join('')}
    <div class="actions"><button class="primary" data-action="result" data-id="${index}">Log result</button>
    <button class="link" data-action="plan" data-id="${index}">${plan.due ? 'Update plan' : 'Schedule next review'}</button></div>
  </div>`;
}
