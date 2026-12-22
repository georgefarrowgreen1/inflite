// The browser every check here uses: the one this machine already has, or Playwright's own. Its own words, and how it writes a
// date in a field, are British, as they'd be for the people InFlite is for.
import { existsSync } from 'node:fs'; import { chromium } from 'playwright';
const local = process.env.CHROMIUM || '/opt/pw-browsers/chromium';
export const launch = (o = {}) => chromium.launch({ env: { ...process.env, LANGUAGE: 'en_GB', LC_ALL: 'en_GB.UTF-8' }, ...(existsSync(local) ? { executablePath: local } : {}), ...o });
