// moriori.org build tool
// Netlify runs this on every update (see netlify.toml). It reads the
// dictionary (dictionary.json), checks it, turns it into the form the
// website uses, puts it into the page design (index.html), and copies the
// website files into the "dist" folder, which Netlify publishes.
// It uses only built-in Node features, so there is nothing to install.

const fs = require('fs');
const crypto = require('crypto');
const path = require('path');

const ROOT = __dirname;
const OUT = path.join(ROOT, 'dist');
const PLACEHOLDER = '__DICTIONARY_DATA__';

// Safety limit: the build stops if the dictionary suddenly has fewer
// entries than this (for example after an accidental deletion).
const MINIMUM_ENTRIES = 3100;

// Only these kinds of files are copied to the live website.
const PUBLISH_EXTENSIONS = new Set([
  '.html', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.ico',
  '.txt', '.xml', '.webmanifest', '.pdf', '.mp3', '.m4a'
]);

// Fields every entry, definition and source must have, and their types.
const ENTRY_FIELDS = {
  id: 'number', headword: 'string', senses: 'array', cognate: 'string', tags: 'array',
  unassigned_sources: 'array', check_sources: 'boolean'
};
const SENSE_FIELDS = {
  id: 'number', type: 'string', meaning: 'string', short: 'string', notes: 'string',
  examples: 'array', sources: 'array', see_also: 'array'
};
const SOURCE_FIELDS = { id: 'string', short: 'string', citation: 'string', quick: 'boolean' };

function fail(message) {
  console.error('\nBUILD STOPPED: ' + message);
  console.error('The live website has NOT been changed.\n');
  process.exit(1);
}
const typeOf = v => Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v;
const label = e => 'Entry ' + (e && e.id) + (e && e.headword ? ' (' + e.headword + ')' : '');

// ---------------------------------------------------------------------
// 1. Read and check the dictionary
// ---------------------------------------------------------------------
let data;
try {
  data = JSON.parse(fs.readFileSync(path.join(ROOT, 'dictionary.json'), 'utf8'));
} catch (e) {
  fail('dictionary.json could not be read. It may be missing or contain a typing error.\n' + e.message);
}
const entries = data && data.entries;
const sources = data && data.sources;
if (!Array.isArray(entries)) fail('dictionary.json should contain a list called "entries".');
if (!Array.isArray(sources)) fail('dictionary.json should contain a list called "sources".');
if (entries.length < MINIMUM_ENTRIES) {
  fail('The dictionary has only ' + entries.length + ' entries, fewer than the safety minimum of ' +
       MINIMUM_ENTRIES + '. If this is intentional, lower MINIMUM_ENTRIES in build.js.');
}

const problems = [];
const check = (obj, fields, where) => {
  for (const [field, type] of Object.entries(fields)) {
    if (!obj || !(field in obj)) problems.push(where + ': missing "' + field + '"');
    else if (typeOf(obj[field]) !== type) problems.push(where + ': "' + field + '" should be ' + type);
  }
};
const sourceById = new Map();
for (const s of sources) {
  check(s, SOURCE_FIELDS, 'Source ' + (s && s.id));
  if (s && sourceById.has(s.id)) problems.push('Source ' + s.id + ' is listed twice');
  else if (s) sourceById.set(s.id, s);
}
const byId = new Map();
for (const e of entries) {
  check(e, ENTRY_FIELDS, label(e));
  if (!e) continue;
  if (!Number.isInteger(e.id) || e.id < 1) problems.push(label(e) + ': id must be a whole number above 0');
  else if (byId.has(e.id)) problems.push(label(e) + ': id ' + e.id + ' is used more than once');
  else byId.set(e.id, e);
  if (typeof e.headword === 'string') {
    if (!e.headword.trim()) problems.push(label(e) + ': empty headword');
    else if (e.headword.includes('/')) problems.push(label(e) + ': the headword should be one spelling only');
  }
  if (Array.isArray(e.senses)) {
    if (!e.senses.length) problems.push(label(e) + ': has no definitions');
    const seen = new Set();
    e.senses.forEach((s, i) => {
      check(s, SENSE_FIELDS, label(e) + ', definition ' + (i + 1));
      if (s && seen.has(s.id)) problems.push(label(e) + ': two definitions share id ' + s.id);
      if (s) seen.add(s.id);
      (s && Array.isArray(s.sources) ? s.sources : []).forEach(id => {
        if (!sourceById.has(id)) problems.push(label(e) + ', definition ' + (i + 1) + ': unknown source "' + id + '"');
      });
    });
  }
  (Array.isArray(e.unassigned_sources) ? e.unassigned_sources : []).forEach(id => {
    if (!sourceById.has(id)) problems.push(label(e) + ': unknown source "' + id + '"');
  });
}
// See also links point at a definition of another entry, written "entry:definition".
const senseOf = ref => {
  const m = /^(\d+):(\d+)$/.exec(ref || '');
  const e = m && byId.get(Number(m[1]));
  return e && e.senses.find(s => s.id === Number(m[2]));
};
for (const e of entries) {
  for (const s of (e && Array.isArray(e.senses) ? e.senses : [])) {
    for (const ref of (Array.isArray(s.see_also) ? s.see_also : [])) {
      if (ref === e.id + ':' + s.id) problems.push(label(e) + ': a definition links to itself');
      else if (!senseOf(ref)) problems.push(label(e) + ': See also links to ' + ref + ', which does not exist');
    }
  }
}
if (problems.length) fail(problems.length + ' problem(s) in the dictionary:\n  ' + problems.slice(0, 30).join('\n  '));

// See also links are always two-way: if A links to B, B links to A.
let addedLinks = 0;
for (const e of entries) {
  for (const s of e.senses) {
    for (const ref of s.see_also) {
      const other = senseOf(ref), back = e.id + ':' + s.id;
      if (!other.see_also.includes(back)) { other.see_also.push(back); addedLinks++; }
    }
  }
}

// ---------------------------------------------------------------------
// 2. Turn entries into the form the website uses
//    Definitions are numbered automatically from their order.
// ---------------------------------------------------------------------
// The page receives each citation once, and definitions refer to them by number.
// Empty fields are left out to keep the page small.
const citationList = [], citationIndex = new Map();
const citations = ids => ids.map(id => {
  if (!citationIndex.has(id)) { citationIndex.set(id, citationList.length); citationList.push(sourceById.get(id).citation); }
  return citationIndex.get(id);
});
const relatedOf = s => {
  const out = [];
  for (const ref of s.see_also) {
    const other = senseOf(ref);
    const text = byId.get(Number(ref.split(':')[0])).headword.trim() + '|' + other.short;
    if (!out.includes(text)) out.push(text);
  }
  return out;
};
const compact = obj => {
  for (const k of Object.keys(obj)) {
    const v = obj[k];
    if (v === '' || (Array.isArray(v) && !v.length)) delete obj[k];
  }
  return obj;
};

const site = [];
for (const e of entries) {
  site.push(compact({
    display_word: e.headword.trim(),
    cognate: e.cognate,
    senses: e.senses.map(s => compact({
      type: s.type, meaning: s.meaning, short: s.short, notes: s.notes,
      examples: s.examples.map(x => compact(Object.assign({}, x))),
      sources: citations(s.sources), related: relatedOf(s)
    })),
    sources: citations(e.unassigned_sources)
  }));
}

// Alphabetical order ignores macrons and other marked letters, capitals,
// and a leading hyphen. Entries that tie keep their order in the file.
const sortKey = w => w.replace(/[^\x00-\x7f]/g, '').toLowerCase().replace(/^-+/, '');
site.forEach(s => { s._k = sortKey(s.display_word); });
site.sort((a, b) => (a._k < b._k ? -1 : a._k > b._k ? 1 : 0));
site.forEach(s => { delete s._k; });

// Write the data in exactly the original format: no spaces, and every
// non-English character written as a \u code.
const serialise = data => JSON.stringify(data).replace(/[\u007f-\uffff]/g,
  c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));

// ---------------------------------------------------------------------
// 3. Put the dictionary into the page design and copy website files
// ---------------------------------------------------------------------
const template = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const count = template.split(PLACEHOLDER).length - 1;
if (count !== 1) fail('index.html should contain ' + PLACEHOLDER + ' exactly once (found ' + count + ').');
const page = template.replace(PLACEHOLDER, () => serialise({ citations: citationList, entries: site }));

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT);
let copied = 0;
for (const name of fs.readdirSync(ROOT)) {
  const full = path.join(ROOT, name);
  if (name === 'index.html' || name.startsWith('.') || !fs.statSync(full).isFile()) continue;
  if (!PUBLISH_EXTENSIONS.has(path.extname(name).toLowerCase())) continue;
  fs.copyFileSync(full, path.join(OUT, name));
  copied++;
}
fs.writeFileSync(path.join(OUT, 'index.html'), page);

// Record which version of the dictionary this build contains, so the
// nightly update and the admin page can tell whether saved changes are
// waiting to be published. (This is the file's GitHub "blob" id.)
const raw = fs.readFileSync(path.join(ROOT, 'dictionary.json'));
const blob = crypto.createHash('sha1').update('blob ' + raw.length + '\0').update(raw).digest('hex');
fs.writeFileSync(path.join(OUT, 'version.json'), JSON.stringify({ dictionary: blob, built: new Date().toISOString() }));

console.log('Build complete: ' + entries.length + ' dictionary entries, ' + (copied + 1) + ' files published.' +
  (addedLinks ? ' Added ' + addedLinks + ' missing return link(s).' : ''));
