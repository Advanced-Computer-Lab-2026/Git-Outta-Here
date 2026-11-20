// Second pass: style constants, spreads, conditionals and Link/NavLink.
// usage: node inline-to-css2.mjs [--write] [--file <substring>] [--skips]
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const require = createRequire('C:/Users/rodai/Projects/Uni/DMET 706/Git-Outta-Here/university-advising-system/node_modules/');
const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;

const SRC = 'C:/Users/rodai/Projects/Uni/DMET 706/Git-Outta-Here/university-advising-system/client/src';
const WRITE = process.argv.includes('--write');
const FILTER = process.argv.includes('--file') ? process.argv[process.argv.indexOf('--file') + 1] : null;
const UNITLESS = new Set(['opacity', 'zIndex', 'fontWeight', 'lineHeight', 'flex', 'flexGrow', 'flexShrink', 'order', 'WebkitLineClamp', 'gridColumn', 'gridRow', 'zoom', 'columns', 'tabSize', 'aspectRatio', 'scale']);
const DYNAMIC_OK = new Set(['color', 'background', 'backgroundColor', 'border', 'borderColor', 'borderLeft', 'cursor', 'opacity', 'fontFamily', 'fontStyle', 'fontWeight', 'boxShadow', 'gridColumn', 'overflowY', 'textDecoration', 'transform', 'display']);
const kebab = (s) => s.replace(/^Webkit/, '-webkit-').replace(/^Moz/, '-moz-').replace(/^ms([A-Z])/, '-ms-$1').replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
const kebabName = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/[_\s]+/g, '-').toLowerCase();

function walkFiles(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules') walkFiles(p, out); } else if (p.endsWith('.jsx')) out.push(p);
  }
  return out;
}
const keyOf = (p) => (p.key.type === 'Identifier' ? p.key.name : p.key.value);
// ── tiny static evaluator: literals, template literals, UI.ink-style member access, const aliases ──
let CONSTS = new Map();
function evalNode(n, seen = new Set()) {
  switch (n.type) {
    case 'StringLiteral': return n.value;
    case 'NumericLiteral': return n.value;
    case 'UnaryExpression': { if (n.operator !== '-') return undefined; const v = evalNode(n.argument, seen); return typeof v === 'number' ? -v : undefined; }
    case 'TemplateLiteral': {
      let s = '';
      for (let i = 0; i < n.quasis.length; i++) {
        s += n.quasis[i].value.cooked;
        if (i < n.expressions.length) { const v = evalNode(n.expressions[i], seen); if (v === undefined) return undefined; s += String(v); }
      }
      return s;
    }
    case 'Identifier': {
      if (seen.has(n.name)) return undefined;
      const init = CONSTS.get(n.name);
      if (!init) return undefined;
      seen.add(n.name);
      const v = evalNode(init, seen);
      seen.delete(n.name);
      return v;
    }
    case 'MemberExpression': {
      if (n.computed || n.property.type !== 'Identifier' || n.object.type !== 'Identifier') return undefined;
      const init = CONSTS.get(n.object.name);
      if (!init || init.type !== 'ObjectExpression') return undefined;
      const prop = init.properties.find((q) => q.type === 'ObjectProperty' && !q.computed && keyOf(q) === n.property.name);
      return prop ? evalNode(prop.value, seen) : undefined;
    }
    default: return undefined;
  }
}
function valueText(key, v) {
  if (typeof v === 'string') return v;
  return v === 0 || UNITLESS.has(key) ? String(v) : `${v}px`;
}

const all = walkFiles(SRC);
const baseCount = {};
all.forEach((f) => { const b = path.basename(f, '.jsx'); baseCount[b] = (baseCount[b] || 0) + 1; });
const blockFor = (f) => {
  const b = path.basename(f, '.jsx');
  const parent = kebabName(path.basename(path.dirname(f)));
  if (baseCount[b] > 1 && parent !== kebabName(b)) return `${parent}-${kebabName(b)}`;
  return kebabName(b);
};
const importers = new Map();
for (const f of all) {
  for (const mm of fs.readFileSync(f, 'utf8').matchAll(/^import\s+['"](\.[^'"]+\.css)['"];?\s*$/gm)) { const p = path.resolve(path.dirname(f), mm[1]); importers.set(p, (importers.get(p) || 0) + 1); }
}

const report = { converted: 0, skipped: [], files: 0 };
for (const file of all.filter((f) => !FILTER || f.includes(FILTER))) {
  const code = fs.readFileSync(file, 'utf8');
  if (!/style=\{/.test(code)) continue;
  const ast = parser.parse(code, { sourceType: 'module', plugins: ['jsx'] });
  const rel = path.relative(SRC, file);
  const block = blockFor(file);

  // ── resolve const objects (any scope), with spreads of other resolved consts ──
  const decls = new Map(); // name -> {path, node}
  CONSTS = new Map();
  const ambiguous = new Set();
  traverse(ast, {
    VariableDeclarator(p) {
      if (p.node.id.type !== 'Identifier' || !p.node.init || p.parent.kind !== 'const') return;
      const name = p.node.id.name;
      if (CONSTS.has(name) || ambiguous.has(name)) { CONSTS.delete(name); decls.delete(name); ambiguous.add(name); return; }
      CONSTS.set(name, p.node.init);
      if (p.node.init.type === 'ObjectExpression') decls.set(name, { path: p, node: p.node.init });
    },
  });
  const resolved = new Map(); // name -> entries[] ({key, value}) all static
  let progress = true;
  const entriesOf = (obj, allowDynamic) => {
    const out = [];
    for (const q of obj.properties) {
      if (q.type === 'SpreadElement') {
        if (q.argument.type === 'Identifier' && resolved.has(q.argument.name)) out.push(...resolved.get(q.argument.name).map((x) => ({ ...x, spreadOf: q.argument.name })));
        else return null;
      } else if (q.type === 'ObjectProperty' && !q.computed) {
        const k = keyOf(q);
        const ev = evalNode(q.value);
        if (ev !== undefined) out.push({ key: k, val: ev, static: true });
        else if (allowDynamic && DYNAMIC_OK.has(k)) out.push({ key: k, value: q.value, static: false });
        else return null;
      } else return null;
    }
    return out;
  };
  while (progress) {
    progress = false;
    for (const [name, d] of decls) {
      if (resolved.has(name)) continue;
      const e = entriesOf(d.node, false);
      if (e) { resolved.set(name, e); progress = true; }
    }
  }

  const edits = [];
  const rules = new Map();
  const counters = {};
  const converted = new Map(); // const name -> converted reference count
  let count = 0;
  // never reuse a class name that already exists in this component or its stylesheets
  const existing = new Set();
  {
    const tokenRe = new RegExp(`${block}__[a-z0-9-]+`, 'g');
    for (const m of code.matchAll(tokenRe)) existing.add(m[0]);
    for (const mm of code.matchAll(/^import\s+['"](\.[^'"]+\.css)['"];?\s*$/gm)) {
      const abs = path.resolve(path.dirname(file), mm[1]);
      if (fs.existsSync(abs)) for (const m of fs.readFileSync(abs, 'utf8').matchAll(tokenRe)) existing.add(m[0]);
    }
  }
  const nameFor = (sig, hint, tag) => {
    if (rules.has(sig)) return rules.get(sig).name;
    let name;
    if (hint) { name = `${block}__${hint}`; let k = 2; while (existing.has(name)) name = `${block}__${hint}-${k++}`; }
    else { do { counters[tag] = (counters[tag] || 0) + 1; name = `${block}__${tag}-${counters[tag]}`; } while (existing.has(name)); }
    existing.add(name);
    return name;
  };
  const toDecls = (entries) => {
    const lines = []; const dyn = [];
    for (const en of entries) {
      if (en.static) lines.push(`${kebab(en.key)}: ${valueText(en.key, en.val)};`);
      else { const v = `--${kebab(en.key).replace(/^-+/, '')}`; lines.push(`${kebab(en.key)}: var(${v});`); dyn.push({ varName: v, src: code.slice(en.value.start, en.value.end) }); }
    }
    return { lines, dyn };
  };
  const register = (entries, hint, tag) => {
    const { lines, dyn } = toDecls(entries);
    const sig = lines.join('\n');
    const name = nameFor(sig, hint, tag);
    if (!rules.has(sig)) rules.set(sig, { name, lines });
    return { name, dyn };
  };

  // style expression -> { classExpr (JS expression text or null), literal class (string or null), dyn[] } or null
  const handle = (e, tag, loc) => {
    if (e.type === 'ObjectExpression') {
      const entries = entriesOf(e, true);
      if (!entries) { report.skipped.push(`${loc} spread/complex object`); return null; }
      if (e.properties.some((q) => q.type === 'SpreadElement')) e.properties.filter((q) => q.type === 'SpreadElement').forEach((q) => converted.set(q.argument.name, (converted.get(q.argument.name) || 0) + 1));
      if (entries.length === 0) return null;
      const r = register(entries, null, tag);
      return { cls: r.name, dyn: r.dyn };
    }
    if (e.type === 'Identifier' && resolved.has(e.name)) {
      const r = register(resolved.get(e.name).map((x) => ({ ...x })), kebabName(e.name.replace(/Style$/, '')) || kebabName(e.name), tag);
      converted.set(e.name, (converted.get(e.name) || 0) + 1);
      return { cls: r.name, dyn: [] };
    }
    if (e.type === 'ConditionalExpression') {
      const branch = (n) => {
        if (n.type === 'NullLiteral' || (n.type === 'Identifier' && n.name === 'undefined') || (n.type === 'BooleanLiteral' && n.value === false)) return { cls: '' };
        const h = handle(n, tag, loc);
        return h && h.dyn.length === 0 ? h : null;
      };
      const a = branch(e.consequent); const b = branch(e.alternate);
      if (!a || !b) { report.skipped.push(`${loc} conditional with dynamic branch`); return null; }
      const test = code.slice(e.test.start, e.test.end);
      return { expr: `${test} ? '${a.cls}' : '${b.cls}'`, dyn: [] };
    }
    report.skipped.push(`${loc} ${e.type}`);
    return null;
  };

  traverse(ast, {
    JSXAttribute(p) {
      if (p.node.name.name !== 'style' || p.node.value?.type !== 'JSXExpressionContainer') return;
      const opening = p.parent;
      const tagNode = opening.name;
      const loc = `${rel}:${p.node.loc.start.line}`;
      const tag = tagNode.type === 'JSXIdentifier' ? tagNode.name : '';
      if (!(tag && (/^[a-z]/.test(tag) || tag === 'Link' || tag === 'NavLink'))) { report.skipped.push(`${loc} component <${tag || '?'}> receives style`); return; }
      const ex = p.node.value.expression;
      // already the data-driven form: only CSS custom properties
      if (ex.type === 'ObjectExpression' && ex.properties.length && ex.properties.every((q) => q.type === 'ObjectProperty' && !q.computed && String(keyOf(q)).startsWith('--'))) return;
      if (ex.type === 'Identifier' && (ex.name === 'tableStyle')) return;
      if (ex.type === 'ConditionalExpression' && JSON.stringify(code.slice(ex.start, ex.end)).includes("'--")) return;
      const h = handle(ex, tag.toLowerCase(), loc);
      if (!h) return;
      const styleText = h.dyn.length ? `style={{ ${h.dyn.map((d) => `'${d.varName}': ${d.src}`).join(', ')} }}` : '';
      const classAttr = opening.attributes.find((a) => a.type === 'JSXAttribute' && a.name.name === 'className');
      const addLiteral = h.cls; const addExpr = h.expr;
      if (classAttr) {
        const v = classAttr.value;
        if (v?.type === 'StringLiteral') {
          if (addExpr) edits.push({ start: v.start, end: v.end, text: `{\`${v.value} \${${addExpr}}\`}` });
          else edits.push({ start: v.end - 1, end: v.end - 1, text: ` ${addLiteral}` });
        } else if (v?.type === 'JSXExpressionContainer' && v.expression.type === 'TemplateLiteral') {
          edits.push({ start: v.expression.end - 1, end: v.expression.end - 1, text: addExpr ? ` \${${addExpr}}` : ` ${addLiteral}` });
        } else if (v?.type === 'JSXExpressionContainer') {
          const src = code.slice(v.expression.start, v.expression.end);
          edits.push({ start: v.start, end: v.end, text: `{[${src}, ${addExpr ? `(${addExpr})` : `'${addLiteral}'`}].filter(Boolean).join(' ')}` });
        } else { report.skipped.push(`${loc} odd className`); return; }
        edits.push({ start: p.node.start, end: p.node.end, text: styleText });
      } else {
        const cn = addExpr ? `className={${addExpr}}` : `className="${addLiteral}"`;
        edits.push({ start: p.node.start, end: p.node.end, text: `${cn}${styleText ? ' ' + styleText : ''}` });
      }
      count++;
    },
  });
  if (count === 0) continue;

  // ── remove const declarations that are no longer referenced ──
  const removed = new Set();
  const refInside = (refPath, set) => { let q = refPath; while (q) { if (q.isVariableDeclarator() && q.node.id.type === 'Identifier' && set.has(q.node.id.name)) return true; q = q.parentPath; } return false; };
  let changed = true;
  while (changed) {
    changed = false;
    for (const [name, d] of decls) {
      if (removed.has(name) || !resolved.has(name)) continue;
      const binding = d.path.scope.getBinding(name);
      if (!binding) continue;
      const conv = converted.get(name) || 0;
      const insideRemoved = binding.referencePaths.filter((rp) => refInside(rp, removed)).length;
      if (binding.references - insideRemoved <= conv && d.path.parentPath.node.declarations.length === 1) { removed.add(name); changed = true; }
    }
  }
  for (const name of removed) {
    const stmt = decls.get(name).path.parentPath;
    let end = stmt.node.end;
    if (code[end] === '\r') end++;
    if (code[end] === '\n') end++;
    edits.push({ start: stmt.node.start, end, text: '' });
  }

  let out = code;
  edits.sort((a, b) => b.start - a.start || b.end - a.end);
  for (const ed of edits) out = out.slice(0, ed.start) + ed.text + out.slice(ed.end);
  out = out.replace(/(<[A-Za-z][\w.]*)((?:\s+[\w-]+=(?:"[^"]*"|\{[^}]*\}))*)[ \t]+(\/?>)/g, '$1$2$3');

  // ── CSS target ──
  const base = path.basename(file, '.jsx');
  let target = null;
  for (const mm of code.matchAll(/^import\s+['"](\.[^'"]+\.css)['"];?\s*$/gm)) {
    if (mm[1].includes('.module.')) continue;
    const abs = path.resolve(path.dirname(file), mm[1]);
    if (path.dirname(abs) === path.dirname(file) && importers.get(abs) === 1) { target = abs; break; }
  }
  let addImport = false;
  if (!target || !fs.existsSync(target)) { target = path.join(path.dirname(file), `${base}.css`); addImport = true; }
  if (addImport) {
    const last = [...out.matchAll(/^import[^\n]*;\s*$/gm)].pop();
    const at = last.index + last[0].length;
    out = out.slice(0, at) + `\nimport './${base}.css';` + out.slice(at);
  }
  const cssBody = [...rules.values()].map((r) => `.${r.name} {\n${r.lines.map((d) => `  ${d}`).join('\n')}\n}`).join('\n\n');
  report.files++; report.converted += count;
  if (WRITE) {
    fs.writeFileSync(file, out);
    const existing = fs.existsSync(target) ? fs.readFileSync(target, 'utf8').split(String.fromCharCode(13)).join('') : '';
    const sep = existing && !existing.endsWith('\n') ? '\n' : '';
    fs.writeFileSync(target, existing + sep + `${existing ? '\n' : ''}/* ── ${base}: more styles moved out of inline style props ── */\n\n` + cssBody + '\n');
  }
}
console.log(`files: ${report.files}, converted: ${report.converted}, skipped: ${report.skipped.length}`);
if (process.argv.includes('--skips')) report.skipped.forEach((s) => console.log('  skip', s));
