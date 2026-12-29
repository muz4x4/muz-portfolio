/**
 * Says whether a change needs the full browser tests: prints `full` or `fast` (CLAUDE.md, section 8).
 * Usage: node scripts/pick-tests.ts <commit before> <commit after>
 */
import { execFileSync } from 'node:child_process';
import { needsFullTests } from './pickTests.ts';

const [before = 'origin/main', after = 'HEAD'] = process.argv.slice(2);
const git = (...parameters: string[]) => execFileSync('git', parameters, { encoding: 'utf8', maxBuffer: 1e8 });

const files = git('diff', '--name-only', `${before}...${after}`).split('\n').filter(Boolean);
const packageChanges = git('diff', '--unified=0', `${before}...${after}`, '--', 'package.json', 'package-lock.json');
console.log(needsFullTests(files, packageChanges) ? 'full' : 'fast');
