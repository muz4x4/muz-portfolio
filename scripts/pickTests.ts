/** Changes that can't touch saved data, money, backup, syncing, updating or security. Anything not listed gets the full tests. */
const SMALL = [/^src\/(?:features|ui)\//, /^docs\//, /^e2e\//, /^tests\//, /^[^/]+\.md$/, /\.test\.tsx?$/, /^package(?:-lock)?\.json$/];
/** Screens that guard the user's data. */
const NEVER_SMALL = [/^src\/features\/(?:backups|drive|load)\/(?!.*\.test\.)/, /^src\/features\/(?:RecoveryScreen|StartProblem)\.tsx$/];
const VERSION_LINE = /^[+-]\s*"version": "\d+\.\d+\.\d+",?$/;

/** `packageChanges` is the difference in package.json and its lock file. A new version number alone is small. */
export function needsFullTests(files: readonly string[], packageChanges: string): boolean {
  const isMajorFile = (file: string) => NEVER_SMALL.some((pattern) => pattern.test(file)) || !SMALL.some((pattern) => pattern.test(file));
  const changedLines = packageChanges.split('\n').filter((line) => /^[+-](?![+-]{2} )/.test(line));
  // The app's own number is the only version in package.json, and comes twice in the lock file, each time as one line out and one in.
  const isOnlyVersion = changedLines.every((line) => VERSION_LINE.test(line)) && changedLines.length <= 6;
  return files.some(isMajorFile) || !isOnlyVersion;
}
