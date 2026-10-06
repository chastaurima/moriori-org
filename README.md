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
- The other HTML pages and images are published exactly as they are.

## Dictionary entry format

Each entry in dictionary.json looks like this:

    {
     "id": 205,
     "headword": "henu / whenu / whenū",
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
- **headword** lists variant spellings separated by " / ". Each variant
  becomes its own searchable form; the first is the main form.
- **short** is the brief gloss shown next to the word in other entries'
  See also lists.
- **see_also** lists the ids of related entries. Links are always two-way:
  the build adds any missing return link automatically.
- **tags** is a list of topic labels (not yet shown on the site).
- Entries appear on the site in alphabetical order, ignoring macrons and
  other marked letters, capitals and a leading hyphen, so the order of
  entries in this file does not matter.
