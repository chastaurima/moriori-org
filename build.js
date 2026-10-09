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

// Fields every entry must have, and the type of each.
const REQUIRED = {
  id: 'number', headword: 'string', definition: 'string', short: 'string',
  cognate: 'string', notes: 'string', examples: 'array', source: 'string',
  see_also: 'array', tags: 'array'
};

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
let entries;
try {
  entries = JSON.parse(fs.readFileSync(path.join(ROOT, 'dictionary.json'), 'utf8')).entries;
} catch (e) {
  fail('dictionary.json could not be read. It may be missing or contain a typing error.\n' + e.message);
}
if (!Array.isArray(entries)) fail('dictionary.json should contain a list called "entries".');
if (entries.length < MINIMUM_ENTRIES) {
  fail('The dictionary has only ' + entries.length + ' entries, fewer than the safety minimum of ' +
       MINIMUM_ENTRIES + '. If this is intentional, lower MINIMUM_ENTRIES in build.js.');
}

// Older data listed other spellings separately under "forms". They are now
// See also links: any that remain are moved to the start of See also.
for (const e of entries) {
  if (e && Array.isArray(e.forms)) {
    e.see_also = e.forms.filter(id => !(e.see_also || []).includes(id)).concat(e.see_also || []);
  }
  if (e) delete e.forms;
}

const problems = [];
const byId = new Map();
for (const e of entries) {
  for (const [field, type] of Object.entries(REQUIRED)) {
    if (!e || !(field in e)) problems.push(label(e) + ': missing "' + field + '"');
    else if (typeOf(e[field]) !== type) problems.push(label(e) + ': "' + field + '" should be ' + type);
  }
  if (!e) continue;
  if (!Number.isInteger(e.id) || e.id < 1) problems.push(label(e) + ': id must be a whole number above 0');
  else if (byId.has(e.id)) problems.push(label(e) + ': id ' + e.id + ' is used more than once');
  else byId.set(e.id, e);
  if (typeof e.headword === 'string') {
    if (!e.headword.trim()) problems.push(label(e) + ': empty headword');
    else if (e.headword.includes('/')) problems.push(label(e) + ': the headword should be one spelling only; other spellings are separate entries linked under See also');
  }
}
const LINK_FIELDS = { see_also: 'See also' };
for (const e of entries) {
  for (const [field, name] of Object.entries(LINK_FIELDS)) {
    if (!e || !Array.isArray(e[field])) continue;
    for (const target of e[field]) {
      if (target === e.id) problems.push(label(e) + ': links to itself under ' + name);
      else if (!byId.has(target)) problems.push(label(e) + ': ' + name + ' links to id ' + target + ', which does not exist');
    }
  }
}
if (problems.length) fail(problems.length + ' problem(s) in the dictionary:\n  ' + problems.slice(0, 30).join('\n  '));

// See also links are always two-way: if A links to B, B links to A.
let addedLinks = 0;
for (const field of Object.keys(LINK_FIELDS)) {
  for (const e of entries) {
    for (const target of e[field]) {
      const other = byId.get(target);
      if (!other[field].includes(e.id)) { other[field].push(e.id); addedLinks++; }
    }
  }
}

// ---------------------------------------------------------------------
// 2. Turn entries into the form the website uses
//    Each entry is one spelling; related spellings are See also links.
// ---------------------------------------------------------------------
function relatedOf(e) {
  const out = [];
  for (const target of e.see_also) {
    const other = byId.get(target);
    const text = other.headword.trim() + '|' + other.short;
    if (!out.includes(text)) out.push(text);
  }
  return out;
}

const site = [];
for (const e of entries) {
  const word = e.headword.trim();
  site.push({
    display_word: word,
    headword: word,
    variants: [word],
    variant_forms: [],
    is_primary: true,
    definition: e.definition,
    short: e.short,
    cognate: e.cognate,
    notes: e.notes,
    examples: e.examples,
    source: e.source,
    related: relatedOf(e)
  });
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
const page = template.replace(PLACEHOLDER, () => serialise(site));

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
