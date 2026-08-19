/** @type {import('jest').Config} */
const config = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['**/__tests__/**/*.test.ts'],
  // When source uses NodeNext ESM imports (*.js extensions on .ts files),
  // Jest CJS mode can't resolve them. Strip the .js suffix so Jest resolves
  // the .ts file directly via ts-jest.
  moduleNameMapper: {
    '^(\\.{1,2}/.*)\\.js$': '$1',
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  transform: {
    '^.+\\.ts$': ['ts-jest', {
      // Override module to CommonJS for Jest compatibility.
      // Source code uses ESM (NodeNext) but Jest runs tests in CJS mode.
      tsconfig: {
        module: 'CommonJS',
        moduleResolution: 'node',
        target: 'ES2022',
        lib: ['ES2022'],
        strict: true,
        esModuleInterop: true,
        skipLibCheck: true,
        isolatedModules: true,
        resolveJsonModule: true,
        declaration: false,
        sourceMap: true,
        outDir: './dist',
        rootDir: './src',
        typeRoots: ['./node_modules/@types', './src/types'],
      },
    }],
  },
  coverageDirectory: 'coverage',
  coveragePathIgnorePatterns: ['/node_modules/', '/dist/', '/__tests__/'],
  testTimeout: 30000,
  clearMocks: true,
};

module.exports = config;
