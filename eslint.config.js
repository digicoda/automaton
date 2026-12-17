import tsParser from "@typescript-eslint/parser";

export default [
  {
    ignores: ["dist/**", "node_modules/**", "packages/**/dist/**"],
  },
  {
    files: ["src/**/*.ts", "packages/**/*.ts"],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaVersion: "latest",
        sourceType: "module",
      },
    },
    rules: {
      // Security and correctness rules that do not require type-aware linting.
      "no-eval": "error",
      "no-new-func": "error",
      "no-implied-eval": "error",
      "no-unreachable": "error",
      "no-unsafe-finally": "error",
      "no-prototype-builtins": "error",
      "no-constant-binary-expression": "error",
      "no-duplicate-imports": "error",
      "no-constant-condition": ["error", { checkLoops: false }],
    },
  },
];
