/** What a company is registered as, or how its shares are sold, and not its name. */
export const COMPANY_ENDINGS = 'inc|incorporated|corp|corporation|co|company|ltd|limited|plc|sa|nv|ag|se|adr|ads';
const ENDING = new RegExp(`[\\s,.-]+(?:${COMPANY_ENDINGS})\\.?$`, 'i');
const SHARE_CLASS = /[\s-]+(?:cl(?:ass)?[\s-]+)?[A-C]$/i;

/** The company's name and nothing else, such as Demo from `Demo Inc - A`. */
export function companyName(name: string): string {
  const plain = name.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  let short = plain.replace(SHARE_CLASS, '');
  while (ENDING.test(short)) short = short.replace(ENDING, '');
  return short || plain;
}
