// Jest configuration for the backend tests (run with: npm --prefix server run test)
const path = require('path');

module.exports = {
  rootDir: __dirname,
  testEnvironment: 'node',
  testMatch: ['<rootDir>/unit/**/*.test.js', '<rootDir>/integration/**/*.test.js'],
  globalSetup: '<rootDir>/setup/globalSetup.js',
  globalTeardown: '<rootDir>/setup/globalTeardown.js',
  setupFilesAfterEnv: ['<rootDir>/setup/perFile.js'],
  modulePaths: [
    path.join(__dirname, '..', 'server', 'node_modules'),
    path.join(__dirname, '..', 'node_modules'),
  ],
  testTimeout: 60000,
  forceExit: true,
};
