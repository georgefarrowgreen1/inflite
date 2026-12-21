// The browser every check here uses: the one this machine already has, or Playwright's own.
import { existsSync } from 'node:fs'; import { chromium } from 'playwright';
const local = process.env.CHROMIUM || '/opt/pw-browsers/chromium';
export const launch = (o = {}) => chromium.launch({ ...(existsSync(local) ? { executablePath: local } : {}), ...o });
