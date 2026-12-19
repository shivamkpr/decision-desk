'use strict';

// A pasted spreadsheet uses tabs. CSV also allows escaped quotes and multiline comments.
function feedbackRows(input, { sources, batchLimit }) {
  const raw = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (raw.length > 1_000_000) throw new Error('Use a smaller batch (up to one million characters).');
  const sep = /^[^\n,]*\t/.test(raw.trimStart()) ? '\t' : ',';
  const rows = [];
  let row = [], value = '', quoted = false, closed = false, first = true;
  let line = 1, start = 1;
  const fail = message => { throw new Error('Line ' + start + ': ' + message); };

  function finishRow() {
    if (row.length === 1 && !row[0] && !closed) return;
    const [person, channel, text] = row;
    if (row.length !== 3) fail('expected three columns: person, source, text. Quote comments containing commas.');
    if (first && row.map(cell => cell.toLowerCase()).join(',') === 'person,source,text') {
      first = false;
      return;
    }
    first = false;
    const source = sources.find(name => name.toLowerCase() === channel.toLowerCase());
    if (!person || person.length > 24 || /[\n\0]/.test(person)) fail('use a single member ID, 1 to 24 characters.');
    if (!source) fail('source must be ' + sources.join(', ') + '.');
    if (!text || text.length > 600 || text.includes('\0')) fail('comment must be 1 to 600 characters.');
    if (rows.length >= batchLimit) fail('import up to ' + batchLimit + ' notes at a time.');
    rows.push({ person, source, text });
  }

  for (let i = 0; i <= raw.length; i++) {
    const char = i === raw.length ? '\n' : raw[i];
    if (quoted) {
      if (char === '"' && raw[i + 1] === '"') { value += '"'; i++; }
      else if (char === '"') { quoted = false; closed = true; }
      else value += char;
    } else if (char === sep || char === '\n') {
      row.push(value.trim());
      if (char === '\n') {
        finishRow();
        row = [];
        start = line + 1;
      }
      value = '';
      closed = false;
    } else if (closed) {
      if (char.trim()) fail('unexpected text after a closing quote.');
    } else if (char === '"') {
      if (value.trim()) fail('quote the entire field; double embedded quotes.');
      quoted = true;
    } else value += char;
    if (char === '\n') line++;
  }
  if (quoted) fail('missing closing quote.');
  if (!rows.length) throw new Error('Include at least one feedback row.');
  return rows;
}

if (typeof module !== 'undefined') module.exports = feedbackRows;
