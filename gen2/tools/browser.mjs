// The browser every check here uses: the one this machine already has, or Playwright's own. Its own words, and how it writes a
// date in a field, are British, as they'd be for the people InFlite is for. It reaches this machine and nothing else: what a
// check doesn't answer itself isn't there. (Playwright's own is the whole of Chromium, not its cut-down shell, which isn't what anyone uses)
import { existsSync } from 'node:fs'; import { chromium } from 'playwright'; import { limited } from './limits.mjs';
const local = process.env.CHROMIUM || '/opt/pw-browsers/chromium';
export const launch = async (o = {}) => limited(await chromium.launch({ env: { ...process.env, LANGUAGE: 'en_GB', LC_ALL: 'en_GB.UTF-8' }, proxy: { server: 'http://127.0.0.1:9', bypass: 'localhost, 127.0.0.1' }, ...(existsSync(local) ? { executablePath: local } : { channel: 'chromium' }), ...o }));
