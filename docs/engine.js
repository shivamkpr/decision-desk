'use strict';

const Desk = (() => {
  const skip = new Set(('a an and are as at be been before but by can could do for from had has have i if in ' +
    'is it its just me my not of on or our please should so that the their them there this to was we when ' +
    'with without would you your want need get how what about like').split(' '));
  const words = text => new Set((text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])
    .filter(word => word.length > 1 && !skip.has(word)));

  // k=1 with binary term frequency. A repeated word gets no extra vote.
  function train(notes) {
    const rows = notes.filter(note => note.idea).map(note => ({ note, terms: words(note.text) }));
    const freq = new Map();
    for (const { terms } of rows) {
      for (const term of terms) freq.set(term, (freq.get(term) || 0) + 1);
    }
    const weight = term => (1 + Math.log((rows.length + 1) / ((freq.get(term) || 0) + 1))) ** 2;
    const sum = terms => [...terms].reduce((acc, term) => acc + weight(term), 0);
    for (const row of rows) row.norm = Math.sqrt(sum(row.terms));

    return text => {
      const query = words(text);
      const length = Math.sqrt(sum(query));
      let best = { score: 0, note: null, shared: [] };
      for (const { note, terms, norm } of rows) {
        const shared = [...query].filter(term => terms.has(term));
        if (!shared.length) continue;
        const score = Math.min(1, sum(shared) / (norm * length));
        if (score > best.score) best = { score, note, shared };
      }
      return best;
    };
  }

  function suggest(match, cutoff) {
    return match.note && match.score >= cutoff ? match.note.idea : null;
  }

  // Never round a score up across a whole-percent slider boundary.
  function similarity(value) {
    const whole = Math.round(value * 100);
    const shown = (value * 100).toFixed(2);
    return (Number(shown) === whole && value < whole / 100 ? '<' + whole : shown) + '%';
  }

  function evaluate(predict, examples, cutoff) {
    const rows = examples.map(({ expected, text }) => {
      const match = predict(text);
      const idea = suggest(match, cutoff);
      const outcome = idea === null ? 'Review' : idea === expected ? 'Correct' : 'Wrong';
      return { expected, text, match, idea, outcome };
    });
    const correct = rows.filter(row => row.outcome === 'Correct').length;
    const wrong = rows.filter(row => row.outcome === 'Wrong').length;
    const offered = correct + wrong;
    return { rows, correct, wrong, offered, held: rows.length - offered,
      precision: offered ? correct / offered : null,
      coverage: rows.length ? offered / rows.length : null };
  }

  function rank(workspace, mode = 'value') {
    return workspace.ideas.map(idea => {
      const evidence = workspace.notes.filter(note => note.idea === idea.id);
      const reach = new Set(evidence.map(note => note.person.trim().toLowerCase())).size;
      const score = mode === 'reach' ? reach : reach * idea.impact / idea.days;
      return { ...idea, evidence, reach, score };
    }).sort((a, b) => b.score - a.score || b.reach - a.reach || a.days - b.days || a.id.localeCompare(b.id));
  }

  function record(workspace, id, mode, call, reason, sample = false) {
    const ranking = rank(workspace, mode);
    const index = ranking.findIndex(idea => idea.id === id);
    const idea = ranking[index];
    if (!idea?.reach || !reason.trim()) throw new Error('A decision needs evidence and a reason.');
    const other = ranking.find(item => item.id !== id && item.reach);
    return { ...idea, evidence: idea.evidence.map(note => ({ ...note })), rank: index + 1, mode, call, sample,
      reason: reason.trim(), date: new Date().toISOString(),
      alternative: other ? { title: other.title, score: other.score } : null };
  }

  const scoreLabel = value => Number(value.toFixed(2)).toString();
  const formula = item => item.mode === 'reach' ? item.reach + ' distinct members'
    : item.reach + ' members \u00d7 ' + item.impact + ' impact \u00f7 ' + item.days + ' days';

  function brief(item) {
    const plain = text => text.replace(/[\\\x60*_{}\[\]()<>#|!~]/g, '\\$&').replace(/\s+/g, ' ');
    const alt = item.alternative;
    return [
      '# ' + item.call + ': ' + plain(item.title), '',
      ...(item.sample ? ['Kiln Club demo workspace. The starter data is fictional.', ''] : []),
      item.date.slice(0, 10) + ' (UTC) | ' + (item.mode === 'reach' ? 'Reach' : 'Value per day') +
        ' | Rank ' + item.rank + ' | ' + formula(item) + ' = ' + scoreLabel(item.score),
      '', '**Why:** ' + plain(item.reason), '',
      '**Measure next:** ' + plain(item.measure), '',
      ...(alt ? ['**Alternative:** ' + plain(alt.title) + ' (' + scoreLabel(alt.score) + ')', ''] : []),
      '## Evidence at decision time', '',
      ...item.evidence.map(note => '- [' + note.id + '] ' + plain(note.person) + ' / ' + note.source + ': ' + plain(note.text)),
      ''
    ].join('\n');
  }

  return { train, suggest, similarity, evaluate, rank, record, scoreLabel, formula, brief };
})();

if (typeof module !== 'undefined') module.exports = Desk;
