'use strict';

const Insights = (() => {
  const model = typeof module !== 'undefined' ? require('./engine.js') : Desk;
  const normalize = text => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const key = row => JSON.stringify([row.person.trim().toLowerCase(), normalize(row.text) || row.text.trim()]);
  const pending = row => !row.idea && !row.parked;

  function search(notes, ideas, query, source) {
    const terms = normalize(query).split(' ').filter(Boolean);
    if (!terms.length && !source) return notes;
    const titles = new Map(ideas.map(idea => [idea.id, idea.title]));
    return notes.filter(note => {
      if (source && note.source !== source) return false;
      if (!terms.length) return true;
      const content = normalize([note.id, note.person, note.source, note.text, titles.get(note.idea)].join(' '));
      return terms.every(term => content.includes(term));
    });
  }

  function plan(ranked, budget, weights = new Map()) {
    if (!Number.isInteger(budget) || budget < 1 || budget > 365) throw new Error('Use 1 to 365 whole days.');
    // Exact-day knapsack. Walk backwards so each idea can enter the plan only once.
    const slots = Array(budget + 1);
    slots[0] = { points: 0 };
    for (const idea of ranked) {
      const weight = weights.get(idea.id) ?? 100;
      if (![0, 50, 80, 100].includes(weight)) throw new Error('Unknown confidence setting.');
      if (!idea.reach || !weight) continue;
      for (let days = budget; days >= idea.days; days--) {
        const prior = slots[days - idea.days];
        if (!prior) continue;
        const points = prior.points + idea.reach * idea.impact * weight;
        if (!slots[days] || points > slots[days].points) slots[days] = { points, idea, prior };
      }
    }
    let used = 0;
    slots.forEach((slot, days) => {
      if (slot.points > slots[used].points) used = days;
    });
    const picks = [];
    for (let step = slots[used]; step.idea; step = step.prior) picks.push(step.idea);
    const members = new Set(picks.flatMap(idea => idea.evidence.map(n => n.person.trim().toLowerCase())));
    return { picks: picks.reverse(), days: used, points: slots[used].points / 100, members: members.size };
  }

  function duplicates(notes, incoming) {
    const seen = new Set(notes.map(key));
    return incoming.map(row => {
      const id = key(row);
      const repeat = seen.has(id);
      seen.add(id);
      return repeat;
    });
  }

  function reviewer(notes) {
    const predict = model.train(notes);
    const decisions = new Map();
    for (const note of notes) {
      const text = normalize(note.text);
      if (!text || pending(note)) continue;
      if (!decisions.has(text)) decisions.set(text, new Set());
      decisions.get(text).add(note.idea);
    }
    return (text, cutoff) => {
      const prior = decisions.get(normalize(text));
      const hold = prior?.size > 1 ? 'Conflicting reviews of this wording' :
        prior?.has(null) ? 'Previously set aside as no fit' : null;
      const match = hold ? { score: 0, shared: [], note: null } : predict(text);
      return { ...match, hold, suggested: model.suggest(match, cutoff) };
    };
  }

  // Keep the pre-review prediction, never a prediction on its own training text.
  function route(note, target, match, cutoff) {
    const from = note.idea || (note.parked ? 'park' : 'open');
    if (from === target) return;
    note.reviews ??= [];
    note.reviews.push({ at: new Date().toISOString(), from, target,
      candidate: match?.note?.idea ?? null, score: match?.score ?? 0, cutoff });
    note.parked = target === 'park';
    note.idea = note.parked || target === 'open' ? null : target;
  }

  function stageLabels(notes, choices, cutoff) {
    const predict = reviewer(notes);
    return notes.filter(note => choices.has(note.id)).map(note => {
      if (!pending(note) || note.reviews?.length) throw new Error('Use first-time pending notes only.');
      const draft = { ...note };
      route(draft, choices.get(note.id), predict(note.text, cutoff), cutoff);
      draft.reviews[0].labelFirst = true;
      return draft;
    });
  }

  function replay(notes, cutoff, labelFirst = false) {
    const examples = [];
    for (const note of notes) {
      const first = note.reviews?.find(review => review.from === 'open');
      if (!first || pending(note) || (labelFirst && !first.labelFirst)) continue;
      const { score, candidate } = first;
      const match = { score, note: candidate ? { idea: candidate } : null };
      const expected = labelFirst ? (first.target === 'park' ? null : first.target) : note.idea;
      examples.push({ note, original: model.suggest(match, first.cutoff), expected, match });
    }
    const result = model.evaluate(match => match, examples.map(row => ({ text: row.match, expected: row.expected })), cutoff);
    const rows = result.rows.map(({ idea, outcome }, i) => ({ ...examples[i], idea, outcome }));
    const regressions = rows.filter(r => r.outcome === 'Wrong' && (!r.original || r.original === r.expected));
    const lost = rows.filter(r => r.outcome === 'Review' && r.original && r.original === r.expected);
    const avoided = rows.filter(r => r.outcome === 'Review' && r.original && r.original !== r.expected);
    return { ...result, rows, regressions, lost, avoided };
  }

  const ignored = new Set(('the and but would could should have has had does did need needs want like just this that ' +
    'are can from for one any all our about with was not how when what where please get more also let every ' +
    'before after instead much really some will your you without into there here help make able use becomes').split(' '));

  function terms(text) {
    const tokens = normalize(text).split(' ').filter(word => word.length > 2 && !ignored.has(word));
    const terms = new Map();
    for (const word of tokens) {
      const root = word.replace(/([^s])s$/, '$1');
      if (!terms.has(root)) terms.set(root, word);
    }
    return terms;
  }

  // Seed a group with a real comment; verify that every member shares a term with the seed.
  // Retry ungrouped notes once with a looser threshold. Never assign a label here.
  function discover(notes) {
    const pool = notes.filter(pending).slice(0, 500).map(note => ({ note, terms: terms(note.text) }));
    const postings = new Map();
    for (const row of pool) {
      for (const term of row.terms.keys()) {
        if (!postings.has(term)) postings.set(term, []);
        postings.get(term).push(row);
      }
    }
    const weight = term => 1 + Math.log((pool.length + 1) / (postings.get(term).length + 1));
    for (const row of pool) {
      row.norm = Math.sqrt([...row.terms.keys()].reduce((sum, t) => sum + weight(t), 0));
    }
    const remaining = new Set(pool);
    const groups = [];
    const common = term => pool.length >= 5 && postings.get(term).length > pool.length * 0.7;
    let passes = 0;
    for (const cutoff of [0.38, 0.18]) {
      if (remaining.size < 2) break;
      passes++;
      for (const seed of remaining) {
        const scores = new Map();
        for (const term of seed.terms.keys()) {
          const hits = postings.get(term);
          // Repetition can be the strongest signal in a small, focused batch.
          // Only suppress ubiquitous terms when relaxing the match on retry.
          if (hits.length < 2 || (passes === 2 && common(term))) continue;
          const value = weight(term);
          for (const row of hits) {
            if (remaining.has(row) && row !== seed) scores.set(row, (scores.get(row) || 0) + value);
          }
        }
        const candidates = [...scores].filter(([row, sum]) => sum >= cutoff * seed.norm * row.norm);
        if (!candidates.length) continue;
        const support = new Map();
        for (const [row] of candidates) {
          for (const term of row.terms.keys()) {
            if (seed.terms.has(term)) support.set(term, (support.get(term) || 0) + 1);
          }
        }
        const ranked = [...support].sort(([a, x], [b, y]) => y * weight(b) - x * weight(a));
        const anchor = ranked.find(([t]) => !common(t))?.[0] || (passes === 1 && ranked[0]?.[0]);
        if (!anchor) continue;
        const group = [seed, ...candidates.map(([row]) => row).filter(row => row.terms.has(anchor))];
        const shared = [anchor, ...ranked.map(([t]) => t).filter(t =>
          t !== anchor && group.every(row => row.terms.has(t)))].slice(0, 3).map(t => seed.terms.get(t));
        if (group.length < 2 || !group.every(row => remaining.has(row) && row.terms.has(anchor))) continue;
        const title = shared.join(' / ').slice(0, 72);
        groups.push({ title: title[0].toUpperCase() + title.slice(1), shared, notes: group.map(row => row.note), pass: passes });
        for (const row of group) remaining.delete(row);
      }
    }
    return { groups: groups.sort((a, b) => b.notes.length - a.notes.length), passes,
      examined: pool.length, unmatched: remaining.size };
  }

  function draftTitle(text) {
    const label = [...terms(text).values()].slice(0, 4).join(' ') || text.trim();
    return (label[0].toUpperCase() + label.slice(1)).replace(/[\r\n]+/g, ' ').slice(0, 72);
  }

  return { normalize, duplicates, pending, search, plan, reviewer, route, stageLabels, replay, discover, draftTitle };
})();

if (typeof module !== 'undefined') module.exports = Insights;
