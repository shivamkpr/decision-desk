'use strict';

const Reminders = (() => {
  const follow = typeof module !== 'undefined' ? require('./followup.js') : FollowUp;
  const portfolio = typeof module !== 'undefined' ? require('./portfolio.js') : Portfolio;
  const repeats = typeof module !== 'undefined' ? require('./repeats.js') : Repeats;
  const validTime = time => typeof time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);
  const localTime = date => date.toTimeString().slice(0, 5);

  function schedule(project, start, today = start, firstAlertOnly = false) {
    const days = new Map();
    const archived = new Set(project.initiatives?.filter(i => i.archived).map(i => i.id));
    function add(due, kind, title) {
      const date = due < start ? start : due;
      if (!days.has(date)) days.set(date, { date, tasks: [], reviews: [], standups: [] });
      (days.get(date)[kind] ??= []).push(title);
    }
    for (const task of project.tasks || []) {
      if (task.status === 'Done') {
        if (task.repeat && !task.repeat.paused && !archived.has(task.initiative)) {
          const next = repeats.nextDate(task);
          if (next) add(next, 'tasks', task.title);
        }
        continue;
      }
      const events = new Map();
      const event = (day, kind) => events.set(day < start ? start : day, kind);
      event(task.due, 'tasks');
      if (task.followUp && !task.followUp.replied && !task.repeat?.paused && !archived.has(task.initiative)) {
        event(task.followUp.next, 'requests');
      }
      if (task.blockedSince) {
        const flag = new Date(task.blockedSince + 'T00:00:00Z');
        flag.setUTCDate(flag.getUTCDate() + follow.preferences(project).escalate + 1);
        const due = task.due < start ? start : task.due;
        if (flag <= Date.parse(due)) event(flag.toISOString().slice(0, 10), 'standups');
      }
      for (const day of [...events.keys()].sort()) {
        add(day, events.get(day), task.title);
        if (firstAlertOnly) break;
      }
    }
    for (const item of project.decisions) {
      if (item.plan?.due) add(item.plan.due, 'reviews', item.title);
    }
    for (const meeting of portfolio.upcoming(project)) add(meeting.next, 'meetings', meeting.title);
    for (const goal of project.goals || []) {
      if (goal.archived) continue;
      const { latest } = portfolio.readingsAsOf(goal, today);
      if (!latest || !follow.compare(goal, latest.value).met) add(goal.due, 'goals', goal.name);
    }
    return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
  }

  function summary(day) {
    return [[day.tasks, 'task'], [day.reviews, 'review'], [day.standups, 'standup flag'],
      [day.meetings || [], 'meeting'], [day.goals || [], 'goal'], [day.requests || [], 'follow-up']]
      .filter(([items]) => items.length)
      .map(([items, label]) => items.length + ' ' + label + (items.length === 1 ? '' : 's')).join(' · ');
  }

  function ready(setting, now) {
    return validTime(setting?.time) && localTime(now) >= setting.time && setting.last !== follow.currentDate(now);
  }

  function due(project, now) {
    const today = follow.currentDate(now);
    const first = schedule(project, today)[0];
    return first?.date === today ? first : null;
  }

  // A blocker stays outstanding after its first flag. Never count it again at the deadline.
  function counts(project, today = follow.currentDate()) {
    return schedule(project, today, today, true).map(day => ({
      date: day.date, count: day.tasks.length + day.standups.length + day.reviews.length +
        (day.meetings?.length || 0) + (day.goals?.length || 0) + (day.requests?.length || 0)
    }));
  }

  function firstSlot(time, now, weekdays = false) {
    if (!validTime(time)) throw new Error('Choose a local time.');
    const first = new Date(now);
    if (localTime(now) >= time) first.setDate(first.getDate() + 1);
    while (weekdays && [0, 6].includes(first.getDay())) first.setDate(first.getDate() + 1);
    return follow.currentDate(first);
  }

  function calendarDays(project, time, now) {
    return schedule(project, firstSlot(time, now), follow.currentDate(now));
  }

  // iCalendar TEXT escaping precedes folding at 75 UTF-8 octets, including the continuation space.
  function text(value) {
    return value.replace(/([\\,;])/g, '\\$1').replace(/\r\n?|\n/g, '\\n');
  }

  function fold(line) {
    let result = '', length = 0;
    for (const char of line) {
      const code = char.codePointAt(0);
      const size = code < 128 ? 1 : code < 2048 ? 2 : code < 65536 ? 3 : 4;
      if (length + size > 75) {
        result += '\r\n ';
        length = 1;
      }
      result += char;
      length += size;
    }
    return result;
  }

  function calendar(name, days, time, includeTitles = false, now = new Date(), routine = '') {
    if (!validTime(time)) throw new Error('Choose a local time.');
    if (routine) {
      if (!['daily', 'weekdays'].includes(routine)) throw new Error('Choose a check-in pattern.');
      days = [{ date: firstSlot(time, now, routine === 'weekdays') }];
    }
    if (!days.length) throw new Error('No tasks or reviews scheduled.');
    const demo = name === 'Kiln Club';
    const stamp = now.toISOString().slice(0, 19).replace(/[-:]/g, '') + 'Z';
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Decision Desk//Reminders//EN'];
    for (const day of days) {
      const date = day.date.replace(/-/g, '');
      const title = (demo ? 'Kiln Club (demo)' : 'Decision Desk') + ': ' + (routine ? 'Review today’s plan' : summary(day));
      const details = ['Open Today in Decision Desk to check the latest work.'];
      if (includeTitles && !routine) {
        for (const task of day.tasks) details.push('Task: ' + task);
        for (const review of day.reviews) details.push('Review: ' + review);
        for (const task of day.standups) details.push('Raise at standup: ' + task);
        for (const task of day.requests || []) details.push('Follow up: ' + task);
        for (const meeting of day.meetings || []) details.push('Prepare: ' + meeting);
        for (const goal of day.goals || []) details.push('Check goal: ' + goal);
      }
      lines.push('BEGIN:VEVENT', 'UID:decision-desk-' + (demo ? 'sample-' : 'own-') + (routine ? 'check-in' : date) + '@shivamkpr.github.io',
        'DTSTAMP:' + stamp, 'DTSTART:' + date + 'T' + time.replace(':', '') + '00', 'DURATION:PT5M',
        ...(routine ? ['RRULE:FREQ=' + (routine === 'daily' ? 'DAILY' : 'WEEKLY;BYDAY=MO,TU,WE,TH,FR')] : []),
        'TRANSP:TRANSPARENT', 'CLASS:PRIVATE', 'SUMMARY:' + text(title), 'DESCRIPTION:' + text(details.join('\n')),
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT0S', 'DESCRIPTION:' + text(title), 'END:VALARM', 'END:VEVENT');
    }
    return lines.concat('END:VCALENDAR', '').map(fold).join('\r\n');
  }

  return { validTime, summary, ready, due, counts, firstSlot, calendarDays, calendar };
})();

if (typeof module !== 'undefined') module.exports = Reminders;
