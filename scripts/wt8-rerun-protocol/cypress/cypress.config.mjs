import { defineConfig } from 'cypress';

export default defineConfig({
  e2e: {
    baseUrl: 'http://127.0.0.1:46921',
    supportFile: false,
    video: true,
    videosFolder: 'cypress/videos',
    screenshotOnRunFailure: true,
    screenshotsFolder: 'cypress/screenshots',
    defaultCommandTimeout: 4000,
    reporter: 'junit',
    reporterOptions: {
      mochaFile: 'out/junit.xml',
      toConsole: false,
    },
  },
});
