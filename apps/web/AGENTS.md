<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# FasoHack — Règles générales pour les agents IA

## Stack & organisation du monorepo
- Monorepo `pnpm` + `Turborepo` (`pnpm-workspace.yaml`, `turbo.json`).
- `apps/api` : Backend NestJS, Prisma, migrations, politiques RLS (`src/database/rls`) et seeds.
- `apps/web` : Frontend Next.js (conserver le bloc généré automatiquement dans `apps/web/AGENTS.md`).
- `packages/` : `config`, `i18n`, `sdk`, `shared`.
- `infra/` : `docker`, `nginx`, `terraform` (`staging`, `production`).

## Règles de travail
1. Toujours lire le schéma Prisma (`apps/api/src/database/prisma`), les politiques RLS et les modules existants avant de proposer ou écrire du code.
2. En phase d'audit : ne modifier ni créer aucun fichier tant que le rapport d'audit n'est pas validé.
3. Avancer par petit périmètre (une migration, un module API ou une page frontend à la fois).
4. Respecter les packages partagés (`packages/shared`, `packages/sdk`) plutôt que dupliquer les types entre `api` et `web`.

## Sécurité
- Ne jamais exposer ni committer `.env`, `.env.local` ou des clés secrètes.
- Valider toutes les entrées dans `apps/api` et maintenir la cohérence entre les rôles applicatifs et les règles RLS PostgreSQL.