import { defineConfig } from '@playwright/test';
import path from 'node:path';

// The npm-packaged Chromium keeps browser tests runnable in the sandbox without
// downloading binaries from an external CDN. Regular Playwright installations
// set PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH; in that case nothing is unpacked and
// @sparticuz/chromium is not even imported, so `--list` and CI stay fast and
// portable across operating systems.
const override = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;

const executablePath =
  override ??
  (await (async () => {
    const { default: chromiumBin, inflate, setupLambdaEnvironment } = await import('@sparticuz/chromium');
    await inflate(path.resolve('node_modules/@sparticuz/chromium/bin/al2023.tar.br'));
    setupLambdaEnvironment('/tmp/al2023/lib');
    chromiumBin.setGraphicsMode = false;
    return chromiumBin.executablePath();
  })());

const args = override
  ? []
  : (await import('@sparticuz/chromium')).default.args.filter((arg) => arg !== '--single-process' && arg !== '--in-process-gpu');

export default defineConfig({
  testDir: './tests',
  // Unit tests live in the same folder but are run by Vitest (see vitest.config.ts).
  testMatch: '**/*.spec.ts',
  timeout: 45_000,
  expect: { timeout: 8_000 },
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:5173',
    viewport: { width: 1440, height: 900 },
    headless: true,
    launchOptions: { executablePath, args },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run dev -- --port 5173',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
    timeout: 30_000,
  },
});
