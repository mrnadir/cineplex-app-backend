import type { Config } from "jest";
const config: Config = {
  projects: [
    {
      displayName: "unit",
      preset: "ts-jest",
      testEnvironment: "node",
      testMatch: ["**/src/**/*.test.ts"],
      clearMocks: true,
    },
    {
      displayName: "integration",
      preset: "ts-jest",
      testEnvironment: "node",
      testMatch: ["**/tests/integration/**/*.test.ts"],
      testTimeout: 15000,
      setupFiles: ["<rootDir>/tests/jest.setup.integration.ts"],
    },
  ],
};

export default config;
