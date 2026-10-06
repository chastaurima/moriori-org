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

## Dictionary entry format

Editors normally change the dictionary through the admin page at
moriori.org/admin.html. Each entry in dictionary.json looks like this:

    {
     "id": 205,
     "headword": "henu",
     "forms": [2654, 2655],
     "definition": "...",
     "short": "land",
     "cognate": "...",
     "notes": "...",
     "examples": [ ... ],
     "source": "...",
     "see_also": [204, 474],
     "tags": []
    }

- **id** is permanent and unique. Never reuse an id. New entries take the
  next number above the current highest.
- **headword** is one spelling only (no " / ").
- **forms** lists the ids of other spellings of the same word. Each spelling
  is its own entry, and every spelling in a group lists all the others.
  The site shows them under "Other forms of this word", in id order.
- **short** is the brief gloss shown next to the word in other entries'
  See also lists.
- **see_also** lists the ids of related entries.
- **tags** is a list of topic labels (not yet used by the public search).
- forms and see_also links are always two-way: the build adds any missing
  return link automatically, and stops if a link points to an id that
  does not exist.
- Entries appear on the site in alphabetical order, ignoring macrons and
  other marked letters, capitals and a leading hyphen, so the order of
  entries in this file does not matter.
