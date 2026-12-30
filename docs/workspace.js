'use strict';

const Workspace = (() => {
  const engine = typeof module !== 'undefined' ? require('./engine.js') : Desk;
  const follow = typeof module !== 'undefined' ? require('./followup.js') : FollowUp;
  const planner = typeof module !== 'undefined' ? require('./planner.js') : Planner;
  const repeats = typeof module !== 'undefined' ? require('./repeats.js') : Repeats;
  const sources = ['Interview', 'Survey', 'Support', 'Other'];
  const calls = ['Build', 'Explore', 'Defer', 'Decline'];
  const taskStates = ['Open', 'In progress', 'Blocked', 'Done'];
  const maxId = 999_999_999_999_999;
  const batchLimit = 500;
  const text = (value, limit) => typeof value === 'string' && value.trim() && value.length <= limit && !value.includes('\0');
  const singleLine = (value, limit) => text(value, limit) && !/[\r\n]/.test(value);
  const positive = value => Number.isSafeInteger(value) && value > 0;
  const unique = values => new Set(values).size === values.length;
  const fields = (item, allowed) => item && typeof item === 'object' && !Array.isArray(item) &&
    Object.keys(item).every(key => allowed.includes(key));
  const ideaFields = ['id', 'title', 'days', 'impact', 'measure'];

  const ideaId = id => typeof id === 'string' && /^(wait|move|stock|ready|split|idea-[1-9]\d{0,14})$/.test(id);
  const timestamp = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value;
  const day = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    value.slice(0, 4) !== '0000' && timestamp(value + 'T00:00:00.000Z');
  const ratio = n => Number.isFinite(n) && n >= 0 && n <= 1;
  const metric = n => Number.isFinite(n) && Math.abs(n) <= 1e12;
  const routing = id => ['open', 'park'].includes(id) || ideaId(id);
  const audiences = ['Team', 'Leadership', 'Personal'];
  const bounded = (n, low, high) => Number.isInteger(n) && n >= low && n <= high;
  const optional = (s, limit) => s === '' || text(s, limit);
  const named = (s, limit) => singleLine(s, limit) && s === s.trim();

  function validPreferences(p) {
    return p === undefined || (fields(p, Object.keys(follow.preferences({}))) && named(p.owner, 48) &&
      bounded(p.focus, 1, 20) && bounded(p.minutes, 0, 1440) && bounded(p.allowance, 1, 1440) &&
      bounded(p.escalate, 0, 90) && bounded(p.stale, 1, 365) && bounded(p.reviewDays, 1, 365) &&
      (p.responseDays === undefined || bounded(p.responseDays, 1, 90)) &&
      audiences.includes(p.audience) && (p.autoPlan === undefined || typeof p.autoPlan === 'boolean'));
  }

  function validGoal(goal) {
    return fields(goal, ['id', 'name', 'direction', 'target', 'unit', 'due', 'readings', 'archived']) &&
      positive(goal.id) && named(goal.name, 96) && follow.directions.includes(goal.direction) &&
      metric(goal.target) && named(goal.unit, 24) && day(goal.due) && typeof goal.archived === 'boolean' && Array.isArray(goal.readings) &&
      goal.readings.every((r, i) => fields(r, ['id', 'day', 'value', 'note']) &&
        positive(r.id) && day(r.day) && metric(r.value) && optional(r.note, 300) &&
        (!i || goal.readings[i - 1].day <= r.day && goal.readings[i - 1].id < r.id));
  }

  function validSnapshot(row) {
    return fields(row, ['id', 'title', 'owner', 'due', 'status', 'blocker']) &&
      positive(row.id) && singleLine(row.title, 140) && singleLine(row.owner, 48) && day(row.due) &&
      taskStates.includes(row.status) && row.status !== 'Done' &&
      (row.status === 'Blocked' ? singleLine(row.blocker, 240) : row.blocker === undefined);
  }

  function validDraft(d, initiatives, meetings) {
    if (!fields(d, ['id', 'saved', 'base', 'session', 'decisions', 'tasks', 'extracted']) ||
        !positive(d.id) || !timestamp(d.saved) || typeof d.extracted !== 'boolean') return false;
    const s = d.session;
    const line = (v, max) => v === '' || singleLine(v, max);
    const base = meetings.get(d.base);
    return fields(s, ['initiative', 'title', 'format', 'prompts', 'interval', 'next', 'notes', 'questions']) &&
      initiatives.has(s.initiative) && line(s.title, 100) && named(s.format, 60) && optional(s.prompts, 1200) &&
      bounded(s.interval, 0, 365) && (s.next === null || day(s.next)) && optional(s.notes, 12000) &&
      optional(s.questions, 1200) && (d.base === null || base && base.initiative === s.initiative && base.title === s.title) &&
      Array.isArray(d.decisions) && d.decisions.every(row => fields(row, ['title', 'reason', 'owner', 'measure', 'option']) &&
        line(row.title, 120) && optional(row.reason, 500) && line(row.owner, 48) &&
        optional(row.measure, 180) && optional(row.option, 240)) &&
      Array.isArray(d.tasks) && d.tasks.every(row => fields(row, ['title', 'owner', 'due', 'link', 'include']) &&
        line(row.title, 140) && line(row.owner, 48) && (row.due === '' || day(row.due)) &&
        (row.link === null || bounded(row.link, 0, d.decisions.length - 1)) &&
        (row.include === undefined || typeof row.include === 'boolean'));
  }

  function validFormat(f) {
    return fields(f, ['id', 'name', 'prompts', 'interval']) && positive(f.id) &&
      named(f.name, 60) && text(f.prompts, 1200) && bounded(f.interval, 0, 365);
  }

  const validSource = item => item.sourceKey === undefined || named(item.sourceKey, 512);

  function validatePortfolio(project) {
    const { goals = [], initiatives = [], formats = [], meetings = [] } = project;
    const collection = (rows, valid, label) => {
      if (!Array.isArray(rows) || !rows.every(valid) || !unique(rows.map(row => row.id)) ||
          !unique(rows.map(row => row.name.toLowerCase()))) throw new Error('Check ' + label + ' names, IDs and details.');
    };
    const plan = project.lastPlan;
    if (!validPreferences(project.preferences) || plan !== undefined &&
        !(fields(plan, ['day', 'owner', 'added']) && day(plan.day) && named(plan.owner, 48) &&
          Array.isArray(plan.added) && plan.added.length <= 20 && plan.added.every(positive) && unique(plan.added))) {
      throw new Error('Check desk preferences and planning limits.');
    }
    if (plan?.added.some(id => !project.tasks?.some(t =>
      t.id === id && !t.completed && t.owner === plan.owner && t.planned === plan.day))) {
      throw new Error('Check automatic plan task links.');
    }
    collection(goals, validGoal, 'goal');
    const goalIds = new Set(goals.map(g => g.id));
    collection(initiatives, i => fields(i, ['id', 'name', 'owner', 'brief', 'goal', 'created', 'archived', 'sourceKey']) && validSource(i) &&
      positive(i.id) && named(i.name, 80) && named(i.owner, 48) && optional(i.brief, 1000) &&
      (i.goal === null || goalIds.has(i.goal)) && day(i.created) && typeof i.archived === 'boolean', 'initiative');
    collection(formats, validFormat, 'meeting format');
    const initiativeIds = new Set(initiatives.map(i => i.id));
    if (!Array.isArray(meetings) || !meetings.every(m =>
      fields(m, ['id', 'initiative', 'title', 'format', 'prompts', 'notes', 'questions', 'at', 'next', 'interval',
        'open', 'done', 'decisions', 'goal', 'reading']) &&
      positive(m.id) && initiativeIds.has(m.initiative) && named(m.title, 100) &&
      named(m.format, 60) && optional(m.prompts, 1200) && optional(m.notes, 12000) &&
      optional(m.questions, 1200) && timestamp(m.at) && (m.next === null || day(m.next)) && bounded(m.interval, 0, 365) &&
      Array.isArray(m.open) && m.open.every(validSnapshot) && Array.isArray(m.done) && m.done.every(positive) &&
      unique([...m.open.map(t => t.id), ...m.done]) &&
      Array.isArray(m.decisions) && m.decisions.every(d => fields(d, ['uid', 'title', 'round']) &&
        positive(d.uid) && (d.title === undefined || singleLine(d.title, 120)) &&
        bounded(d.round, 0, Number.MAX_SAFE_INTEGER)) && unique(m.decisions.map(d => d.uid)) &&
      (m.goal === null ? m.reading === null : goalIds.has(m.goal) && (m.reading === null ||
        goals.find(g => g.id === m.goal).readings.some(r => r.id === m.reading)))) ||
      !unique(meetings.map(m => m.id))) throw new Error('Check meeting details and initiative links.');
    const byMeeting = new Map(meetings.map(m => [m.id, m]));
    const { drafts = [] } = project;
    if (!Array.isArray(drafts) || !drafts.every(d => validDraft(d, initiativeIds, byMeeting)) ||
        !unique(drafts.map(d => d.id))) throw new Error('Check meeting drafts and their links.');
    const validLinks = item => (item.initiative === undefined || initiativeIds.has(item.initiative)) &&
      (item.meeting === undefined || byMeeting.has(item.meeting));
    if (!project.decisions.every(d => validLinks(d) && (!d.initiative || d.uid)) ||
        !(project.tasks || []).every(validLinks)) throw new Error('Check initiative and meeting links.');
  }

  function validIdea(item) {
    return ideaId(item.id) &&
      singleLine(item.title, 72) && text(item.measure, 180) &&
      positive(item.days) && item.days <= 365 && [1, 2, 3].includes(item.impact);
  }

  function validReviews(note) {
    if (note.reviews === undefined) return true;
    if (!Array.isArray(note.reviews) || !note.reviews.length) return false;
    if (!note.reviews.every((r, index) =>
      fields(r, ['at', 'from', 'target', 'candidate', 'score', 'cutoff', 'labelFirst']) &&
      (r.labelFirst === undefined || (r.labelFirst === true && !index && r.from === 'open')) &&
      timestamp(r.at) && routing(r.from) && routing(r.target) && r.from !== r.target &&
      (!index || note.reviews[index - 1].target === r.from) &&
      ratio(r.cutoff) && ratio(r.score) && (r.candidate === null ? r.score === 0 : ideaId(r.candidate) && r.score > 0))) {
      return false;
    }
    return note.reviews.at(-1).target === (note.idea || (note.parked ? 'park' : 'open'));
  }

  function validNote(note, ideas) {
    return fields(note, ['id', 'person', 'source', 'text', 'idea', 'parked', 'reviews']) && validReviews(note) &&
      positive(note.id) && singleLine(note.person, 24) && sources.includes(note.source) && text(note.text, 600) &&
      (note.parked === undefined || typeof note.parked === 'boolean') &&
      (note.idea === null || (!note.parked && ideas.has(note.idea)));
  }

  function validPlan(plan) {
    return plan === undefined || (fields(plan, ['owner', 'phase', 'direction', 'unit', 'target', 'due', 'results']) &&
      singleLine(plan.owner, 48) && follow.phases.includes(plan.phase) && follow.directions.includes(plan.direction) &&
      singleLine(plan.unit, 24) && metric(plan.target) && Array.isArray(plan.results) &&
      (day(plan.due) || (plan.due === null && plan.results.length > 0)) &&
      plan.results.every(r => fields(r, ['date', 'at', 'actual', 'action', 'lesson', 'phase']) &&
        day(r.date) && (r.at === undefined || timestamp(r.at)) &&
        metric(r.actual) && follow.actions.includes(r.action) && text(r.lesson, 500) &&
        follow.phases.includes(r.phase)));
  }

  function validDecision(item, sample) {
    if (item?.kind === 'direct') {
      return fields(item, ['kind', 'call', 'title', 'reason', 'owner', 'measure', 'option', 'date', 'sample',
        'plan', 'uid', 'initiative', 'meeting', 'sourceKey']) && validSource(item) && item.call === 'Decision' && item.sample === sample &&
        positive(item.uid) && singleLine(item.title, 120) && text(item.reason, 500) && named(item.owner, 48) &&
        optional(item.measure, 180) && optional(item.option, 240) && timestamp(item.date) && validPlan(item.plan);
    }
    if (!fields(item, [...ideaFields, 'reach', 'score', 'evidence', 'mode', 'rank', 'sample',
      'call', 'reason', 'alternative', 'date', 'plan', 'uid', 'initiative']) || !validIdea(item) || item.sample !== sample || !validPlan(item.plan) ||
      (item.uid !== undefined && !positive(item.uid)) ||
      !['reach', 'value'].includes(item.mode) || !positive(item.rank) || !calls.includes(item.call) ||
      !text(item.reason, 500) || !timestamp(item.date) || !Array.isArray(item.evidence) || !item.evidence.length) {
      return false;
    }
    // A snapshot can outlive its idea and every note on the current desk.
    const idea = new Set([item.id]);
    if (!item.evidence.every(note => validNote(note, idea) && note.idea === item.id) ||
        !unique(item.evidence.map(note => note.id))) return false;
    const reach = new Set(item.evidence.map(note => note.person.trim().toLowerCase())).size;
    const alt = item.alternative;
    return item.reach === reach && item.score === (item.mode === 'reach' ? reach : reach * item.impact / item.days) &&
      (alt === null ? item.rank === 1 : fields(alt, ['title', 'score']) && singleLine(alt.title, 72) &&
        Number.isFinite(alt.score) && alt.score > 0 && (item.mode !== 'reach' || positive(alt.score)) &&
        (item.rank === 1 ? alt.score <= item.score : alt.score >= item.score));
  }

  function validFollowUp(row) {
    return row === undefined || fields(row, ['asked', 'next', 'manager', 'nudged', 'replied', 'escalated']) &&
      day(row.asked) && day(row.next) && row.next >= row.asked && (row.manager === '' || named(row.manager, 48)) &&
      ['nudged', 'replied', 'escalated'].every(key => row[key] === undefined || day(row[key]) && row[key] >= row.asked);
  }

  function validTask(task, decisions) {
    return fields(task, ['id', 'title', 'owner', 'due', 'status', 'decision', 'blockedSince', 'blocker', 'completed',
      'planned', 'priority', 'estimate', 'reviewRound', 'initiative', 'meeting', 'repeat', 'after', 'followUp', 'sourceKey', 'detail']) &&
      positive(task.id) && singleLine(task.title, 140) && singleLine(task.owner, 48) && day(task.due) &&
      validSource(task) && validFollowUp(task.followUp) && (task.detail === undefined || text(task.detail, 4000)) &&
      (task.after === undefined || positive(task.after) && task.after !== task.id) &&
      (!Object.hasOwn(task, 'repeat') || task.reviewRound === undefined && repeats.valid(task.repeat, task.due)) &&
      (!Object.hasOwn(task, 'planned') || task.planned === null || day(task.planned)) &&
      (!Object.hasOwn(task, 'priority') || [1, 2, 3].includes(task.priority)) &&
      (!Object.hasOwn(task, 'estimate') || Number.isInteger(task.estimate) && task.estimate >= 0 && task.estimate <= 1440) &&
      taskStates.includes(task.status) && (task.decision === null || positive(task.decision) && (!decisions || decisions.has(task.decision))) &&
      (!decisions?.get(task.decision)?.initiative || decisions.get(task.decision).initiative === task.initiative) &&
      (!Object.hasOwn(task, 'reviewRound') || (Number.isInteger(task.reviewRound) && task.reviewRound >= 0 &&
        task.decision !== null && (!decisions || task.reviewRound <= decisions.get(task.decision)?.plan?.results.length))) &&
      (task.status === 'Blocked' ? day(task.blockedSince) && singleLine(task.blocker, 240) :
        task.blockedSince === undefined && task.blocker === undefined) &&
      (task.status === 'Done' ? day(task.completed) : task.completed === undefined);
  }

  function checkDependencies(tasks) {
    const predecessors = new Map(tasks.map(t => [t.id, t.after]));
    const visited = new Set();
    for (const t of tasks) {
      const path = new Set();
      let id = t.id;
      while (id != null && !visited.has(id)) {
        if (!predecessors.has(id)) throw new Error('A prerequisite task is missing. Choose another task.');
        if (path.has(id)) throw new Error('These dependencies form a loop. Remove a prerequisite.');
        path.add(id);
        id = predecessors.get(id);
      }
      for (const key of path) visited.add(key);
    }
  }

  function validView(view) {
    if (!fields(view, ['id', 'name', 'filters']) || !positive(view.id) ||
        !singleLine(view.name, 48) || view.name !== view.name.trim()) return false;
    try {
      const normalized = planner.normalizeFilters(view.filters);
      return Object.keys(normalized).every(key => Object.hasOwn(view.filters, key) && view.filters[key] === normalized[key]);
    } catch {
      return false;
    }
  }

  const bins = { idea: 'ideas', note: 'notes', decision: 'decisions', task: 'tasks',
    format: 'formats', draft: 'drafts', view: 'views' };
  const binLimit = 50;
  // A child may still be in Deleted items when its parent is removed or restored.
  function withDeleted(project, kind) {
    return [...(project[bins[kind]] || []), ...(project.deleted || []).filter(e => e.kind === kind).map(e => e.item)];
  }

  function validateHistory(project) {
    const { deleted = [], report } = project;
    const initiatives = new Set(project.initiatives?.map(i => i.id));
    const meetings = new Map(project.meetings?.map(m => [m.id, m]));
    const valid = {
      idea: row => fields(row, ideaFields) && validIdea(row),
      note: row => validNote(row, new Set(ideaId(row?.idea) ? [row.idea] : [])),
      decision: row => validDecision(row, project.name === 'Kiln Club'),
      task: row => validTask(row),
      format: validFormat, view: validView,
      draft: row => validDraft(row, initiatives, meetings)
    };
    if (!Array.isArray(deleted) || deleted.length > binLimit || !deleted.every(entry => {
      if (!fields(entry, ['kind', 'at', 'item', 'links']) || !timestamp(entry.at) ||
          typeof entry.kind !== 'string' || !Object.hasOwn(valid, entry.kind) || !valid[entry.kind](entry.item)) return false;
      const { kind, item, links } = entry;
      if (item.initiative !== undefined && !initiatives.has(item.initiative) ||
          item.meeting !== undefined && !meetings.has(item.meeting)) return false;
      return links === undefined || Array.isArray(links) && links.every(link => {
        if (kind === 'idea') return validNote(link, new Set([item.id])) && link.idea === item.id;
        if (kind === 'task') return positive(link);
        return kind === 'decision' && item.uid && fields(link, ['id', 'round']) && positive(link.id) &&
          (link.round === undefined || bounded(link.round, 0, item.plan?.results.length));
      });
    })) throw new Error('Check deleted items and their links.');
    for (const kind of new Set(deleted.map(e => e.kind))) {
      const ids = withDeleted(project, kind).map(item => kind === 'decision' ? item.uid : item.id);
      if (!unique(ids.filter(id => id !== undefined))) throw new Error('Check deleted items for duplicate IDs.');
    }
    if (report === undefined) return;
    const list = (items, check) => Array.isArray(items) && items.every(row => positive(row?.id) && check(row)) &&
      unique(items.map(row => row.id));
    if (!fields(report, ['day', 'tasks', 'decisions', 'goals']) || !day(report.day) ||
        !list(report.tasks, row => fields(row, ['id', 'owner', 'due', 'status']) && singleLine(row.owner, 48) &&
          day(row.due) && taskStates.includes(row.status)) ||
        !list(report.decisions, row => fields(row, ['id', 'round']) && bounded(row.round, 0, Number.MAX_SAFE_INTEGER)) ||
        !list(report.goals, row => fields(row, ['id', 'reading']) && (row.reading === null || positive(row.reading)))) {
      throw new Error('Check the leadership update baseline.');
    }
  }

  // Older desks have no counter. Include historical IDs so deleting evidence never frees its number.
  function highestId(project) {
    let highest = 0;
    function idea(id) {
      if (id?.startsWith('idea-')) highest = Math.max(highest, Number(id.slice(5)));
    }
    function note(row) {
      highest = Math.max(highest, row.id);
      idea(row.idea);
      for (const review of row.reviews || []) {
        idea(review.from);
        idea(review.target);
        idea(review.candidate);
      }
    }
    function decision(row) {
      idea(row.id);
      if (row.uid) highest = Math.max(highest, row.uid);
      for (const snapshot of row.evidence || []) note(snapshot);
    }
    for (const item of project.ideas) idea(item.id);
    for (const item of project.decisions) decision(item);
    for (const item of project.notes) note(item);
    for (const task of project.tasks || []) highest = Math.max(highest, task.id);
    for (const view of project.views || []) highest = Math.max(highest, view.id);
    for (const key of ['goals', 'initiatives', 'formats', 'meetings', 'drafts']) {
      for (const item of project[key] || []) highest = Math.max(highest, item.id);
    }
    for (const goal of project.goals || []) {
      for (const r of goal.readings) highest = Math.max(highest, r.id);
    }
    // Deleted commitments can still appear in an earlier meeting's baseline.
    for (const meeting of project.meetings || []) {
      for (const task of meeting.open) highest = Math.max(highest, task.id);
      for (const id of meeting.done) highest = Math.max(highest, id);
      for (const d of meeting.decisions) highest = Math.max(highest, d.uid);
    }
    for (const { kind, item, links = [] } of project.deleted || []) {
      if (kind === 'idea') idea(item.id);
      else if (kind === 'decision') decision(item);
      else if (kind === 'note') note(item);
      else highest = Math.max(highest, item.id);
      if (kind === 'task') highest = Math.max(highest, item.after || 0, item.decision || 0);
      for (const link of links) {
        if (kind === 'idea') note(link);
        else highest = Math.max(highest, link.id ?? link);
      }
    }
    for (const rows of Object.values(project.report || {})) {
      if (Array.isArray(rows)) for (const row of rows) highest = Math.max(highest, row.id, row.reading || 0);
    }
    return highest;
  }

  function validate(project, name) {
    if (!fields(project, ['name', 'ideas', 'notes', 'decisions', 'lastId', 'tasks', 'views',
      'goals', 'initiatives', 'meetings', 'drafts', 'formats', 'preferences', 'lastPlan', 'deleted', 'report']) ||
        !['My desk', 'Kiln Club'].includes(name) || project.name !== name ||
        ![project.ideas, project.notes, project.decisions].every(Array.isArray)) {
      throw new Error('Invalid workspace. Restore a backup of ' + name + ' only.');
    }
    const { ideas, notes, decisions } = project;
    if (!ideas.every(item => fields(item, ideaFields) && validIdea(item)) ||
        !unique(ideas.map(item => item.id)) || !unique(ideas.map(item => item.title.trim().toLowerCase()))) {
      throw new Error('The workspace contains invalid or duplicate ideas.');
    }
    const ids = new Set(ideas.map(item => item.id));
    if (!notes.every(note => validNote(note, ids)) || !unique(notes.map(note => note.id))) {
      throw new Error('Check note IDs, sources, text and links to ideas.');
    }
    if (!decisions.every(item => validDecision(item, name === 'Kiln Club'))) {
      throw new Error('A decision has incomplete or inconsistent evidence, dates or scores.');
    }
    const links = decisions.map(item => item.uid).filter(id => id !== undefined);
    const known = new Map(decisions.filter(item => item.uid).map(item => [item.uid, item]));
    const { tasks = [] } = project;
    if (known.size !== links.length || !Array.isArray(tasks) || !tasks.every(task => validTask(task, known)) ||
        !unique(tasks.map(task => task.id))) {
      throw new Error('Check task IDs, owners, dates, priorities, estimates, blockers and decision links.');
    }
    checkDependencies(tasks);
    const { views = [] } = project;
    if (!Array.isArray(views) || views.length > 20 || !views.every(validView) ||
        !unique(views.map(view => view.id)) || !unique(views.map(view => view.name.toLowerCase()))) {
      throw new Error('Check saved view IDs, unique names and filters (maximum 20 views).');
    }
    validatePortfolio(project);
    for (const list of [tasks, decisions, project.initiatives || []]) {
      if (!unique(list.map(row => row.sourceKey).filter(Boolean))) throw new Error('Duplicate source record.');
    }
    validateHistory(project);
    const highest = highestId(project);
    const last = project.lastId ?? highest;
    if (!Number.isSafeInteger(last) || last < highest || last > maxId || project.lastId === null) {
      throw new Error('Invalid workspace ID counter.');
    }
    return project;
  }

  function backup(project) {
    return JSON.stringify({ format: 'decision-desk', version: 7, workspace: validate(project, project.name) });
  }

  async function fingerprint(text) {
    if (!globalThis.crypto?.subtle) throw new Error('Open Decision Desk over HTTPS or localhost to compare records.');
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
  }

  function restore(raw, name) {
    let data;
    try { data = JSON.parse(raw); }
    catch { throw new Error('This file is not valid JSON. Choose a Decision Desk backup.'); }
    if (!fields(data, ['format', 'version', 'workspace']) || data.format !== 'decision-desk' || !bounded(data.version, 1, 7)) {
      throw new Error('Unsupported backup. Choose a Decision Desk version 1, 2, 3, 4, 5, 6 or 7 backup.');
    }
    const project = validate(data.workspace, name);
    const today = follow.currentDate();
    if (project.goals?.some(g => g.readings.at(-1)?.day > today)) {
      throw new Error('A goal reading is dated in the future. Check your local date or correct the reading before restoring.');
    }
    if ((project.lastId ?? highestId(project)) > maxId - batchLimit) {
      throw new Error('The backup has no room for a full batch of new IDs.');
    }
    return project;
  }

  function nextId(project) {
    project.lastId ??= highestId(project);
    return ++project.lastId;
  }

  function addNotes(project, rows) {
    const notes = rows.map(({ person, source, text }) => ({ id: nextId(project), person, source, text, idea: null }));
    project.notes = [...notes, ...project.notes];
  }

  function taskList(raw, owner, due, tasks = []) {
    if (raw.length > 150_000) throw new Error('Paste a smaller list (up to 500 tasks).');
    const key = task => JSON.stringify([task.title.trim().toLowerCase(), task.owner.trim().toLowerCase(), task.due]);
    const seen = new Set(tasks.filter(t => t.status !== 'Done').map(key));
    const rows = [];
    let checked = 0;
    for (const [index, line] of raw.split(/\r\n?|\n/).entries()) {
      if (!line.trim()) continue;
      const fail = message => { throw new Error('Line ' + (index + 1) + ': ' + message); };
      const cells = line.split('\t').map(cell => {
        const value = cell.trim();
        if (!value.startsWith('"')) return value;
        if (!/^"(?:[^"]|"")*"$/.test(value)) fail('close the quotes and keep each cell on one line without tabs.');
        return value.slice(1, -1).replaceAll('""', '"').trim();
      });
      const label = cells[0].replace(/^(?:[-*+•]|\d+[.)])\s+/, '');
      if (cells.length > 3) fail('use title, owner and YYYY-MM-DD, separated by tabs.');
      if (/^\[x\](?:\s|$)/i.test(label)) { checked++; continue; }
      const row = { title: label.replace(/^\[ \](?:\s+|$)/, ''), owner: cells[1] || owner, due: cells[2] || due, status: 'Open' };
      if (!singleLine(row.title, 140)) fail('use a title of 1 to 140 characters.');
      if (!singleLine(row.owner, 48)) fail('use an owner of 1 to 48 characters.');
      if (!day(row.due)) fail('choose a valid due date or use YYYY-MM-DD.');
      if (rows.length >= batchLimit) fail('paste up to ' + batchLimit + ' tasks at a time.');
      const id = key(row);
      rows.push({ task: row, duplicate: seen.has(id) });
      seen.add(id);
    }
    return { rows, checked };
  }

  function addTasks(project, rows) {
    const tasks = rows.map(({ task }) => ({ ...task, id: nextId(project), decision: null }));
    project.tasks = [...tasks, ...(project.tasks || [])];
  }

  function addDecision(project, id, mode, call, reason) {
    const item = engine.record(project, id, mode, call, reason, project.name === 'Kiln Club');
    for (const quote of item.evidence) delete quote.reviews;
    project.decisions.unshift(item);
    return item;
  }

  function assignDecision(project, item, initiative) {
    if (initiative) {
      item.uid ??= nextId(project);
      item.initiative = initiative;
    } else delete item.initiative;
    if (!item.uid) return;
    for (const task of project.tasks || []) {
      if (task.decision !== item.uid) continue;
      if (initiative) task.initiative = initiative;
      else delete task.initiative;
    }
  }

  function putTask(project, id, inputs, decision, today = follow.currentDate()) {
    const tasks = project.tasks ??= [];
    const index = tasks.findIndex(task => task.id === id);
    if (id != null && index === -1) throw new Error('That task no longer exists.');
    const before = tasks[index];
    // An idea can have several decisions. Allocate an immutable link only when needed.
    if (decision) decision.uid ??= nextId(project);
    const { title, owner, due, status } = inputs;
    const task = { id: before?.id ?? nextId(project), title, owner, due, status, decision: decision?.uid ?? null };
    const initiative = decision?.initiative || (Object.hasOwn(inputs, 'initiative') ? inputs.initiative : before?.initiative);
    if (initiative) task.initiative = initiative;
    const meeting = before?.meeting || inputs.meeting;
    if (meeting) task.meeting = meeting;
    for (const key of ['planned', 'priority', 'estimate']) {
      if (Object.hasOwn(inputs, key)) task[key] = inputs[key];
      else if (before && Object.hasOwn(before, key)) task[key] = before[key];
    }
    for (const key of ['after', 'detail', 'sourceKey']) {
      const value = Object.hasOwn(inputs, key) ? inputs[key] : before?.[key];
      if (value) task[key] = value;
    }
    if (before?.owner === owner && before.followUp) task.followUp = before.followUp;
    const repeat = Object.hasOwn(inputs, 'repeat') ? inputs.repeat : before?.repeat;
    if (repeat) task.repeat = { ...repeat, ...(before && before.due !== due ? { anchor: Number(due.slice(8)) } : {}) };
    if (!before && inputs.reviewRound !== undefined) task.reviewRound = inputs.reviewRound;
    if (before?.reviewRound !== undefined && before.decision === task.decision) task.reviewRound = before.reviewRound;
    if (status === 'Blocked') {
      task.blockedSince = before?.blockedSince ?? today;
      task.blocker = inputs.blocker;
    }
    if (status === 'Done') task.completed = before?.completed ?? today;
    if (before && (task.owner !== before.owner || task.planned !== before.planned || task.completed)) {
      keepManual(project, task.id);
    }
    if (before) tasks[index] = task;
    else tasks.unshift(task);
    return task;
  }

  function setReviewDate(project, item, due) {
    // Preserve the identity of matching manual tasks before changing the date or logging a result.
    for (const task of project.tasks || []) {
      if (follow.matchesReview(task, item)) task.reviewRound = item.plan.results.length;
    }
    item.plan.due = due;
  }

  function generateRepeats(project, today, occurrenceIds) {
    const pending = repeats.pending(project, today);
    if (!pending.length) return [];
    // Only the latest occurrence owns the schedule. A missed week creates one task, not seven.
    const created = pending.map(({ task, due }) => {
      const { title, owner, decision, repeat } = task;
      const id = occurrenceIds?.get(task.id) ?? nextId(project);
      const next = { id, title, owner, due, status: 'Open', decision, repeat };
      for (const key of ['initiative', 'priority', 'estimate']) {
        if (Object.hasOwn(task, key)) next[key] = task[key];
      }
      delete task.repeat;
      return next;
    });
    project.tasks = [...created, ...project.tasks];
    return created;
  }

  function keepManual(project, id) {
    const plan = project.lastPlan;
    if (plan) plan.added = plan.added.filter(key => key !== id);
  }

  function putView(project, id, name, filters) {
    const views = [...(project.views || [])];
    const index = views.findIndex(view => view.id === id);
    if (id != null && index === -1) throw new Error('That saved view no longer exists.');
    if (typeof name !== 'string' || /[\r\n]/.test(name)) throw new Error('Choose a single-line saved view name.');
    const candidate = { ...project, views };
    const view = { id: views[index]?.id ?? nextId(candidate), name: name.trim(), filters: planner.normalizeFilters(filters) };
    if (index === -1) views.push(view);
    else views[index] = view;
    validate(candidate, candidate.name);
    project.views = views;
    if (candidate.lastId !== undefined) project.lastId = candidate.lastId;
    return view;
  }

  const removeView = (project, id) => remove(project, 'view', id);

  function remove(project, kind, id) {
    const rows = project[bins[kind]] || [];
    const index = kind === 'decision' ? Number(id) : rows.findIndex(item => item.id === (kind === 'idea' ? id : Number(id)));
    const item = rows[index];
    if (!item) throw new Error('That item no longer exists.');
    if (project.deleted?.length >= binLimit) throw new Error('Deleted items is full. Restore or permanently remove an item first.');
    project.lastId ??= highestId(project);
    const entry = { kind, at: new Date().toISOString(), item };
    (project.deleted ??= []).unshift(entry);
    rows.splice(index, 1);
    if (kind === 'idea') {
      entry.links = [];
      for (const note of withDeleted(project, 'note')) {
        if (note.idea !== id) continue;
        entry.links.push({ ...note });
        note.idea = null;
        delete note.reviews;
      }
    } else if (kind === 'decision') {
      entry.links = [];
      for (const task of withDeleted(project, 'task')) {
        if (task.decision === item.uid) {
          entry.links.push(task.reviewRound === undefined ? { id: task.id } : { id: task.id, round: task.reviewRound });
          task.decision = null;
          delete task.reviewRound;
        }
      }
    } else if (kind === 'task') {
      entry.links = [];
      for (const task of withDeleted(project, 'task')) {
        if (task.after !== item.id) continue;
        entry.links.push(task.id);
        delete task.after;
      }
      keepManual(project, item.id);
    }
  }

  function recover(project, index) {
    const restored = structuredClone(project);
    const entry = restored.deleted?.[index];
    if (!entry) throw new Error('That item is no longer in Deleted items.');
    const { item, kind, links = [] } = entry;
    const rows = restored[bins[kind]] ??= [];
    let skipped = 0;
    if (kind === 'task') {
      const decision = restored.decisions.find(d => d.uid === item.decision);
      if (item.decision && (!decision || decision.initiative && decision.initiative !== item.initiative ||
          item.reviewRound !== undefined && (!decision.plan || item.reviewRound > decision.plan.results.length))) {
        item.decision = null;
        delete item.reviewRound;
        skipped++;
      }
      if (item.after && !rows.some(t => t.id === item.after)) {
        delete item.after;
        skipped++;
      }
      const tasks = new Map(withDeleted(restored, 'task').map(t => [t.id, t]));
      const ancestors = new Set();
      for (let t = item; t && !ancestors.has(t.id); t = tasks.get(t.after)) ancestors.add(t.id);
      for (const id of links) {
        const dependent = tasks.get(id);
        if (dependent && !dependent.after && !ancestors.has(id)) dependent.after = item.id;
        else skipped++;
      }
    } else if (kind === 'note' && item.idea && !restored.ideas.some(i => i.id === item.idea)) {
      item.idea = null;
      delete item.reviews;
      skipped++;
    } else if (kind === 'decision') {
      const tasks = new Map(withDeleted(restored, 'task').map(t => [t.id, t]));
      for (const link of links) {
        const task = tasks.get(link.id);
        if (!task || task.decision || item.initiative && task.initiative !== item.initiative ||
            link.round !== undefined && task.repeat) { skipped++; continue; }
        task.decision = item.uid;
        if (link.round !== undefined) task.reviewRound = link.round;
      }
    } else if (kind === 'idea') {
      const notes = new Map(withDeleted(restored, 'note').map(note => [note.id, note]));
      for (const link of links) {
        const note = notes.get(link.id);
        if (!note || note.idea || note.reviews || note.parked || note.text !== link.text ||
            note.person !== link.person || note.source !== link.source) { skipped++; continue; }
        note.idea = item.id;
        if (link.reviews) note.reviews = link.reviews;
      }
    }
    if (kind === 'decision') {
      const older = rows.findIndex(d => d.date < item.date || d.date === item.date && d.uid < item.uid);
      rows.splice(older < 0 ? rows.length : older, 0, item);
    } else rows.unshift(item);
    restored.deleted.splice(index, 1);
    validate(restored, project.name);
    replace(project, restored);
    return skipped;
  }

  function replace(project, replacement) {
    const current = project.lastId ?? highestId(project);
    // An explicit reset or restore must be able to recover an exhausted desk.
    const lastId = Math.max(current > maxId - batchLimit ? 0 : current, replacement.lastId ?? highestId(replacement));
    for (const key of ['tasks', 'views', 'goals', 'initiatives', 'meetings', 'drafts', 'formats', 'preferences', 'lastPlan', 'deleted', 'report']) {
      if (!Object.hasOwn(replacement, key)) delete project[key];
    }
    Object.assign(project, replacement, { lastId });
  }

  return { sources, calls, taskStates, audiences, batchLimit, validate, backup, restore, nextId, addNotes, taskList, addTasks, addDecision,
    assignDecision, putTask, setReviewDate, generateRepeats, keepManual, putView, removeView, remove, replace,
    checkDependencies, binLimit, recover, fingerprint };
})();

if (typeof module !== 'undefined') module.exports = Workspace;
