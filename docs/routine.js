'use strict';

const Routine = (() => {
  const follow = typeof module !== 'undefined' ? require('./followup.js') : FollowUp;
  const repeats = typeof module !== 'undefined' ? require('./repeats.js') : Repeats;
  const workspace = typeof module !== 'undefined' ? require('./workspace.js') : Workspace;
  const guidance = typeof module !== 'undefined' ? require('./guidance.js') : Guidance;

  const needsPlan = (project, today) => follow.preferences(project).autoPlan && project.lastPlan?.day !== today;
  const pending = (project, today) => needsPlan(project, today) || repeats.pending(project, today).length > 0;

  function run(project, today, occurrenceIds) {
    const created = workspace.generateRepeats(project, today, occurrenceIds);
    const planning = needsPlan(project, today);
    if (!planning && !created.length) return null;
    const added = [];
    if (planning) {
      const { owner } = follow.preferences(project);
      const { ready, picks } = guidance.plan(project, today, owner, true);
      for (const task of ready) {
        if (task.planned || !picks.has(task.id)) continue;
        task.planned = today;
        added.push(task.id);
      }
      // Keep the day even after the last automatic pick is manually cleared or undone.
      project.lastPlan = { day: today, owner, added };
    }
    return { created, added };
  }

  // Carry a receipt over midnight only if automation alone explains the entire difference.
  function advance(before, after, current, today) {
    if (!pending(after, today)) return null;
    const expected = structuredClone(after);
    const { created } = run(expected, today);
    if (JSON.stringify(expected) !== JSON.stringify(current)) return null;
    // A restored schedule may catch up too. Keep existing occurrences' IDs and allocate above them.
    const ids = new Map(repeats.pending(after, today).map(({ task }, i) => [task.id, created[i].id]));
    const restored = structuredClone(before);
    if (current.lastId) restored.lastId = current.lastId;
    run(restored, today, ids);
    return restored;
  }

  function undo(project, today) {
    const plan = project.lastPlan;
    if (!plan || plan.day !== today) return;
    const ids = new Set(plan.added);
    for (const task of project.tasks || []) {
      if (ids.has(task.id) && task.planned === today) task.planned = null;
    }
    plan.added = [];
  }

  return { pending, run, advance, undo };
})();

if (typeof module !== 'undefined') module.exports = Routine;
