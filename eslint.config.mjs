import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // The legacy static portal is copied verbatim from the original app and is
    // not part of the Next.js source. Linting it produces only unused-global
    // warnings because its scripts share a browser global scope.
    "dist/**",
    "js/**",
    "public/stockroom/**",
  ]),
]);

export default eslintConfig;
