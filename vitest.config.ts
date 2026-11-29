import { defineConfig } from 'vitest/config';

// Unit tests cover the pure rules (campaign economy, unlocks, storage fallbacks)
// with a DOM in place so localStorage behaves like the browser's. The browser
// suite in tests/*.spec.ts stays on Playwright.
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'happy-dom',
    restoreMocks: true,
  },
});
