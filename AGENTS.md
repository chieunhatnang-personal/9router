# 9Router Agent Guide

This file is the repository map for AI coding agents. Read it before scanning the tree. It describes the current architecture, the user-visible feature map, and the smallest safe edit surface for common changes.

## First rules

1. Read `CLAUDE.md` for repository-wide commands and non-negotiable conventions.
2. Before editing `open-sse/`, read `open-sse/AGENTS.md`. It contains the authoritative provider, executor, translator, and RTK rules.
3. This is plain JavaScript ESM, not TypeScript. The `@/*` alias maps to `src/*` through `jsconfig.json`.
4. Keep `master` aligned with `upstream/master`; put custom work on a feature branch. The fork's working branch is `cnn-improvement`.
5. Use conventional commits, for example `feat(provider): add ...` or `fix(translator): ...`.
6. Do not expose credentials, OAuth tokens, API keys, request bodies, or raw authorization headers in logs, tests, screenshots, or persisted request details.
7. Treat security as a first-class requirement: review authentication, credential storage, SSRF, proxy headers, origin checks, and rate limiting for every relevant change.

## What the project is

9Router is a local AI gateway and Next.js dashboard. It accepts client-facing OpenAI-compatible, Anthropic, Codex Responses, Gemini, audio, image, video, search, and web-fetch requests, then routes them to provider connections. It supports provider credentials and OAuth, model aliases, combos/fallback, multi-account selection, format translation, token saving, quota and usage tracking, CLI-tool setup, proxy pools, tunnels, and optional media services.

There are two separately published artifacts in this repository:

- **Gateway/dashboard**: the root application (`package.json`), implemented by `src/`, `open-sse/`, and `public/`.
- **CLI launcher**: `cli/`, published as the `9router` npm package. It installs/starts the gateway and manages launcher/tray behavior. It has its own package and version.

## System map

```text
client / CLI tool
  -> Next route under src/app/api/v1/**
  -> src/sse/handlers/chat.js (request parsing, combo expansion, account fallback)
  -> open-sse/handlers/chatCore.js
  -> source-format detection and RTK hooks
  -> open-sse/translator/** (client format -> provider format)
  -> open-sse/services/** (model, account, combo, OAuth refresh, usage)
  -> open-sse/executors/index.js -> specialized executor or DefaultExecutor
  -> upstream provider
  -> response translator / stream handler
  -> SSE or JSON response to client
```

The dashboard uses the same Next server:

```text
browser page under src/app/(dashboard)/dashboard/**
  -> fetch('/api/**')
  -> route handler under src/app/api/**/route.js
  -> src/lib/db/repos/** and/or src/lib/** services
  -> JSON response and client state refresh
```

`custom-server.js` wraps the Next standalone server. `src/proxy.js` is the request boundary/middleware for dashboard auth and selected login-session forwarding. Preserve the trusted client-IP and forwarding-header behavior when changing request or rate-limit code.

## Root directory map

| Area | Location | Responsibility | Edit here when... |
|---|---|---|---|
| Next pages and API | `src/app/` | App Router pages, layouts, route handlers | Adding/changing a UI route or HTTP API |
| Dashboard shell | `src/shared/components/layouts/`, `src/shared/components/Sidebar.js`, `Header.js` | Navigation, responsive shell, header, notifications | Changing global dashboard layout/navigation |
| Shared UI | `src/shared/components/` | Cards, buttons, inputs, modals, provider/auth controls | A component is reused by several pages |
| Shared hooks/utilities | `src/shared/hooks/`, `src/shared/utils/` | Browser hooks and cross-page helpers | Reusing client behavior or API helpers |
| Client stores | `src/store/` | Zustand stores for settings, providers, user, theme, header filters/search, notifications | State must be shared across pages |
| Gateway glue | `src/sse/` | App-specific request handling before/around `open-sse` | Changing auth, API-key resolution, combo/account request flow |
| Core router | `open-sse/` | Provider-agnostic routing, translation, executors, media handlers, fallback | Changing upstream request/response behavior |
| Persistence | `src/lib/db/` | SQLite adapters, migrations, repositories | Adding durable state or changing stored entities |
| OAuth | `src/lib/oauth/`, `src/app/api/oauth/` | Provider login/import/refresh services and routes | Adding/changing provider authentication |
| Runtime/network | `src/lib/network/`, `src/lib/tunnel/`, `src/lib/headroom/` | Outbound proxy, tunnels, headroom, process services | Changing external networking/deployment helpers |
| CLI package | `cli/` | npm launcher, postinstall, tray/build scripts | Changing installation or launcher behavior |
| Tests | `tests/` | Independent Vitest ESM package and regression snapshots | Adding coverage or checking behavior |
| Deployment/docs | `Dockerfile`, `docker-compose.yml`, `docs/`, `.github/workflows/` | Container, CI, architecture and user docs | Changing build/deploy or documenting behavior |

## Feature -> page -> code map

### Dashboard shell and navigation

- Dashboard layout: `src/app/(dashboard)/layout.js` -> `src/shared/components/layouts/DashboardLayout.js`.
- Sidebar route labels, grouping, visible media kinds, and navigation: `src/shared/components/Sidebar.js`.
- Header, search/filter, theme and notifications: `src/shared/components/Header.js`, `HeaderMenu.js`, `HeaderLanguage.js`, `ThemeToggle.js`, `src/store/headerSearchStore.js`, `headerFilterStore.js`, `notificationStore.js`.
- Shared visual primitives: `src/shared/components/Card.js`, `Button.js`, `Input.js`, `Select.js`, `Modal.js`, `Drawer.js`, `Loading.js`, `Badge.js`.
- Follow existing semantic theme classes/tokens (`bg-bg`, `bg-surface`, `text-text-main`, `text-text-muted`, `border-border`, `text-primary`, status colors). Do not introduce a separate color system for one page.

### Home / endpoint setup

- `/dashboard`: `src/app/(dashboard)/dashboard/page.js`.
- Endpoint editor: `dashboard/endpoint/page.js` and `EndpointPageClient.js`.
- Endpoint rows and API-key controls: `dashboard/endpoint/components/EndpointRow.js`, `KeyAccessControls.js`, `KeyLimitFields.js`, `KeyLimitStatus.js`, `keyAccessDraft.js`.
- Endpoint constants/ping/status/warnings: `endpointConstants.js`, `endpointPing.js`, `SecurityWarning.js`, `StatusAlert.js`.
- Main API routes: `src/app/api/keys/`, `src/app/api/settings/`, `src/app/api/health/`, `src/app/api/init/`.

### Providers and connections

- Provider list: `/dashboard/providers` -> `dashboard/providers/page.js`.
- New provider/connection: `/dashboard/providers/new` -> `providers/new/page.js`.
- Provider detail: `/dashboard/providers/[id]` -> `providers/[id]/page.js`.
- List/detail UI: `providers/components/ConnectionsCard.js`, `ModelsCard.js`, `AddCompatibleModal.js`, `WebLoginButton.js`, `ModelAvailabilityBadge.js`; detail modals include `AddApiKeyModal.js`, `AddCustomModelModal.js`, `AutoPingScheduleModal.js`, `BulkImportCodexModal.js`, `BulkImportGrokCliModal.js`, `EditCompatibleNodeModal.js`.
- Provider model sections: `CompatibleModelsSection.js`, `PassthroughModelsSection.js`, `ModelRow.js`, `CustomConfigCard.js`.
- Provider APIs: `src/app/api/providers/**`, `src/app/api/provider-nodes/**`, `src/app/api/models/**`, `src/app/api/oauth/**`.
- To add a real upstream provider, normally change `open-sse/providers/registry/{id}.js`, `open-sse/config/providerModels.js`, and only add an executor if the upstream is not OpenAI-compatible. Follow `open-sse/AGENTS.md`; regenerate generated registry imports instead of hand-editing them.

### Combos and fallback

- `/dashboard/combos`: `dashboard/combos/page.js`, shared form UI in `src/shared/components/ComboFormModal.js` and combo-related helpers.
- Combo API: `src/app/api/combos/route.js`, `combos/[id]/route.js`, `combos/presets/route.js`.
- Runtime combo expansion/fallback: `src/sse/services/combo.js`, `open-sse/services/combo.js`, `open-sse/services/accountFallback.js`, and the chat handler loop.
- Default combo definitions: `src/lib/comboPresets.js`.

### Usage, quota, logs, and topology

- `/dashboard/usage`: `dashboard/usage/page.js` plus `usage/components/`.
- Usage cards/charts/tables: `OverviewCards.js`, `UsageChart.js`, `ProviderBarChart.js`, `TopModelsChart.js`, `UsageTable.js`, `ProviderTopology.js`, `RequestDetailsTab.js`.
- Limits and credential controls: `usage/components/ProviderLimits/`.
- `/dashboard/quota` reuses quota/limit-oriented usage components.
- Usage APIs: `src/app/api/usage/stats/`, `chart/`, `history/`, `logs/`, `request-details/`, `request-logs/`, `providers/`, `stream/`, `keys/`, and `usage/[connectionId]/`.
- Durable usage/request details: `src/lib/db/repos/usageRepo.js`, `requestDetailsRepo.js`, `src/lib/usageDb.js`, and `src/app/api/usage/usageQuery.js`.
- Do not store secrets or full sensitive request content merely to make a usage screen easier to implement.

### Token saver / RTK

- `/dashboard/token-saver`: `dashboard/token-saver/page.js` and `TokenSaverClient.js`.
- Runtime token saver: `open-sse/rtk/`; inspect its `index.js`, filters, `headroom.js`, and related system injectors before modifying behavior.
- RTK is fail-open: errors must leave the original request untouched and must not be thrown out of the compression hook. Error tool results (`is_error` / `status: "error"`) must remain intact.

### Translator workbench

- `/dashboard/translator`: `dashboard/translator/page.js`.
- Translator API routes: `src/app/api/translator/load/`, `save/`, `send/`, `translate/`, `console-logs/`, and `console-logs/stream/`.
- Core translation registry: `open-sse/translator/index.js`; request/response translators live under `open-sse/translator/request/` and `response/`; shared parsing belongs in `concerns/` and format constants/schema.
- The normal bridge pivots through OpenAI. Add a direct `source:target` translator for fragile thinking blocks, tool IDs, images, `is_error`, or binary-specific formats. A translator file is inert until imported by `open-sse/translator/index.js`.

### CLI tools and configuration generators

- `/dashboard/cli-tools`: `dashboard/cli-tools/CLIToolsPageClient.js` and `components/`.
- Tool detail: `dashboard/cli-tools/[toolId]/ToolDetailClient.js`.
- Tool cards/presets/config: `ClaudeToolCard.js`, `CodexToolCard.js`, `Cursor`-style generic cards, `OpenCodeToolCard.js`, `OpenClawToolCard.js`, `CopilotToolCard.js`, `ClineToolCard.js`, `AntigravityToolCard.js`, `HermesToolCard.js`, `KiloToolCard.js`, `DroidToolCard.js`, `GrokBuildToolCard.js`, `DefaultToolCard.js`, `cliEndpointPresets.js`, `cliEndpointMatch.js`, `codexConfig.js`.
- Tool setup APIs: `src/app/api/cli-tools/**`; shared API-key resolution is `resolveApiKey.js`.
- Launcher implementation is separate in `cli/`; do not put server dashboard configuration logic in the npm launcher unless it must run outside the server.

### Basic chat

- `/dashboard/basic-chat`: `basic-chat/page.js` and `BasicChatPageClient.js`.
- It uses provider/model discovery and chat APIs; preserve the same API-key and model alias behavior as the public gateway.
- Chat gateway routes: `src/app/api/v1/chat/completions/route.js`, `messages/route.js`, `responses/route.js`, and the app-side `src/sse/handlers/chat.js`.

### Media providers

- List/detail routes: `/dashboard/media-providers/[kind]` and `/dashboard/media-providers/[kind]/[id]`.
- Pages: `media-providers/[kind]/page.js`, `[kind]/[id]/page.js`; examples in `components/EmbeddingExampleCard.js`, `TtsExampleCard.js`, `SttExampleCard.js`, `GenericExampleCard.js`.
- Backend cores: `open-sse/handlers/embeddingsCore.js`, `imageGenerationCore.js`, `ttsCore.js`, `sttCore.js`, `videoCore.js`, and their provider subdirectories.
- Public API routes: `src/app/api/v1/embeddings/`, `audio/`, `images/`, `videos/`, `web/`, plus provider-specific voice/model routes under `src/app/api/media-providers/`.

### Proxy pools, tunnels, MITM, and PXPipe

- Proxy pools: `/dashboard/proxy-pools` -> page; API `src/app/api/proxy-pools/**`; persistence `src/lib/db/repos/proxyPoolsRepo.js`.
- MITM: `/dashboard/mitm` -> `MitmPageClient.js`; server routes under `src/app/api/cli-tools/*mitm*`; runtime helpers in `src/mitm/` and `src/lib/mitmAliasCache.js`.
- PXPipe: `/dashboard/pxpipe` -> `PxpipeClient.js`; API `src/app/api/pxpipe/**`; runtime `src/lib/pxpipe/`.
- Tunnels: status/enable/disable/Tailscale API routes under `src/app/api/tunnel/`; implementations under `src/lib/tunnel/`.
- Headroom: dashboard/API routes under `src/app/api/headroom/`; runtime under `src/lib/headroom/`.

### Profile, settings, pricing, skills, and console

- Profile: `/dashboard/profile` -> `profile/page.js`; auth/session code in `src/lib/auth/` and `src/dashboardGuard.js`.
- Settings/pricing: `/dashboard/settings/pricing` -> `settings/pricing/page.js`; general settings APIs in `src/app/api/settings/`.
- Skills: `/dashboard/skills` -> `skills/page.js`; repository skill definitions are under root `skills/`.
- Console logs: `/dashboard/console-log` -> `console-log/ConsoleLogClient.js`; log APIs under `src/app/api/translator/console-logs/` and other runtime logging routes.

## HTTP API families

- Authentication: `src/app/api/auth/**` (password, logout, status, OIDC, SAML, reset).
- Providers and models: `/api/providers/**`, `/api/provider-nodes/**`, `/api/models/**`.
- Credentials/OAuth: `/api/oauth/**` and provider-specific import routes.
- Endpoint keys/settings: `/api/keys/**`, `/api/settings/**`.
- Combos: `/api/combos/**`.
- Usage: `/api/usage/**`.
- CLI integrations: `/api/cli-tools/**`.
- Proxy/tunnel/process services: `/api/proxy-pools/**`, `/api/tunnel/**`, `/api/pxpipe/**`, `/api/headroom/**`.
- Public gateway: `/api/v1/**` and `/api/v1beta/**`; route files delegate to `src/sse` and `open-sse` rather than implementing provider logic inline.

When adding a dashboard feature, prefer this sequence: page/client component -> existing shared UI/store -> dedicated `/api/...` route -> service/repository. Do not put database access directly in a large client component.

## Request, provider, and translation edit guide

### Change request routing or fallback

Start at `src/app/api/v1/**`, then `src/sse/handlers/chat.js`, then `open-sse/handlers/chatCore.js` and `open-sse/services/`. Keep the route adapter thin. Inspect streaming and non-streaming handlers before changing response shape.

### Add or change a provider

1. Define provider metadata in `open-sse/providers/registry/` using the template/conventions.
2. Add or update model aliases in `open-sse/config/providerModels.js`.
3. Add pricing/capabilities overrides only where needed (`open-sse/providers/pricing.js`, `capabilities.js`, or provider override modules).
4. Add a specialized executor under `open-sse/executors/` only for non-standard protocol/auth/streaming; register it in `executors/index.js`.
5. Add OAuth/import/refresh code under `src/lib/oauth/` and routes under `src/app/api/oauth/` if the provider needs it.
6. Update UI/provider details only after the backend contract works.
7. Regenerate generated registry imports and run provider baseline checks.

### Add or change translation

Use `open-sse/translator/schema/` constants and shared concerns. Register with `register(from, to, requestFn, responseFn)`, import the module from `translator/index.js`, and add request plus response tests. Never silently drop tool calls, thinking, images, usage, or error blocks.

### Change persistence

- Database driver/fallback: `src/lib/db/driver.js`.
- Paths: `src/lib/db/paths.js`.
- Schema/migrations: `src/lib/db/schema.js`, `src/lib/db/migrations/`.
- Entity repositories: `src/lib/db/repos/`.
- Compatibility import `src/lib/localDb.js` exists for old callers; new code should import `@/lib/db/index.js` or the specific repository.
- State is SQLite, not the old `db.json` design. The driver fallback is `bun:sqlite` -> `better-sqlite3` -> Node `node:sqlite` -> `sql.js`.

### Change authentication or credentials

Read `src/lib/auth/dashboardSession.js`, `loginLimiter.js`, `trustedPeer.js`, `src/proxy.js`, and the relevant OAuth provider/service before editing. Sensitive environment values include `JWT_SECRET`, `INITIAL_PASSWORD`, `API_KEY_SECRET`, and `MACHINE_ID_SALT`. Never rely on the documented default password in a deployed instance; override it.

## Build, test, and verification

From the repository root:

```bash
npm install
npm run dev                 # Next dev, configured for port 20127 by the script
npm run build               # production build
npx eslint .
npm run cli:pack            # build and pack the npm launcher
```

Tests are an independent package:

```bash
cd tests
npm install
npx vitest run
npx vitest run unit/capabilities.test.js
```

The full suite is not expected to be green on an untouched upstream checkout. Some known failures are catalogued in `tests/__baseline__/known-fails.txt`; cloud embeddings depends on a missing `cloud/` worker directory; xAI OAuth discovery can time out without a reachable endpoint; `real/` tests need credentials. Use `tests/__baseline__/verify-no-regression.mjs` and the specific verifiers under `tests/__baseline__/` to judge regressions, especially after provider/alias/OAuth changes. Do not report a raw full-suite failure as a regression without checking the baseline.

For a dashboard change, verify at minimum: the affected route loads, its API returns the expected shape, loading/error states work, and the relevant lint/build or focused test passes. For provider/translator changes, also test both streaming and non-streaming paths where applicable.

## Common pitfalls

- `open-sse/providers/registry/index.js` is generated; do not hand-edit it.
- New translators must be imported for side-effect registration.
- OpenAI pivot translation is lossy for some thinking/tool/image/error structures; use direct routes for those cases.
- Kiro EventStream, Cursor protobuf, and CommandCode NDJSON are special formats handled by executors, not generic translation.
- RTK and headroom mutate request bodies in place but must fail open.
- `custom-server.js` deliberately rejects spoofed forwarding headers except from a trusted loopback proxy.
- `src/lib/localDb.js` is a compatibility shim; do not revive the old `db.json` architecture.
- Root and `cli/` versions are independent; update the correct changelog/version surface.
- Keep heavy chart/graph libraries dynamically loaded where existing pages do so, to avoid bloating the initial dashboard bundle.
- Preserve responsive/mobile behavior and existing loading/error/notification patterns when adding pages.

## Git workflow for this fork

```bash
git fetch upstream
git switch master
git merge --ff-only upstream/master
git push origin master
git switch cnn-improvement
git rebase master
git push --force-with-lease origin cnn-improvement
```

Keep feature commits small and isolated so upstream changes can be rebased with minimal conflicts. Prefer adding a new component/service/route over repeatedly editing a large shared file when the feature boundary is independent.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
