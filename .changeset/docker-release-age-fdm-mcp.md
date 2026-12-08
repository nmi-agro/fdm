---
"@nmi-agro/fdm-mcp": patch
---

Fix the Docker build failing on fresh `@nmi-agro/*` releases: the image now keeps the release-age exclusions from the workspace settings and installs the pnpm version pinned in `packageManager`.
