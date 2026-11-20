import fs from 'fs';

const SRC = 'C:/Users/rodai/Projects/Uni/DMET 706/Git-Outta-Here/university-advising-system/client/src/';
const readLF = (rel) => fs.readFileSync(SRC + rel, 'utf8');
const eolOf = (t) => (t.includes('\r\n') ? '\r\n' : '\n');
function edit(rel, fn) {
  const raw = readLF(rel);
  const eol = eolOf(raw);
  const out = fn(raw.split('\r\n').join('\n'));
  fs.writeFileSync(SRC + rel, eol === '\r\n' ? out.split('\n').join('\r\n') : out);
}

// ── StudentManagement: actionStyle(bg, fg) -> modifier classes ──────────────────
const VARIANTS = {
  "'#000000', '#FFFFFF'": 'details',
  "'#D9534F', '#FFFFFF'": 'history',
  "'#FFCB05', '#FFFFFF'": 'transcript',
  "'#FFFFFF', '#000000'": 'advisor',
  "'#10B981', '#FFFFFF'": 'preferences',
  "'#6366F1', '#FFFFFF'": 'mandatory',
};
edit('components/common/StudentManagement/StudentManagement.jsx', (t) => {
  // drop the helper
  const a = t.indexOf('        const actionStyle = (background, color) => ({');
  if (a < 0) throw new Error('actionStyle helper not found');
  const endMarker = '        });\n';
  const b = t.indexOf(endMarker, a) + endMarker.length;
  t = t.slice(0, a) + t.slice(b).replace(/^\n/, '');
  const lines = t.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^\s*style=\{actionStyle\((.+)\)\}\s*$/);
    if (!m) continue;
    const variant = VARIANTS[m[1]];
    if (!variant) throw new Error('unknown variant ' + m[1]);
    let j = i - 1;
    while (j >= 0 && !lines[j].includes('className="student-management-action-button"')) j--;
    if (j < 0) throw new Error('className line not found for ' + variant);
    lines[j] = lines[j].replace('className="student-management-action-button"', `className="student-management-action-button student-management-action-button--${variant}"`);
    lines.splice(i, 1);
    i--;
  }
  return lines.join('\n');
});
let css = fs.readFileSync(SRC + 'components/common/StudentManagement/StudentManagement.css', 'utf8').split('\r').join('');
css = css.replace('.student-management-action-button {\n  box-shadow', `.student-management-action-button {
  min-width: 76px;
  height: 34px;
  padding: 0 12px;
  box-sizing: border-box;
  border: none;
  border-radius: 50px;
  font-size: 0.8rem;
  font-weight: 700;
  line-height: 1;
  white-space: nowrap;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow`);
css = css.trimEnd() + `

/* Colour variants of the row action buttons. */
.student-management-action-button--details { background: #000000; color: #FFFFFF; }
.student-management-action-button--history { background: #D9534F; color: #FFFFFF; }
.student-management-action-button--transcript { background: #FFCB05; color: #FFFFFF; }
.student-management-action-button--advisor { border: 1px solid #000000; background: #FFFFFF; color: #000000; }
.student-management-action-button--preferences { background: #10B981; color: #FFFFFF; }
.student-management-action-button--mandatory { background: #6366F1; color: #FFFFFF; }
`;
fs.writeFileSync(SRC + 'components/common/StudentManagement/StudentManagement.css', css);
console.log('StudentManagement done');
