// Converts the Courses and Offerings filter bars to the shared filter-bar and strips their old CSS.
import fs from 'fs';
import path from 'path';

const SRC = 'C:/Users/rodai/Projects/Uni/DMET 706/Git-Outta-Here/university-advising-system/client/src';
const CR = String.fromCharCode(13);
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');
const write = (rel, t) => fs.writeFileSync(path.join(SRC, rel), t);

function replaceBlock(rel, startMarker, endMarker, replacement) {
  let t = read(rel);
  const eol = t.includes('\r\n') ? '\r\n' : '\n';
  t = t.split('\r\n').join('\n');
  const a = t.indexOf(startMarker);
  const b = t.indexOf(endMarker, a);
  if (a < 0 || b < 0) throw new Error(`markers not found in ${rel}`);
  t = t.slice(0, a) + replacement + t.slice(b + endMarker.length);
  write(rel, eol === '\r\n' ? t.split('\n').join('\r\n') : t);
}

// ── Courses ───────────────────────────────────────────────────────────────────
replaceBlock('pages/administrator/CoursesPage.jsx',
  '      <section className="admin-courses__filters" aria-label="Course filters">',
  '          Clear Filters\n        </button>\n      </section>',
`      <section className="filter-bar" aria-label="Course filters">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="course-search">Search Courses</label>
          <input
            id="course-search"
            type="search"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Search course code or name"
          />
        </div>
        <div className="filter-bar__field filter-bar__field--wide">
          <label htmlFor="course-type-filter">Course Type:</label>
          <select id="course-type-filter" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
            <option value="all">All Types</option>
            <option value="core">Core</option>
            <option value="elective">Elective</option>
            <option value="huma">Humanities</option>
          </select>
        </div>
        <div className="filter-bar__actions">
          <button
            type="button"
            className="btn btn--secondary admin-courses__clear"
            onClick={() => {
              setSearchTerm('');
              setTypeFilter('all');
            }}
          >
            Clear Filters
          </button>
        </div>
      </section>`);

// ── Offerings ─────────────────────────────────────────────────────────────────
replaceBlock('pages/administrator/OfferingsPage.jsx',
  '        <section className="admin-offerings__filters" aria-label="Course offering filters">',
  '            Clear Filters\n          </button>\n        </section>',
`        <section className="filter-bar" aria-label="Course offering filters">
          <div className="filter-bar__field filter-bar__field--grow">
            <label htmlFor="offering-search">Search Offerings</label>
            <SearchBar
              id="offering-search"
              value={searchTerm}
              onChange={setSearchTerm}
              placeholder="Search by course code, name, or instructor"
            />
          </div>

          <div className="filter-bar__field filter-bar__field--wide">
            <label htmlFor="offering-term-select">Academic Term</label>
            <select
              id="offering-term-select"
              value={currentTerm?._id || ''}
              onChange={(e) => handleTermChange(e.target.value)}
            >
              {terms.map((t) => (
                <option key={t._id} value={t._id}>
                  {t.name} {t.status === 'ACTIVE' ? '(Active)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-bar__field filter-bar__field--wide">
            <span>Publication Status:</span>
            <div className="admin-offerings__status-btn-group" role="group" aria-label="Filter by publication status">
              {[['all', 'All'], ['published', 'Published'], ['draft', 'Draft']].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={\`admin-offerings__status-btn \${publicationFilter === value ? 'is-active' : ''}\`}
                  aria-pressed={publicationFilter === value}
                  onClick={() => setPublicationFilter(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="filter-bar__actions">
            <button type="button" className="btn btn--secondary admin-offerings__clear" onClick={clearFilters}>
              Clear Filters
            </button>
          </div>
        </section>`);

// ── CSS: remove entries that belonged to the old bars ──────────────────────────
const REMOVE = {
  'pages/administrator/adminCourses.css': [
    /^\.admin-courses__filters$/,
    /^\.admin-courses__clear(:hover|:focus-visible)?$/,
    /^\.admin-courses__filter-field( input| select| input::placeholder| input:focus| select:focus)?$/,
  ],
  'pages/administrator/adminOfferings.css': [
    /^\.admin-offerings__filters$/,
    /^\.admin-offerings__search( > label| > div| input| input:focus)?$/,
    /^\.admin-offerings__filter-field--term$/,
    /^\.admin-offerings__clear(:hover|:focus-visible)?$/,
  ],
};
function topLevel(text) {
  const out = [];
  let i = 0;
  while (i < text.length) {
    const rest = text.slice(i);
    const ws = rest.match(/^\s+/);
    if (ws) { out.push({ kind: 'raw', text: ws[0] }); i += ws[0].length; continue; }
    if (rest.startsWith('/*')) { const e = text.indexOf('*/', i) + 2; out.push({ kind: 'raw', text: text.slice(i, e) }); i = e; continue; }
    const open = text.indexOf('{', i);
    let depth = 0; let j = open;
    for (; j < text.length; j++) { if (text[j] === '{') depth++; else if (text[j] === '}') { depth--; if (depth === 0) break; } }
    out.push({ kind: 'rule', head: text.slice(i, open).trim(), body: text.slice(open + 1, j) });
    i = j + 1;
  }
  return out;
}
for (const [rel, pats] of Object.entries(REMOVE)) {
  const isGone = (s) => pats.some((p) => p.test(s));
  const t = read(rel).split(CR).join('');
  let removed = 0;
  const walk = (rules) => {
    const out = [];
    for (const r of rules) {
      if (r.kind !== 'rule') { out.push(r.text); continue; }
      if (r.head.startsWith('@media')) {
        const inner = walk(topLevel(r.body)).join('').trim();
        if (inner) out.push(`${r.head} {\n${inner.split('\n').map((l) => '  ' + l).join('\n')}\n}\n\n`);
        continue;
      }
      const sels = r.head.split(',').map((s) => s.trim());
      const keep = sels.filter((s) => !isGone(s));
      if (keep.length === sels.length) { out.push(`${r.head} {${r.body}}\n\n`); continue; }
      removed++;
      if (keep.length) out.push(`${keep.join(',\n')} {${r.body}}\n\n`);
    }
    return out;
  };
  const result = walk(topLevel(t)).join('').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '') + '\n';
  write(rel, result);
  console.log(rel, 'rules removed/trimmed:', removed);
}
