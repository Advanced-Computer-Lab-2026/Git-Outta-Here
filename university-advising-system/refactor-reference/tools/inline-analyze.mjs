import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const require = createRequire('C:/Users/rodai/Projects/Uni/DMET 706/Git-Outta-Here/university-advising-system/node_modules/');
const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;

const SRC = 'C:/Users/rodai/Projects/Uni/DMET 706/Git-Outta-Here/university-advising-system/client/src';
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p, out); } else if (p.endsWith('.jsx')) out.push(p);
  }
  return out;
}
const isStaticValue = (n) =>
  n.type === 'StringLiteral' || n.type === 'NumericLiteral' ||
  (n.type === 'TemplateLiteral' && n.expressions.length === 0) ||
  (n.type === 'UnaryExpression' && n.operator === '-' && n.argument.type === 'NumericLiteral');

const stats = { staticObj: 0, mixedObj: 0, other: 0, total: 0 };
const perFile = {};
const otherKinds = {};
const dynProps = {};
for (const f of walk(SRC)) {
  const code = fs.readFileSync(f, 'utf8');
  const ast = parser.parse(code, { sourceType: 'module', plugins: ['jsx'] });
  traverse(ast, {
    JSXAttribute(p) {
      if (p.node.name.name !== 'style' || p.node.value?.type !== 'JSXExpressionContainer') return;
      const e = p.node.value.expression;
      stats.total++;
      const rel = path.relative(SRC, f);
      perFile[rel] ??= { staticObj: 0, mixedObj: 0, other: 0 };
      if (e.type === 'ObjectExpression') {
        const props = e.properties;
        const allSimple = props.every((q) => q.type === 'ObjectProperty' && !q.computed);
        const allStatic = allSimple && props.every((q) => isStaticValue(q.value));
        if (allStatic) { stats.staticObj++; perFile[rel].staticObj++; }
        else {
          stats.mixedObj++; perFile[rel].mixedObj++;
          for (const q of props) if (q.type === 'ObjectProperty' && !isStaticValue(q.value)) { const k = q.key.name || q.key.value; dynProps[k] = (dynProps[k] || 0) + 1; }
        }
      } else {
        stats.other++; perFile[rel].other++;
        otherKinds[e.type] = (otherKinds[e.type] || 0) + 1;
      }
    },
  });
}
console.log(stats);
console.log('other kinds:', otherKinds);
console.log('dynamic props:', Object.entries(dynProps).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => `${k}:${v}`).join(' '));
const rows = Object.entries(perFile).sort((a, b) => (b[1].staticObj + b[1].mixedObj + b[1].other) - (a[1].staticObj + a[1].mixedObj + a[1].other));
console.log('\nTop files (static/mixed/other):');
rows.slice(0, 25).forEach(([f, v]) => console.log(String(v.staticObj + v.mixedObj + v.other).padStart(4), `${v.staticObj}/${v.mixedObj}/${v.other}`.padEnd(10), f));
