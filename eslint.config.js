import config from "@10xscale/eslint-modern"
import path from "node:path"
import { fileURLToPath } from "node:url"

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export default [
  // ---------------------------------------------------------------------------
  // 🚫 Ignore test files completely
  // ---------------------------------------------------------------------------
  {
    ignores: [
      "**/src/tests/**",
      "**/*.test.{js,jsx}",
      "**/*.spec.{js,jsx}",
      "**/src/services/mock/**",
      "**/.github/**",
      "**/public/**",
      // Built by `npm run audit:coach`.
      "**/.audit/**",
    ],
  },

  // ---------------------------------------------------------------------------
  // Base shared config
  // ---------------------------------------------------------------------------
  ...config,

  // ---------------------------------------------------------------------------
  // Build config files
  // ---------------------------------------------------------------------------
  // The export-map rules walk a module's dynamic imports, and die on Vite 7's
  // export map when they reach `vite/internal` from inside
  // `@vitejs/plugin-react` — an eslint-plugin-import limitation, not a problem
  // with the config. They crash the whole lint run rather than reporting, so
  // they are off for the files that import a Vite plugin.
  {
    files: ["*.config.js"],
    rules: {
      "import/namespace": "off",
      "import/default": "off",
      "import/no-named-as-default": "off",
      "import/no-named-as-default-member": "off",
      "import/no-deprecated": "off",
    },
  },

  // ---------------------------------------------------------------------------
  // App config — overrides for this chess project
  // ---------------------------------------------------------------------------
  {
    languageOptions: {
      globals: {
        window: "readonly",
        navigator: "readonly",
        document: "readonly",
        FormData: "readonly",
        File: "readonly",
        setTimeout: "readonly",
        clearTimeout: "readonly",
        setInterval: "readonly",
        clearInterval: "readonly",
        console: "readonly",
        atob: "readonly",
        btoa: "readonly",
        URL: "readonly",
        AbortController: "readonly",
        performance: "readonly",
        PerformanceObserver: "readonly",
        module: "readonly",
        alert: "readonly",
        AbortSignal: "readonly",
        localStorage: "readonly",
        sessionStorage: "readonly",
        fetch: "readonly",
        process: "readonly",
        AudioContext: "readonly",
        webkitAudioContext: "readonly",
        Worker: "readonly",
        indexedDB: "readonly",
      },
    },

    rules: {
      // ── React ────────────────────────────────────────────────────────────
      "react/jsx-handler-names": "off",
      // PropTypes not required for a JS project — use TypeScript for type safety
      "react/prop-types": "off",
      // Allow both arrow functions and named functions for components
      "react/function-component-definition": "off",
      // Allow array index in keys when there's no stable id available
      "react/no-array-index-key": "warn",

      // ── Complexity — chess logic is inherently complex ───────────────────
      // Allow higher complexity for game logic functions
      "complexity": ["warn", { max: 25 }],
      "sonarjs/cognitive-complexity": ["warn", 30],
      // Large functions are acceptable in game logic hooks
      "max-lines-per-function": ["warn", { max: 400, skipBlankLines: true, skipComments: true }],
      // Chess engine code has deeply nested loops/conditions
      "max-depth": ["warn", { max: 10 }],

      // ── Naming conventions ───────────────────────────────────────────────
      // Allow common abbreviations used in chess code
      "unicorn/prevent-abbreviations": [
        "error",
        {
          replacements: {
            // Allow chess-specific abbreviations
            preFen: false,
            postFen: false,
            fen: false,
            san: false,
            uci: false,
            pgn: false,
            // Allow e for catch blocks - too common
            e: false,
          },
          allowList: {
            preFen: true,
            postFen: true,
            fen: true,
            san: true,
            uci: true,
            uci: true,
            pgn: true,
            pv: true,
            adv: true,
            idx: true,
            osc: true,
            cls: true,
            db: true,
          },
        },
      ],

      // ── Promises ─────────────────────────────────────────────────────────
      // Relax promise rules — fire-and-forget patterns are common in UI code
      "promise/always-return": "warn",
      "promise/no-nesting": "warn",
      // Allow custom promise constructor parameter names (used in stockfish wrapper)
      "promise/param-names": "off",

      // ── Duplicates ───────────────────────────────────────────────────────
      // Increase threshold for duplicate literals (chess notation is repetitive)
      "sonarjs/no-duplicate-string": ["warn", { threshold: 5 }],

      // ── React Hooks ──────────────────────────────────────────────────────
      // React compiler memoization preservation — warn instead of error
      "react-hooks/preserve-manual-memoization": "warn",
      // setState in effects is acceptable for init patterns (loading from storage etc.)
      "react-hooks/set-state-in-effect": "warn",
      // Ref mutations outside effects are acceptable for sync patterns
      "react-hooks/refs": "warn",

      // ── Code structure ───────────────────────────────────────────────────
      // Consistent returns in functions that sometimes return early
      "consistent-return": "warn",
      // Array destructuring not always clearer for position-based access
      "prefer-destructuring": "warn",
      // JSDoc indentation should be consistent but not a hard error
      "jsdoc/check-indentation": "warn",

      // ── The analysis budget contract ──────────────────────────────────────
      // `analyze()` has a single `_pending` slot, so overlapping requests orphan
      // a promise forever, and a depth search has no wall-clock bound at all —
      // on the single-threaded lite WASM build depth 12 in a middlegame can take
      // tens of seconds. Both bounds, every time, from `analysisBudget()` in
      // src/pf/verdict.js. The wrapper itself is the only exception, and it does
      // not call its own method.
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.property.name='analyze'][arguments.length<5]:not([arguments.0.type='SpreadElement']):not([arguments.1.type='SpreadElement'])",
          message:
            "analyze() must be bounded on both axes. Call it as engine.analyze(fen, ...analyzeArguments('<useCase>')) and add the use case to ANALYSIS_BUDGETS in src/pf/verdict.js.",
        },
      ],

      // ── Accessibility ───────────────────────────────────────────────────
      // A11y rules as warnings — chess UI interactivity is non-standard
      "jsx-a11y/click-events-have-key-events": "warn",
      "jsx-a11y/no-static-element-interactions": "warn",
      "jsx-a11y/no-autofocus": "warn",
      "jsx-a11y/label-has-associated-control": "warn",
    },

    settings: {
      "import/resolver": {
        alias: {
          map: [
            ["@", path.resolve(__dirname, "./src")],
            ["@hooks", path.resolve(__dirname, "./src/hooks")],
            ["@lib", path.resolve(__dirname, "./src/lib")],
            ["@pf", path.resolve(__dirname, "./src/pf")],
            ["@context", path.resolve(__dirname, "./src/lib/context")],
            ["@pages", path.resolve(__dirname, "./src/pages")],
            ["@constants", path.resolve(__dirname, "./src/lib/constants")],
            ["@api", path.resolve(__dirname, "./src/services/api")],
            ["@query", path.resolve(__dirname, "./src/services/query")],
            ["@store", path.resolve(__dirname, "./src/services/store")],
            ["@public", path.resolve(__dirname, "./public")],
          ],
          extensions: [".js", ".jsx"],
        },
        node: {
          extensions: [".js", ".jsx"],
        },
      },
    },
  },
]
