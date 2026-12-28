'use strict';

const workspaceData = typeof module !== 'undefined' ? require('./workspace.js') : Workspace;
const reminderData = typeof module !== 'undefined' ? require('./reminders.js') : Reminders;

// Re-read inside the lock. A storage event can arrive after a second tab has clicked Save.
function deskStore(initial, storage, locks) {
  const key = 'decision-desk:v1';
  let memory = initial();

  function validate(state) {
    if (!['own', 'sample'].includes(state.active) || !['reach', 'value'].includes(state.mode) ||
        !Number.isFinite(state.cutoff) || state.cutoff < 0 || state.cutoff > 1) {
      throw new Error('Unreadable workspace');
    }
    // Existing desks shared one cutoff. Seed the personal setting before either one changes.
    if (state.ownCutoff === undefined) state.ownCutoff = state.cutoff;
    if (!Number.isFinite(state.ownCutoff) || state.ownCutoff < 0 || state.ownCutoff > 1) {
      throw new Error('Unreadable personal cutoff');
    }
    workspaceData.validate(state.sample, 'Kiln Club');
    workspaceData.validate(state.own, 'My desk');
    return state;
  }

  function read() {
    if (!storage) return structuredClone(memory);
    const raw = storage.getItem(key);
    return raw === null ? initial() : validate(JSON.parse(raw));
  }

  async function write(change) {
    function commit() {
      const latest = read();
      if (change(latest) === skipWrite) return latest;
      validate(latest);
      if (storage) storage.setItem(key, JSON.stringify(latest));
      else memory = structuredClone(latest);
      return latest;
    }
    return storage && locks ? locks.request(key, async () => commit()) : commit();
  }

  const skipWrite = Symbol('skip');

  // Read the saved schedule and work inside the same lock that claims today's alert.
  async function claimReminder(desk, now) {
    let day;
    const state = await write(latest => {
      const setting = latest.reminders?.[desk];
      if (!reminderData.ready(setting, now)) return skipWrite;
      day = reminderData.due(latest[desk], now);
      if (!day) return skipWrite;
      setting.last = day.date;
    });
    return { day, setting: state.reminders?.[desk] };
  }

  return { key, read, write, claimReminder };
}

class DeskError extends Error {}

function requireCurrent(previous, latest) {
  if (JSON.stringify(previous) !== JSON.stringify(latest)) {
    throw new DeskError('Another tab changed this data. Nothing was saved. Copy any draft, then close and review the latest version.');
  }
}

function currentDecision(previous, project, index) {
  const prior = previous.decisions[index];
  const current = prior.uid ? project.decisions.find(item => item.uid === prior.uid) : project.decisions[index];
  requireCurrent(prior, current);
  return current;
}

function requireReviewInputs(previous, project, cutoff, latestCutoff) {
  requireCurrent(previous.notes, project.notes);
  requireCurrent(previous.ideas.map(i => [i.id, i.title]), project.ideas.map(i => [i.id, i.title]));
  requireCurrent(cutoff, latestCutoff);
}

function requireRankingInputs(previous, project) {
  requireCurrent(previous.ideas, project.ideas);
  requireCurrent(previous.notes.filter(note => note.idea), project.notes.filter(note => note.idea));
}

if (typeof module !== 'undefined') module.exports = { deskStore, requireCurrent, currentDecision, requireReviewInputs, requireRankingInputs, DeskError };
