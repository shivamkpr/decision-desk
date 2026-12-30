'use strict';

const workspaceData = typeof module !== 'undefined' ? require('./workspace.js') : Workspace;
const reminderData = typeof module !== 'undefined' ? require('./reminders.js') : Reminders;

// Re-read inside the lock. A storage event can arrive after a second tab has clicked Save.
function deskStore(initial, storage, locks, alerts) {
  const key = 'decision-desk:v1';
  let memory = initial();
  let alertError = false;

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

  const exclusive = run => storage && locks ? locks.request(key, run) : run();
  const desks = ['own', 'sample'];
  const skipWrite = Symbol('skip');

  function persist(state) {
    if (storage) storage.setItem(key, JSON.stringify(state));
    else memory = structuredClone(state);
  }

  // An unreadable worker claim is not an empty cache. Keep saving work, but don't overwrite it.
  async function reconcile(state) {
    if (!locks) {
      alertError = true;
      return false;
    }
    try {
      const entries = await alerts.read();
      for (const desk of desks) {
        const setting = state.reminders[desk];
        const claimed = entries[desk]?.last;
        if (setting?.background && claimed && claimed > (setting.last || '')) setting.last = claimed;
      }
      return true;
    } catch {
      alertError = true;
      return false;
    }
  }

  async function refresh(state) {
    try {
      await alerts.store(alerts.snapshot(state, reminderData));
      alertError = false;
    } catch {
      // A stale snapshot could notify about completed work.
      alertError = true;
      try { await alerts.store({}); }
      catch { try { await alerts.stop(); } catch {} }
    }
  }

  async function write(change, refreshAlerts = false) {
    return exclusive(async () => {
      const latest = read();
      const background = alerts?.enabled(latest);
      const scheduled = background ? desks.filter(desk => latest.reminders[desk]?.background) : [];
      const reconciled = !background || await reconcile(latest);
      if (change(latest, skipWrite) === skipWrite) return latest;
      validate(latest);
      const enabled = alerts?.enabled(latest);
      const revoked = scheduled.filter(desk => !latest.reminders?.[desk]?.background);
      if (enabled && (!background || refreshAlerts)) {
        try { await alerts.start(); }
        catch { throw new DeskError('Background checks unavailable. Open the installed app and allow periodic sync, or uncheck background checks and use the calendar.'); }
      }
      // An explicit opt-out must reach the worker even if localStorage is full.
      if (revoked.length) {
        try {
          if (!enabled) await alerts.stop();
          else for (const desk of revoked) await alerts.remove(desk);
          if (!enabled) alertError = false;
        } catch {
          alertError = true;
          throw new DeskError('Could not clear background alerts. Check browser storage and retry.');
        }
      }
      try {
        persist(latest);
      } catch (error) {
        if (enabled && !background) {
          try { await alerts.stop(); } catch {}
        }
        if (revoked.length) {
          throw new DeskError('Background schedule cleared, but browser storage did not save the change. Alerts may resume. Free space and retry.');
        }
        throw error;
      }
      if (enabled && reconciled) await refresh(latest);
      return latest;
    });
  }

  // Share the worker's lock through display. Rejection leaves the reminder eligible for retry.
  async function claimReminder(desk, now, show) {
    return exclusive(async () => {
      let latest = read();
      let setting = latest.reminders?.[desk];
      if (setting?.background && !await reconcile(latest)) return { setting };
      if (!reminderData.ready(setting, now)) return { setting };
      const day = reminderData.due(latest[desk], now);
      if (!day) return { setting };
      // Without Web Locks, reserve only the display window. A closed tab must not block the day.
      const pending = storage && !locks && key + ':alert:' + desk;
      const expires = String(Date.now() + 15000);
      if (pending) {
        if (Number(storage.getItem(pending)) > Date.now()) return { setting };
        storage.setItem(pending, expires);
      }
      try {
        await show(day, setting);
        // Even one tab can save edits while an unlocked browser waits for display.
        if (!storage || !locks) {
          latest = read();
          setting = latest.reminders?.[desk];
          if (!reminderData.ready(setting, now)) return { setting };
        }
        setting.last = day.date;
        if (setting.background) await refresh(latest);
        persist(latest);
        return { day, setting };
      } finally {
        if (pending && storage.getItem(pending) === expires) storage.removeItem(pending);
      }
    });
  }

  return { key, read, write, claimReminder, get alertError() { return alertError; } };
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
