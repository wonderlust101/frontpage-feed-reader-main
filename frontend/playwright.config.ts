// Tests in real browsers, for what bun test can't see: layout, focus and scrolling. They run the production build.

import { defineConfig, devices } from '@playwright/test';

// A port of its own: a run reuses whatever answers here, so nothing else may.
const SITE = 'http://localhost:3219';
// Stands in for the API, for the tests of a signed-in page.
const API = 'http://localhost:3220';
// The real one, behind it: for the test of a whole journey.
const REAL_API = 'http://127.0.0.1:3221';

const isCi = Boolean(process.env.CI);

export default defineConfig({
    testDir: 'e2e',
    // Not *.test.ts or *.spec.ts, which bun test would pick up.
    testMatch: '**/*.e2e.ts',
    fullyParallel: true,
    forbidOnly: isCi,
    reporter: 'list',
    use: { baseURL: SITE },
    projects: [
        { name: 'chromium', use: devices['Desktop Chrome'] },
        // Only the tests tagged for them (e2e/landing.ts): most would say the same three times.
        { name: 'firefox', use: devices['Desktop Firefox'], grep: /@every-browser/ },
        { name: 'webkit', use: devices['Desktop Safari'], grep: /@every-browser/ },
    ],
    webServer: [
        { command: 'bun e2e/reader-api.ts', url: `${API}/api/auth/get-session`, env: { REAL_API }, reuseExistingServer: !isCi },
        {
            command: 'bun --no-env-file ../backend/test/helpers/serve-app.ts',
            url: `${REAL_API}/api/health`,
            env: { PORT: '3221', WEB_ORIGIN: SITE, AUTH_URL: API },
            reuseExistingServer: !isCi,
        },
        { command: 'bun run build && bun run start --port 3219', url: SITE, env: { API_URL: API, NEXT_PUBLIC_API_URL: API }, timeout: 180_000, reuseExistingServer: !isCi },
    ],
});
