# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [2.1.0] - 2026-12-17

### Added

- `GET /api/users` now accepts an optional `roleId` query parameter (for example `pending_review`) alongside `search`, `page` and `pageSize`; `total` reflects the filtered result. The pending-review lists in all three frontends now paginate through the filtered query instead of scanning only the first 100 users.
- `GET /api/dashboard/trend` returns the seven-day operation trend as `points` with ascending dates and per-day `success`/`failed` counts. All three templates use this contract endpoint for the dashboard chart instead of aggregating audit logs in the browser.
- Repository checks now verify the generated README API table against the contract, keep the Python and Java English message catalogs in sync, compare locale keys across the three frontends, and check permission docs and screenshots; the template packages also expose `format:check` and e2e typecheck scripts.

### Changed

- `POST /api/users/batch-role` now requires `users.assign_role`; `users.edit` alone no longer grants batch role changes.
- Validation errors from both backends now return consistent localized field-level messages in Chinese or English, including menu fields, email formats, route patterns and locale values.
- Demo accounts are only seeded in development. Set `SEED_DEMO_DATA=false` (Python) or run the Java `prod` profile to skip or remove `zhangsan`/`lisi`/`wangwu`/`zhaoliu`; only `admin` remains, with a random initial password printed once in the startup log.
- Generated Dockerfiles now use `npm ci` and pin `uv` in the Python image; the Java image entrypoint forwards signals and exits when either the backend or Nginx stops. The generator no longer copies a local `.env` into generated projects.
- Contract documentation now states that frontend types define field shapes while `docs/contract/api.md` defines semantics and constraints; generated README API tables are derived from that contract.

### Fixed

- Python and Java backends now agree on update and error behavior: duplicate username/email updates return a conflict instead of a 500, unknown roles or permission codes are rejected before writing, malformed JSON/path/query types/missing parameters map to `422`, and rate-limit or import conflicts use the normal business-error envelope and roll back later writes.
- Python enables SQLite foreign-key enforcement per connection, caps the login/register rate-limit store, preserves CORS headers on the import-in-progress `503`, and runs SMTP sends in a worker thread.
- Audit logging now records business failures; Java audit writes run after transaction commit and still record failed actions after rollback, while audit write failures are logged instead of swallowed.
- Logging out in the React and Vue templates clears the navigation cache and discards stale in-flight responses, so the next user no longer sees the previous account's menu.
- Svelte menu drag sorting now inserts before the target for same-group drops, and drag listeners are detached when the page unmounts; role and AI-preset load failures are surfaced instead of appearing empty.
- Copying a password or reset result no longer fails silently when the clipboard is unavailable, and the system settings cancel check compares the localized message.
- Frontend packages add missing formatting and e2e type checks, and the Svelte test harness has been moved out of shipped application sources.

## [2.0.7] - 2026-11-18

### Fixed

- Header dropdowns (language, theme and the account menu) no longer disturb the page scroll in the React, Vue and Svelte templates. Opening one while the page was scrolled down locked body scroll, which detached the sticky header and placed the menu off screen (the language menu appeared not to open) while the page seemed frozen; closing it then focused the trigger without `preventScroll` and scrolled back to the top. Anchored menus are now non-modal, and closing restores focus to the trigger without scrolling. Clicking outside an open menu now also reaches the element under the pointer instead of only dismissing the menu.

## [2.0.6] - 2026-11-16

### Fixed

- Data tables in the three frontend templates now expose their structure to assistive technology: `<th>` carries `scope="col"`, list tables have an accessible caption, and a table container that can actually scroll becomes keyboard-focusable when it is given a label; the role permission picker's scrolling permission list is now reachable by keyboard.
- Generated projects and the demo image now serve hashed assets with an immutable cache policy, compress text responses (including `text/javascript` and proxied JSON) with gzip, and set `X-Content-Type-Options`, `Referrer-Policy` and `Permissions-Policy`; the SPA entry HTML stays uncached.
- The frontend entry HTML declares the supported color schemes and applies the stored theme in an inline head script before the first paint, so dark mode no longer flashes white, and adds the `mobile-web-app-capable` alias.
- Loading spinners stay animated, at a slower rate, under `prefers-reduced-motion` instead of stopping completely.
- React and Vue page titles now follow the active route and language (`页面 · 站点名`), matching the Svelte template, so every page no longer shares one browser-tab title.
- Dialog and alert-dialog backdrops contain scroll gestures, so the page underneath no longer moves while a modal is open.
- A loading button is announced once through `aria-busy`; the spinner inside it is decorative instead of a second live region.
- Date picker days announce the full localized date, weekday included, and the weekday header row is no longer read twice.
- Mobile card lists on list pages use list semantics instead of generic containers.

### Changed

- The three frontends self-host Inter and Manrope (latin and latin-ext subsets) and preload the latin master, replacing the runtime `@fontsource` import and shortening the font swap on first paint. Text in other scripts (Cyrillic, Greek, Vietnamese) now uses the system fallback instead of the bundled subsets.

## [2.0.5] - 2026-11-16

### Added

- A site default language in system settings (`defaultLocale`, `zh-CN` or `en`). New visitors use it, while a manual switch still wins and persists per browser.
- Live demo links for the React, Vue and Svelte frontends (`react.hmilyld.com`, `vue.hmilyld.com`, `svelte.hmilyld.com`) and their shared `demo` account.

### Fixed

- The site default language now applies to upgraded installs whose `zh-CN` value came from the previous auto-persisted default, while a stored `en` remains an explicit choice; unsupported `defaultLocale` values now return `422`.
- Generated projects and their Docker Compose file now document the CORS allowlist needed behind a domain or HTTPS reverse proxy. Without `APP_CORS_ORIGINS` (Java) or `CORS_ORIGINS` (Python), the Java stack rejects login POST requests with `403 Invalid CORS request` because the browser's public `Origin` is not in the default localhost-only allowlist.

## [2.0.4] - 2026-11-16

### Fixed

- The Java backend no longer fails to start with `duplicate column name: hidden` when the database already has `menu_items.hidden` but Flyway has no successful `V3` record (for example a database created by the Python stack, or one with a failed `V3` entry). The startup migration adopts that state instead of replaying the migration: it baselines rather than re-running the seed, so deleted accounts and presets are not resurrected, and an Alembic database skips `V5` so custom permissions and custom-role grants are preserved.

## [2.0.3] - 2026-11-15

### Added

- Runtime Chinese/English localization across the React, Vue and Svelte frontends, including document titles, PWA metadata and localized API errors from both backends.
- Mobile drag sorting for menu cards in all three frontends.
- Pagination regression coverage for user and role lists.

### Changed

- Aligned the three frontends on the shared design tokens, spacing, typography, dialogs, sheets, tabs, selects, dropdowns, switches, checkboxes, skeletons and empty states.
- Reworked menu management so the desktop tree, compact cards and row actions have the same structure and behavior in all three frontends.
- Matched the single-image Docker demo to the generated projects and aligned field paddings, table hover states and pagination placement.

### Fixed

- Svelte user and role lists now render pagination consistently with the other frontends.
- Svelte sidebar, profile reading width and menu tree indentation no longer drift from React and Vue.
- Vue compact menu groups keep a visible drop highlight while dragging.
- CORS accepts all three local frontend origins.
- Mobile menu drag tests now use stable data attributes instead of styling classes.

## [2.0.2] - 2026-11-13

### Added

- SvelteKit 3 SPA template alongside the existing React and Vue templates.
- Shared demo image packaging all three frontends and the Java backend.

### Changed

- Synced the three frontend design primitives, docs and runtime conventions.
- Served the generated Nginx configuration from Alpine's `http.d` layout.

### Fixed

- Refreshed the Svelte lockfile for `npm ci` on Node 22.

## [2.0.0] - 2026-11-12

### Added

- Initial public release of the generator and templates.
- React and Vue frontends with shared design system, authentication and RBAC.
- FastAPI and Spring Boot backends with a shared API contract.
- Dashboard, users, roles, permissions, menus, system settings, AI models, audit logs and data management.
- PWA support and single-image Docker deployment.

[Unreleased]: https://github.com/hmilyld/fullstack-starter/compare/v2.1.0...HEAD
[2.1.0]: https://github.com/hmilyld/fullstack-starter/compare/v2.0.7...v2.1.0
[2.0.6]: https://github.com/hmilyld/fullstack-starter/compare/v2.0.5...v2.0.6
[2.0.5]: https://github.com/hmilyld/fullstack-starter/compare/v2.0.4...v2.0.5
[2.0.4]: https://github.com/hmilyld/fullstack-starter/compare/v2.0.3...v2.0.4
[2.0.3]: https://github.com/hmilyld/fullstack-starter/compare/v2.0.2...v2.0.3
[2.0.2]: https://github.com/hmilyld/fullstack-starter/compare/v2.0.0...v2.0.2
[2.0.0]: https://github.com/hmilyld/fullstack-starter/releases/tag/v2.0.0
