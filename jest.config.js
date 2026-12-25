module.exports = {
    transform: {
      '^.+\\.js$': 'babel-jest',
    },
    transformIgnorePatterns: [
      "/node_modules/(?!(@open-wc|lit|@esm-bundle)).+\\.js$"
    ],
    moduleFileExtensions: ['js', 'json'],
    moduleNameMapper: {
      '^maplibre-gl$': '<rootDir>/src/__mocks__/maplibre-gl.js',
    },
    testEnvironment: 'jsdom',
    // The browser tests in e2e/ run with Playwright (npm run test:e2e).
    testPathIgnorePatterns: ['/node_modules/', '/e2e/'],
  };