// Lets a test run the real client code. The client is ES modules and JSX, which Jest does not load here,
// so a test cuts the plain JavaScript it needs out of the source file and evaluates it.
const fs = require('fs');
const path = require('path');

const CLIENT_SRC = path.resolve(__dirname, '..', '..', 'client', 'src');

const readClient = (rel) => fs.readFileSync(path.join(CLIENT_SRC, rel), 'utf8').replace(/\r\n/g, '\n');

// Returns the source of one top-level declaration: `function x`, `async function x` or `const x = ...;`.
function declaration(source, name) {
  const fn = source.match(new RegExp(`^(?:async )?function ${name}\\(.*?^\\}`, 'ms'));
  if (fn) return fn[0];
  const constant = source.match(new RegExp(`^const ${name} = .*?;(?:[ \\t]*//[^\\n]*)?$`, 'ms'));
  if (constant) return constant[0];
  throw new Error(`No top-level declaration "${name}" in the client source`);
}

// Evaluates the named top-level declarations of a client file and returns them as an object.
function clientDeclarations(rel, names) {
  const source = readClient(rel);
  const body = names.map((name) => declaration(source, name)).join('\n');
  return new Function(`${body}\nreturn { ${names.join(', ')} };`)();
}

// Evaluates a client service file (`export const <name> = {...}`) with the given stand-in for `api`.
function clientService(rel, name, api) {
  const body = readClient(rel)
    .replace(/^import .*$/gm, '')
    .replace(/^export default .*$/gm, '')
    .replace(/^export /gm, '');
  return new Function('api', `${body}\nreturn ${name};`)(api);
}

module.exports = { readClient, clientDeclarations, clientService };
