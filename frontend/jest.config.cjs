module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'jsdom',
  // Multi-step workflow tests drive Radix popovers; jsdom + coverage instrumentation needs more than 5s.
  testTimeout: 15000,
  roots: ['<rootDir>/src'],
  setupFilesAfterEnv: ['<rootDir>/src/test/setup.ts'],
  transform: {
    '^.+\\.[tj]sx?$': '<rootDir>/src/test/jestTransformer.cjs',
  },
  transformIgnorePatterns: ['node_modules/(?!(lucide-react)/)'],
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/**/*.d.ts', '!src/test/**'],
  coverageThreshold: {
    global: {
      statements: 85,
      branches: 85,
      functions: 85,
      lines: 85,
    },
  },
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '\\.(css|less|scss|sass)$': '<rootDir>/src/test/styleMock.ts',
  },
  testMatch: ['**/src/test/**/*.test.ts?(x)'],
};
