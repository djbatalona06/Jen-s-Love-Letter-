// One-time helper: turns the old advent letters into private/letters-plain.json,
// the file you pick on the admin page when sealing. The output stays on your computer
// (private/ is git-ignored) and must never be committed.
//
//   node tools/export-plain.mjs            reads the old file from git history
//   node tools/export-plain.mjs some.js    reads a letters.js you point at
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import vm from 'node:vm';

const PRE_MERGE_REV = '6138890';              // the last commit before the sites were merged
const arg = process.argv[2];

let source;
if (arg) {
  source = readFileSync(arg, 'utf8');
} else {
  source = execFileSync('git', ['show', PRE_MERGE_REV + ':advent/letters.js'], { encoding: 'utf8' });
}

const sandbox = { window: {} };
vm.runInNewContext(source, sandbox, { timeout: 2000 });
const letters = sandbox.window.LETTERS;
if (!Array.isArray(letters) || letters.length === 0) throw new Error('No LETTERS found in that file.');

mkdirSync('private', { recursive: true });
writeFileSync('private/letters-plain.json', JSON.stringify(letters, null, 2));
console.log('Wrote private/letters-plain.json with ' + letters.length + ' letters. Keep it private.');
