import ts from "typescript-eslint";
export default [
  ...ts.configs.recommended,
  {
    files: ["src/core.ts", "src/print.ts"],
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          varsIgnorePattern:
            "^(parsePrints|fresh|previewHistory|snapshot|ingest|csv|plan|due)$",
        },
      ],
    },
  },
];
