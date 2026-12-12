import { globSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vite-plus";

const testExclude = [...configDefaults.exclude, ".scratch/**", ".claude/**"];
const domTests = globSync("**/*.test.{ts,tsx,mts}", {
  exclude: (path) =>
    path === "node_modules" || path === ".scratch" || path === ".claude" || path === "dist",
}).filter((file) => readFileSync(file, "utf8").includes("@vitest-environment happy-dom"));

export default defineConfig({
  define: { __API_ORIGIN__: JSON.stringify(""), __SITE_HOST__: JSON.stringify("m4t.tf") },
  fmt: {
    ignorePatterns: [".agents", ".astro", ".claude", ".opencode"],
    sortTailwindcss: {
      functions: ["cn"],
      preserveWhitespace: false,
      stylesheet: "./src/styles/global.css",
    },
    sortImports: {
      groups: [
        "type-import",
        ["value-builtin", "value-external"],
        "type-internal",
        "value-internal",
        ["type-parent", "type-sibling", "type-index"],
        ["value-parent", "value-sibling", "value-index"],
        "unknown",
      ],
    },
    sortPackageJson: true,
  },
  lint: {
    ignorePatterns: [".agents", ".astro", ".claude", ".opencode"],
    jsPlugins: [
      { name: "vite-plus", specifier: "vite-plus/oxlint-plugin" },
      { name: "shadcn", specifier: "@shadcn/lint" },
      {
        name: "tailwind",
        specifier: fileURLToPath(new URL("./scripts/linter-rules/tailwind.mjs", import.meta.url)),
      },
      {
        name: "icons",
        specifier: fileURLToPath(new URL("./scripts/linter-rules/icons.mjs", import.meta.url)),
      },
      {
        name: "modules",
        specifier: fileURLToPath(new URL("./scripts/linter-rules/modules.mjs", import.meta.url)),
      },
      {
        name: "classes",
        specifier: fileURLToPath(new URL("./scripts/linter-rules/classes.mjs", import.meta.url)),
      },
      {
        name: "types",
        specifier: fileURLToPath(new URL("./scripts/linter-rules/types.mjs", import.meta.url)),
      },
      {
        name: "docs",
        specifier: fileURLToPath(new URL("./scripts/linter-rules/docs.mjs", import.meta.url)),
      },
      {
        name: "functions",
        specifier: fileURLToPath(new URL("./scripts/linter-rules/functions.mjs", import.meta.url)),
      },
    ],
    options: { typeAware: true, typeCheck: true },
    rules: {
      "shadcn/no-arbitrary-values": [
        "error",
        {
          allow: ["transition-*", "origin-*", "grid-rows-*"],
        },
      ],
      "shadcn/no-inline-styles": "error",
      "shadcn/no-raw-colors": "error",
      "shadcn/no-restyle": [
        "error",
        {
          contracts: [
            { pattern: "^Skeleton$", allow: ["layout"] },
            { pattern: "^DialogTrigger$", allow: ["layout"] },
          ],
        },
      ],
      "shadcn/no-unknown-classes": "error",
      "shadcn/require-static-classes": "error",
      "tailwind/no-unknown-classes": "error",
      "tailwind/no-max-md": "error",
      "icons/require-icon-postfix": "error",
      "modules/no-barrel-exports": "error",
      "classes/no-class-interpolation": "error",
      "types/no-react-namespace": "error",
      "docs/max-chars": ["error", { limit: 5000 }],
      "functions/no-single-use-helper": "warn",
      "typescript/no-meaningless-void-operator": "error",
      "vite-plus/prefer-vite-plus-imports": "error",
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["./*", "../*"],
              message: "Use a path alias (e.g. @features/...) instead of ./ relative imports",
            },
          ],
        },
      ],
    },
    overrides: [
      {
        files: ["astro.config.*.mjs"],
        rules: { "no-restricted-imports": "off" },
      },
      {
        files: ["**/*.astro"],
        rules: {
          "shadcn/no-arbitrary-values": "off",
          "shadcn/no-inline-styles": "off",
          "shadcn/no-raw-colors": "off",
          "shadcn/no-restyle": "off",
          "shadcn/no-unknown-classes": "off",
          "shadcn/require-static-classes": "off",
        },
      },
      {
        files: ["src/features/greeting/**"],
        rules: {
          "shadcn/no-arbitrary-values": [
            "error",
            {
              allow: [
                "transition-*",
                "origin-*",
                "grid-rows-*",
                "bg-[*",
                "bg-size-[*",
                "object-[*",
                "[mask-image:*",
                "text-[*",
              ],
            },
          ],
        },
      },
      {
        files: ["src/components/ui/**"],
        rules: {
          "modules/no-barrel-exports": "off",
          "shadcn/no-restyle": "off",
          "shadcn/no-arbitrary-values": "off",
          "shadcn/require-static-classes": "off",
        },
      },
      {
        files: ["src/components/icons/**"],
        rules: { "shadcn/no-inline-styles": "off" },
      },
      {
        files: ["src/features/**/*-preview.tsx"],
        rules: { "shadcn/no-raw-colors": "off" },
      },
      {
        files: ["src/components/ui/toast.tsx"],
        rules: {
          "shadcn/no-raw-colors": ["error", { allow: ["text-amber-600", "dark:text-amber-400"] }],
        },
      },
    ],
  },
  staged: {
    "*.{js,json,md,mjs,mts,ts,tsx,yaml,yml}": "vp check --fix",
    "*.astro": "vpx astro check",
  },
  test: {
    exclude: testExclude,
    pool: "threads",
    silent: "passed-only",
    setupFiles: ["./scripts/test-setup.ts"],
    projects: [
      {
        extends: true,
        test: { name: "node", isolate: false, exclude: [...testExclude, ...domTests] },
      },
      { extends: true, test: { name: "dom", include: domTests } },
    ],
    deps: {
      optimizer: {
        client: { enabled: true, include: ["@phosphor-icons/react"] },
        ssr: { enabled: true, include: ["@phosphor-icons/react"] },
      },
    },
    alias: {
      "astro:middleware": "astro/virtual-modules/middleware.js",
      "astro:transitions/client": "astro/virtual-modules/transitions-router.js",
      "@/": fileURLToPath(new URL("./", import.meta.url)),
      "@components": fileURLToPath(new URL("./src/components", import.meta.url)),
      "@content": fileURLToPath(new URL("./src/content", import.meta.url)),
      "@features": fileURLToPath(new URL("./src/features", import.meta.url)),
      "@hooks": fileURLToPath(new URL("./src/hooks", import.meta.url)),
      "@lib": fileURLToPath(new URL("./src/lib", import.meta.url)),
      "@pages": fileURLToPath(new URL("./src/pages", import.meta.url)),
      "@stores": fileURLToPath(new URL("./src/stores", import.meta.url)),
    },
  },
});
