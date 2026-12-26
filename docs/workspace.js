'use strict';

const Workspace = (() => {
  const follow = typeof module !== 'undefined' ? require('./followup.js') : FollowUp;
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
    if (!fields(item, [...ideaFields, 'reach', 'score', 'evidence', 'mode', 'rank', 'sample',
      'call', 'reason', 'alternative', 'date', 'plan', 'uid']) || !validIdea(item) || item.sample !== sample || !validPlan(item.plan) ||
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

  function validTask(task, decisions) {
    return fields(task, ['id', 'title', 'owner', 'due', 'status', 'decision', 'blockedSince', 'blocker', 'completed']) &&
      positive(task.id) && singleLine(task.title, 140) && singleLine(task.owner, 48) && day(task.due) &&
      taskStates.includes(task.status) && (task.decision === null || decisions.has(task.decision)) &&
      (task.status === 'Blocked' ? day(task.blockedSince) && singleLine(task.blocker, 240) :
        task.blockedSince === undefined && task.blocker === undefined) &&
      (task.status === 'Done' ? day(task.completed) : task.completed === undefined);
  }

  // Older desks have no counter. Include historical IDs so deleting evidence never frees its number.
  function highestId(project) {
    let highest = 0;
    for (const item of [...project.ideas, ...project.decisions]) {
      if (item.id.startsWith('idea-')) highest = Math.max(highest, Number(item.id.slice(5)));
      if (item.uid) highest = Math.max(highest, item.uid);
      for (const note of item.evidence || []) highest = Math.max(highest, note.id);
    }
    for (const note of project.notes) highest = Math.max(highest, note.id);
    for (const task of project.tasks || []) highest = Math.max(highest, task.id);
    return highest;
  }

  function validate(project, name) {
    if (!fields(project, ['name', 'ideas', 'notes', 'decisions', 'lastId', 'tasks']) ||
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
    const known = new Set(links);
    const { tasks = [] } = project;
    if (known.size !== links.length || !Array.isArray(tasks) || !tasks.every(task => validTask(task, known)) ||
        !unique(tasks.map(task => task.id))) {
      throw new Error('Check task IDs, owners, dates, blockers and decision links.');
    }
    const highest = highestId(project);
    const last = project.lastId ?? highest;
    if (!Number.isSafeInteger(last) || last < highest || last > maxId || project.lastId === null) {
      throw new Error('Invalid workspace ID counter.');
    }
    return project;
  }

  function backup(project) {
    return JSON.stringify({ format: 'decision-desk', version: 3, workspace: validate(project, project.name) });
  }

  function restore(raw, name) {
    let data;
    try { data = JSON.parse(raw); }
    catch { throw new Error('This file is not valid JSON. Choose a Decision Desk backup.'); }
    if (!fields(data, ['format', 'version', 'workspace']) || data.format !== 'decision-desk' || ![1, 2, 3].includes(data.version)) {
      throw new Error('Unsupported backup. Choose a Decision Desk version 1, 2 or 3 backup.');
    }
    const project = validate(data.workspace, name);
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

  function putTask(project, id, inputs, decision, today = follow.currentDate()) {
    const tasks = project.tasks ??= [];
    const index = tasks.findIndex(task => task.id === id);
    if (id != null && index === -1) throw new Error('That task no longer exists.');
    const before = tasks[index];
    // An idea can have several decisions. Allocate an immutable link only when needed.
    if (decision) decision.uid ??= nextId(project);
    const { title, owner, due, status } = inputs;
    const task = { id: before?.id ?? nextId(project), title, owner, due, status, decision: decision?.uid ?? null };
    if (status === 'Blocked') {
      task.blockedSince = before?.blockedSince ?? today;
      task.blocker = inputs.blocker;
    }
    if (status === 'Done') task.completed = before?.completed ?? today;
    if (before) tasks[index] = task;
    else tasks.unshift(task);
    return task;
  }

  function remove(project, kind, id) {
    project.lastId ??= highestId(project);
    if (kind === 'idea') {
      project.ideas = project.ideas.filter(idea => idea.id !== id);
      for (const note of project.notes) {
        if (note.idea !== id) continue;
        note.idea = null;
        delete note.reviews;
      }
    } else if (kind === 'note') {
      project.notes = project.notes.filter(note => note.id !== Number(id));
    } else if (kind === 'decision') {
      const [decision] = project.decisions.splice(Number(id), 1);
      for (const task of project.tasks || []) {
        if (task.decision === decision.uid) task.decision = null;
      }
    } else if (kind === 'task') {
      project.tasks = project.tasks.filter(task => task.id !== Number(id));
    }
  }

  function replace(project, replacement) {
    const current = project.lastId ?? highestId(project);
    // An explicit reset or restore must be able to recover an exhausted desk.
    const lastId = Math.max(current > maxId - batchLimit ? 0 : current, replacement.lastId ?? highestId(replacement));
    if (!replacement.tasks) delete project.tasks;
    Object.assign(project, replacement, { lastId });
  }

  return { sources, calls, taskStates, batchLimit, validate, backup, restore, nextId, addNotes, putTask, remove, replace };
})();

if (typeof module !== 'undefined') module.exports = Workspace;
