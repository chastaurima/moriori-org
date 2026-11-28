# moriori.org

The Moriori dictionary website. Netlify publishes it automatically whenever
a file in this repository changes.

## Files

- **index.html** is the dictionary page design. It contains the marker
  `__DICTIONARY_DATA__` where the dictionary is inserted. Do not replace it
  with a full copy of the live page.
- **dictionary.json** holds every dictionary entry. This is the file to change
  when updating the dictionary.
- **build.js** is the tool Netlify runs on every update. It checks the
  dictionary, prepares it for the website, and inserts it into index.html.
  If it finds a problem, it stops and the live site stays unchanged.
- **netlify.toml** tells Netlify to run build.js.
- **.github/workflows/publish.yml** publishes saved dictionary changes once a
  day (14:00 UTC, about 2 to 3am in New Zealand), and only if there are any.
  Saves from the admin page are marked "[skip netlify]" so they don't publish
  one by one, which saves Netlify credits. To publish straight away, open the
  Actions tab on GitHub, choose "Publish dictionary changes" and click
  "Run workflow". It needs the NETLIFY_BUILD_HOOK repository secret.
  Each build writes version.json so the check can tell what is live.
  Files uploaded directly to GitHub still publish immediately unless the
  change description starts with [skip netlify].
- **comments.json** holds editors' private discussion about entries, written
  by the admin page. It is never copied to the public website (build.js only
  publishes web pages and images), and saving a comment does not rebuild the
  site. It appears after the first comment is posted.
- The other HTML pages and images are published exactly as they are.

## Dictionary format

Editors normally change the dictionary through the admin page at
moriori.org/admin.html. dictionary.json has two lists:

**sources** is the master list of references. Each is written out once:

    { "id": "shand-1894", "short": "Shand 1894", "quick": true,
      "citation": "Shand, A. (1894, June). The Moriori People of ..." }

- **short** is shown on the source pills in the editor.
- **quick** gives the source a one-click button in the editor.
- Entries refer to sources by **id**, so correcting a citation here corrects
  it everywhere.

**entries** holds the words. Each word has a list of definitions (senses):

    {
     "id": 1529,
     "headword": "pono",
     "senses": [
      { "id": 1, "type": "noun", "meaning": "a clump, lump, bundle.",
        "short": "clump", "notes": "",
        "examples": [ { "intro": "", "moriori": "...", "english": "...", "maori": "", "raw": "" } ],
        "sources": ["shand-1894"],
        "see_also": ["205:1"] }
     ],
     "cognate": "pokuru",
     "tags": [],
     "unassigned_sources": [],
     "check_sources": false
    }

- **id** is permanent and unique. New entries take the next number above the
  current highest. Each definition also has an id, unique within its entry.
- **headword** is one spelling only. Other spellings are separate entries.
- Definitions are numbered automatically from their order; the data holds no
  numbers.
- **see_also** links one definition to a definition of another word, written
  "entry id:definition id". Links are always two-way: the build adds any
  missing return link, and stops if a link points to something that does not
  exist.
- **unassigned_sources** holds sources not yet placed on a definition (from
  the 2026 conversion of entries with several definitions).
- **check_sources** marks entries whose sources may have been copied from a
  related spelling. Both appear in the admin page's "To check" list.
- Entries appear on the site in alphabetical order, ignoring macrons and
  other marked letters, capitals and a leading hyphen.
