import { reactRouter } from "@react-router/dev/vite"
import { sentryReactRouter } from "@sentry/react-router/vite"
import tailwindcss from "@tailwindcss/vite"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { transform } from "oxc-transform-react"
import { defineConfig, normalizePath, type Plugin } from "vite"
import {
  CALCULATOR_VERSION_PLACEHOLDER,
  getCalculatorVersionReplacement,
  isCalculatorSource,
} from "../fdm-calculator/calculator-version.mjs"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const calculatorPackageFile = path.resolve(__dirname, "../fdm-calculator/src/package.ts")

/**
 * Replaces the version placeholder of fdm-calculator, which is resolved from source, with the
 * version and a hash of its source. The version is part of the key of cached calculations, so a
 * change to the calculator code must not reuse results of the old code. When a calculator file
 * changes, `package.ts` is updated too, so the new version reaches the modules that use it.
 */
const replaceCalculatorVersion: Plugin = {
  name: "replace-calculator-version",
  transform(code, id) {
    const cleanId = path.resolve(id.split("?", 1)[0])
    if (cleanId === calculatorPackageFile && code.includes(CALCULATOR_VERSION_PLACEHOLDER)) {
      return {
        code: code.replace(CALCULATOR_VERSION_PLACEHOLDER, getCalculatorVersionReplacement()),
        map: null,
      }
    }
  },
  hotUpdate({ file, modules }) {
    if (!isCalculatorSource(file) || path.resolve(file) === calculatorPackageFile) {
      return
    }
    const packageModules = this.environment.moduleGraph.getModulesByFile(
      normalizePath(calculatorPackageFile),
    )
    if (!packageModules?.size) {
      return
    }
    return [...modules, ...packageModules]
  },
}

const COMPILED_FILE = /[/\\]app[/\\].*\.[jt]sx?$/
const EXCLUDED_FILE = /\.server\.[jt]sx?$/

/**
 * React Compiler plugin to be run before any other Vite plugins.
 */
function reactCompiler(): Plugin {
  return {
    name: "oxc-react-compiler",
    enforce: "pre",
    async transform(code, id) {
      const [filepath] = id.split("?")
      if (
        id.includes("node_modules") ||
        !COMPILED_FILE.test(filepath) ||
        EXCLUDED_FILE.test(filepath)
      ) {
        return
      }

      const result = await transform(filepath, code, {
        jsx: "preserve",
        sourcemap: true,
        reactCompiler: {
          target: "19",
          compilationMode: "infer",
          panicThreshold: "none",
        },
      })

      if (result.fatal) {
        this.error(
          result.errors
            .map((error) => `${error.message}${error.codeframe ? `\n${error.codeframe}` : ""}`)
            .join("\n\n"),
        )
      }

      return { code: result.code, map: result.map }
    },
  }
}

export default defineConfig((env) => {
  const isProd = env.mode === "production"
  const enableSentry = isProd && !!process.env.SENTRY_AUTH_TOKEN

  return {
    plugins: [
      replaceCalculatorVersion,
      reactRouter(),
      reactCompiler(),
      tailwindcss(),
      enableSentry &&
        sentryReactRouter(
          {
            org: process.env.PUBLIC_SENTRY_ORG,
            project: process.env.PUBLIC_SENTRY_PROJECT,
            authToken: process.env.SENTRY_AUTH_TOKEN,
            release: {
              name: process.env.npm_package_version,
              setCommits: {
                auto: true,
              },
            },
          },
          env,
        ),
    ].filter(Boolean),
    define: {
      "import.meta.env.PUBLIC_APP_VERSION": JSON.stringify(process.env.npm_package_version),
    },
    envPrefix: "PUBLIC_",
    ssr: {
      noExternal: ["posthog-js", "posthog-js/react", "maplibre-gl", "remix-hook-form"],
    },
    build: {
      sourcemap: true,
      target: "baseline-widely-available",
    },
    // The GeoTIFF decoder workers of @developmentseed/deck.gl-geotiff (Atlas elevation layer)
    // are ES modules; `vite build` fails with the default "iife" worker format.
    worker: {
      format: "es",
    },
    optimizeDeps: {
      // Keep workspace packages excluded so Vite resolves them from source
      // via tsconfig path aliases — this enables live HMR without restarting
      // fdm-app when changes are made in fdm-core, fdm-calculator, etc.
      exclude: [
        "@nmi-agro/fdm-core",
        "@nmi-agro/fdm-data",
        "@nmi-agro/fdm-calculator",
        "@nmi-agro/fdm-rvo",
        "@nmi-agro/fdm-agents",
        "@nmi-agro/fdm-api",
        "@nmi-agro/fdm-helpdesk",
        "@nmi-agro/fdm-storage",
        "@nmi-agro/fdm-reports",
        "@nmi-agro/fdm-import-export",
      ],
      // Pre-bundle heavy transitive deps that workspace packages pull in,
      // so they are processed once rather than on every cold dev start.
      // These need to be listed explicitly because the workspace packages
      // above are excluded from Vite's dep scanning.
      // Only include browser-compatible packages resolvable from fdm-app.
      include: [
        // Imported by every component the React Compiler compiles.
        "react/compiler-runtime",
        // From fdm-app direct deps
        "maplibre-gl",
        "recharts",
        "@react-pdf/renderer",
        // From fdm-core / fdm-calculator (browser-compatible)
        "drizzle-orm",
        "better-auth",
        "date-fns",
        "nanoid",
        "validator",
      ],
    },
    resolve: {
      tsconfigPaths: true,
    },
  }
})
