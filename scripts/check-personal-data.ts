/**
 * Stops personal data reaching this public repo (CLAUDE.md, section 12). Runs before each
 * push and on every pull request. It checks every file, and the commits not yet on `main`.
 *
 * The private words come from `.personal-words` (ignored by Git) or PERSONAL_WORDS,
 * one a line. PERSONAL_WORDS_LINE adds to them, with `|` between its items, for settings that hold only one line.
 * Output gives places only, never what was found, because build logs are public.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { findPersonalData, isPrivateAddress, parseWordLine, parseWordList } from './personalData.ts';

const WORD_FILE = '.personal-words';
/** Written by npm, and full of checksums and other people's addresses, so only private words are looked for. */
const LOCK_FILE = 'package-lock.json';
const NOT_TEXT = /\.(?:png|webp|ico|woff2?)$/;

const { PERSONAL_WORDS = '', PERSONAL_WORDS_LINE = '', IS_OUTSIDE_COPY, PULL_REQUEST_TEXT = '', BRANCH_NAME, COMMITS = 'origin/main..HEAD' } = process.env;

const words = [...parseWordList(existsSync(WORD_FILE) ? readFileSync(WORD_FILE, 'utf8') : PERSONAL_WORDS), ...parseWordLine(PERSONAL_WORDS_LINE)];
if (words.length === 0) {
  if (IS_OUTSIDE_COPY !== 'true') {
    console.error(`The private word list is missing. Put one word a line in ${WORD_FILE}, in the PERSONAL_WORDS secret on GitHub, or on one line in PERSONAL_WORDS_LINE with | between them.`);
    process.exit(1);
  }
  console.log('This comes from an outside copy, which gets no secrets. Only patterns were checked, so a person must read it.');
}

const problems: string[] = [];

function check(place: string, text: string): void {
  for (const { line, kind } of findPersonalData(text, words)) {
    if (place === LOCK_FILE && kind !== 'private word') continue;
    problems.push(`${place}:${line} ${kind}`);
  }
}

const git = (...parameters: string[]) => execFileSync('git', parameters, { encoding: 'utf8', maxBuffer: 1e8 });

const files = git('ls-files', '--cached', '--others', '--exclude-standard', '-z').split('\0').filter((file) => file && existsSync(file));
files.forEach((file, index) => {
  // The name itself may be the problem, so it is given by number.
  check(`name of file ${index + 1}`, file);
  if (!NOT_TEXT.test(file)) check(file, readFileSync(file, 'utf8'));
});

for (const commit of git('log', '--format=%H', COMMITS).split('\n').filter(Boolean)) {
  const [author = '', committer = '', ...message] = git('show', '--no-patch', '--format=%ae%n%ce%n%B', commit).split('\n');
  const place = `commit ${commit.slice(0, 7)}`;
  if (isPrivateAddress(author) || isPrivateAddress(committer)) problems.push(`${place} email address of its author`);
  check(`${place} message`, message.join('\n'));
  // Something added and later removed is still in the history.
  check(`${place} changes`, git('show', '--format=', '--unified=0', commit, '--', '.', `:!${LOCK_FILE}`).split('\n').filter((line) => line.startsWith('+')).join('\n'));
}
check('branch name', BRANCH_NAME ?? git('branch', '--show-current'));
check('pull request text', PULL_REQUEST_TEXT);

if (problems.length > 0) {
  console.error(`Possible personal data:\n${problems.join('\n')}`);
  process.exit(1);
}
console.log(`No personal data found in ${files.length} files.`);
