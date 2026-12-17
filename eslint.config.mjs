import ts from "typescript-eslint";
export default [
  ...ts.configs.recommended,
  {
    files: ["src/core.ts", "src/print.ts", "src/recommendations.ts", "src/evaluation.ts"],
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          varsIgnorePattern:
            "^(parsePrints|fresh|restoreState|recommendations|previewCandidates|evaluateRecommendations|previewHistory|snapshot|ingest|csv|plan|due)$",
        },
      ],
    },
  },
];
