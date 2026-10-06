// moriori.org build tool
// Netlify runs this on every update (see netlify.toml).
// It puts the dictionary data (dictionary.json) into the page design
// (index.html) and copies the website files into the "dist" folder, which
// Netlify then publishes. It uses only built-in Node features, so there is
// nothing extra to install.

const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const OUT = path.join(ROOT, 'dist');
const PLACEHOLDER = '__DICTIONARY_DATA__';

// Only these kinds of files are copied to the live website.
const PUBLISH_EXTENSIONS = new Set([
  '.html', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.ico',
  '.txt', '.xml', '.webmanifest', '.pdf', '.mp3', '.m4a'
]);

// Required fields for every dictionary entry, with the type each must have.
const REQUIRED = {
  display_word: 'string', headword: 'string', variants: 'array',
  variant_forms: 'array', is_primary: 'boolean', definition: 'string',
  short: 'string', cognate: 'string', notes: 'string', examples: 'array',
  source: 'string', related: 'array'
};

// The dictionary must never shrink suddenly (for example after an
// accidental deletion). The build stops if it has fewer entries than this.
const MINIMUM_ENTRIES = 3000;

function fail(message) {
  console.error('\nBUILD STOPPED: ' + message);
  console.error('The live website has NOT been changed.\n');
  process.exit(1);
}

function typeOf(v) {
  return Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v;
}

// Writes JSON in exactly the same format as the original website data:
// no spaces, and every non-English character written as a \u code.
function serialise(data) {
  return JSON.stringify(data).replace(/[\u007f-\uffff]/g,
    c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
}

// 1. Read and check the dictionary
let entries;
try {
  entries = JSON.parse(fs.readFileSync(path.join(ROOT, 'dictionary.json'), 'utf8'));
} catch (e) {
  fail('dictionary.json could not be read. It may be missing or contain a typing error.\n' + e.message);
}
if (!Array.isArray(entries)) fail('dictionary.json should contain a list of entries.');
if (entries.length < MINIMUM_ENTRIES) {
  fail('The dictionary has only ' + entries.length + ' entries, fewer than the safety minimum of ' +
       MINIMUM_ENTRIES + '. If this is intentional, lower MINIMUM_ENTRIES in build.js.');
}
const problems = [];
entries.forEach((e, i) => {
  const label = 'Entry ' + (i + 1) + (e && e.display_word ? ' (' + e.display_word + ')' : '');
  for (const [field, type] of Object.entries(REQUIRED)) {
    if (!e || !(field in e)) problems.push(label + ': missing "' + field + '"');
    else if (typeOf(e[field]) !== type) problems.push(label + ': "' + field + '" should be ' + type);
  }
  if (e && typeof e.headword === 'string' && !e.headword.trim()) problems.push(label + ': empty headword');
});
if (problems.length) fail(problems.length + ' problem(s) in the dictionary:\n  ' + problems.slice(0, 30).join('\n  '));

// 2. Put the dictionary into the page design
const template = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const count = template.split(PLACEHOLDER).length - 1;
if (count !== 1) fail('index.html should contain ' + PLACEHOLDER + ' exactly once (found ' + count + ').');
const page = template.replace(PLACEHOLDER, () => serialise(entries));

// 3. Copy the website files into dist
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

console.log('Build complete: ' + entries.length + ' dictionary entries, ' + (copied + 1) + ' files published.');
