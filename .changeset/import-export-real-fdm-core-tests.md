---
"@nmi-agro/fdm-portal-import": patch
---

The tests now run against the real fdm-core on a PostgreSQL database instead of a mocked fdm-core. `pnpm test` needs the `POSTGRES_*` variables of `.env.example`.
