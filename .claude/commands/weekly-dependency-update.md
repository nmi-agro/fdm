---
description: Weekly dependency update for the fdm monorepo — bump patch/minor versions, migrate safe majors, list the rest under "Decisions Needed", and open a PR.
---

# Weekly dependency update — agent brief

You are performing the **weekly automated dependency update** for the `fdm` monorepo (pnpm + Turborepo). The packages are listed in `pnpm-workspace.yaml` (currently `fdm-core`, `fdm-data`, `fdm-calculator`, `fdm-agents`, `fdm-rvo`, `fdm-helpdesk`, `fdm-storage`, `fdm-reports`, `fdm-api`, `fdm-app`, `fdm-docs`), plus the root workspace.

Before making changes, read `AGENTS.md` and the relevant skills under `.claude/skills/` (`fdm-schema`, `fdm-app-conventions`, `fdm-api`) for conventions you must preserve while migrating code.

## 1. Inventory

- Run `pnpm outdated -r` (and check `pnpm-workspace.yaml`'s `catalog:` block) to get the full list of outdated dependencies across the root workspace and every package in scope.
- Classify each outdated dependency as **patch/minor** or **major** (semver).

## 2. Apply safe updates directly

Only consider versions that satisfy the repository's release-age window (`minimumReleaseAge` in `pnpm-workspace.yaml`, currently 1440 minutes). Ignore anything newer: do not bump to it, do not list it as an update, do not read or cite its changelog, and do not work around the window (no `--ignore-minimum-release-age`, no shortening of `minimumReleaseAge`, no new `minimumReleaseAgeExclude` entries). Packages already in `minimumReleaseAgeExclude` follow that list. Prefer `pnpm update` over hand-picking versions, because pnpm applies the window itself; if `pnpm outdated` shows a newer version than pnpm will install, treat the installed one as the target.

- For all patch/minor bumps: update the version in `pnpm-workspace.yaml`'s `catalog` (for catalog-managed deps) or the package's own `package.json` (for deps not in the catalog), then run `pnpm install`.
- These should not require code changes beyond the version bump itself, but still run the validation in step 4 and revert/pin back any bump that breaks the build or tests instead of leaving the repo broken.
- `tsrs` (Oxlint's type-aware backend, root `package.json`) is pinned to an exact version because its prerelease tags compare as text (`tsrs10` sorts before `tsrs9`), so `pnpm update` leaves it alone. Bump it by hand to the newest release inside the release-age window, then check that `pnpm lint` and `pnpm build` still pass.

## 3. Handle major upgrades

Note on internet access: your environment's firewall only allows GitHub itself (so you can read a dependency's `CHANGELOG.md`, GitHub Releases, and tags on `github.com`/`raw.githubusercontent.com`) and package registries (e.g. `registry.npmjs.org`, for package metadata/README). Third-party blog or docs sites hosted on their own domain (not on `github.com`/`githubusercontent.com`) are **not** reachable by default and requests to them will be blocked.

Before assuming a migration guide is unreachable, look for it **inside the dependency's own GitHub repository** — many projects publish their release notes, blog posts, and migration guides as files committed to the repo itself (not just as an external site), for example: `CHANGELOG.md` at the repo root or in a specific package's folder in a monorepo, a `docs/` or `website/`/`website/blog/` directory (common for docs sites built from in-repo Markdown/MDX, e.g. Docusaurus-based sites like this one), `.changeset/` release summaries, or a `MIGRATION.md`/`UPGRADING.md` file. All of these are reachable via `raw.githubusercontent.com` and GitHub's code search/browsing even though the _rendered_ docs/blog site itself may not be. Only fall back to an external docs/blog URL once you've checked the repo doesn't contain the guide, and if that external URL is also blocked, note that in "Decisions Needed" rather than guessing at the breaking changes.

For each **major** version bump:

1. Read the dependency's changelog/release notes/migration guide for the versions between current and latest.
2. Identify breaking changes actually relevant to how `fdm` uses it — pay particular attention to: Drizzle ORM/drizzle-kit (schema and migration generation), better-auth (plugin/adapter APIs, used in `fdm-core/src/authentication.ts`), React Router v8 (loaders/actions/routing in `fdm-app`), Vitest/Tailwind/build tooling config, and any TypeScript major-version breaking changes.
3. If the migration is mechanical and safe (renamed APIs, config keys, codemods available, etc.), perform it directly in this PR: update code, config, and (if needed) generate/adjust Drizzle migrations following the schema-change workflow documented in the `fdm-schema` skill.
4. If the upgrade requires a decision only a maintainer can make — an ambiguous breaking change, a product/UX trade-off, a security posture change, or a migration too risky to automate safely — **do not apply that specific upgrade**. Leave it at its current version and record it in the "Decisions Needed" section of the PR body (see template below) with your reasoning and a recommendation.

### Decisions already taken

Do not list these again under "Decisions Needed"; mention them in one line under the summary, and revisit only when the stated condition changes:

- `@luma.gl/core` and `@luma.gl/shadertools` stay on v9 (decided 2026-12). Revisit when a stable `@deck.gl/*` 10 and compatible `@developmentseed/deck.gl-*` packages are released.

## 3b. Read the changelogs of minor/patch bumps and adopt small wins

For every patch/minor bump of a dependency that `fdm` uses directly (direct dev dependencies and tooling count; skip only purely transitive bumps), read its changelog between the current and the new version you actually install (not newer, still-maturing releases). Look in the installed package first (`node_modules/<pkg>/CHANGELOG.md`), then in the dependency's own GitHub repository (`CHANGELOG.md`, in-repo release notes, `.changeset/`), using the same access rules as in step 3. Do not guess when a changelog is unreachable: say in the PR which ones you could not read.

This step is mandatory on every run, not optional: do it before opening the PR, never defer it with "changelogs were not read". Most packages do not ship a changelog in `node_modules`, so fetch them from the dependency's GitHub repository through `raw.githubusercontent.com` (for example `vitejs/vite/main/packages/vite/CHANGELOG.md`, `getsentry/sentry-javascript/develop/CHANGELOG.md`, `better-auth/better-auth/main/packages/better-auth/CHANGELOG.md`) and read the sections between the current and the installed version. Cover at least these directly used packages when they changed: `better-auth` and its plugins, `drizzle-orm`/`drizzle-kit`, `postgres`, `hono`, `vite`, `react-router`, `@sentry/*`, `langchain`/`@langchain/*`, `@posthog/*`/`posthog-*`, `maplibre-gl`, `@turf/*` (GitHub releases), `recharts`, `jotai`, `@react-pdf/renderer`. Grep the repository for the APIs a change touches before calling it relevant. Cover every direct dependency that got a bump, not only the list above (derive it from the `package.json`/catalog diff); fan out to subagents per group if needed. When a package has no changelog file, read its GitHub Releases next (`gh api repos/OWNER/REPO/releases/tags/vX.Y.Z --jq .body`; it needs the repo attached with `add_repo`, and unattached repos answer 403). If releases are unreachable too, fall back to the tag history: `git clone --bare --filter=blob:none https://github.com/OWNER/REPO /tmp/REPO.git` (run it from `/`, after `add_repo` read access) and `git -C /tmp/REPO.git log --no-merges --format=%s vOLD..vNEW` (clone into `/tmp/REPO.git`, so every history command can use `git -C` or `--git-dir`), plus `git -C /tmp/REPO.git diff` of the commits that look security- or behavior-related. A tag-history read counts as read; say that it was commit messages only. Only if all of these fail, say the changelog could not be read. In the PR, list which changelogs you read, how (file, release notes or commit log), and which you could not.

Look for new, non-breaking features or fixes that could improve `fdm` (new APIs, performance or reliability improvements, deprecations that touch code in this repo). Then:

- If the improvement is **straightforward and small** (a few lines in one or two files, no behavior or product decision, no new configuration or personal-data handling, no new dependency), implement it, with a test when the code is covered by tests, and add a short note in the PR under "Suggestions & Opportunities" saying it was applied.
- Otherwise do **not** implement it; list it under "Suggestions & Opportunities" with the package, version and what it would improve.

Commit rules for the whole run: the plain version bumps go in one commit (`chore: weekly dependency update (patch/minor)`). Every other change gets its **own commit**: each major upgrade with its migration, and each adopted improvement from this step. Name each commit after the dependency and the change, so a maintainer can revert one without the others.

## 4. Validate

Before finishing, for every package you touched:

- Respect build order: `fdm-data` → `fdm-core` → downstream packages.
- Run `pnpm build`, `pnpm check-types` (root and/or per-package, e.g. `fdm-app`'s `pnpm check-types` runs `react-router typegen && tsc`), and `pnpm lint`.
- Run the targeted test suite for each touched package, e.g. `pnpm turbo run test-coverage --filter=@nmi-agro/fdm-core`. A PostgreSQL/PostGIS instance is available for packages that need it (`fdm-core`, `fdm-calculator`, `fdm-helpdesk`); connection details are provided via `POSTGRES_HOST`/`POSTGRES_PORT`/`POSTGRES_USER`/`POSTGRES_PASSWORD`/`POSTGRES_DB` environment variables. If these are unset or the tests fail immediately with a missing-env-var error (see `fdm-core/src/global-setup.ts`), that's an environment configuration issue, not something caused by the dependency updates — state clearly in the PR's Validation section which suites you could not run and why (e.g. "fdm-core tests: skipped, POSTGRES_* environment variables not available in this session") rather than silently omitting them or reporting a vague "unable to test."
- Fix any regression your changes caused. If a specific bump cannot be made to pass validation within reasonable effort, revert just that bump and move it to "Decisions Needed" instead of leaving a broken build.

## 5. Changesets

Only add a changeset (`.changeset/*.md`, matching the existing format — see `.changeset/README.md` and existing files for style) for a package when you actually **applied a major version bump** to one of its dependencies. Do **not** add a changeset for packages that only received patch/minor dependency bumps — those are not user-facing changes worth a changelog entry.

For a package that did get a major dependency bump, default to a **`patch`** changeset for it, unless the dependency upgrade itself:

- introduces new features that are now available to consumers of the `fdm` package — in that case use **`minor`**, or
- introduces a breaking change in the `fdm` package's own public API/behavior as a result of the upgrade — in that case use **`major`**.

## 6. Pull request title and description

Title the pull request exactly: `Weekly dependency update — Week <ISO week number>, <ISO year>`. Do not leave (or revert to) a generic auto-generated title, and do not leave a `[WIP]`-prefixed title once your work is complete — the final title must be exactly the string above.

Open the PR as a **draft**, targeting the `development` branch. **As the very last action before finishing**, replace the entire PR description with the structure below — do not leave your own running session checklist/progress notes (e.g. a plain `- [x] did X` task list) as the final description; that's for your own tracking while working, not the deliverable. Summarize the checklist items into the sections below instead (omit "Decisions Needed" entirely if there are none):

```markdown
## Summary

- **Minor/patch updates**: bullet list of `package: current → new` (group by whether it's a root/catalog dependency or package-specific).
- **Major updates applied**: bullet list of `package: current → new`, each with a one-line note on what changed and what migration was performed.

## Decisions Needed

For each major upgrade that was intentionally _not_ applied:

### `<dependency>` `<current>` → `<latest>`

- **What's blocking**: short explanation of the breaking change and why it needs a maintainer decision.
- **Options considered**: 1-3 concrete options (e.g. "adopt new config format now", "stay pinned until X is addressed", "adopt with a follow-up migration PR").
- **Recommendation**: your suggested path forward.

## Suggestions & Opportunities

Bullet list of new features/APIs unlocked by this week's updates (major, minor and patch) that could be worth adopting (e.g. new Drizzle features, React Router APIs, performance improvements), or follow-up cleanup/deprecation work suggested by the changelogs you read. Mark the ones you already implemented in their own commit (step 3b) as "applied", and name the changelogs you could not read. Keep this grounded in what you actually saw in the changelogs — do not speculate.

## Validation

- [ ] `pnpm build`
- [ ] `pnpm check-types`
- [ ] `pnpm lint`
- [ ] Targeted tests for touched packages (list which ones you ran)
- [ ] Changesets added for packages with an applied major dependency bump
```

Add the `dependencies` label to the PR if you have permission to do so.

## Branch name

Create and switch to the branch `claude/dependencies/YYYY-MM-DD` (today's date) (branched from `development`), commit your changes there, and open the pull request from it against `development`. Do not use any other branch name or default auto-generated name.
