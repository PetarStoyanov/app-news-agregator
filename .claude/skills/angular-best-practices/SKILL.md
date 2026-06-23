---
name: angular-best-practices
description: Official Angular 22 best practices for writing components, services, signals, forms, templates, and accessible UI. Use whenever generating or modifying Angular/TypeScript frontend code in this project (the News Aggregator Angular app under src/). Wraps Angular's own AI guidance file, vendored verbatim from angular.dev.
---

# Angular 22 Best Practices (official)

**Authoritative source.** The file [`reference/angular-best-practices.md`](reference/angular-best-practices.md) is Angular's official AI-guidance file, downloaded verbatim from `https://angular.dev/assets/context/best-practices.md` (the Angular team maintains it specifically to steer AI tools toward correct, current Angular code). **Read it before writing any Angular code** and follow it as hard rules. The points below summarize and add project-specific context — if anything conflicts, the vendored file wins.

## Always follow (from the official file)
- **TypeScript:** strict typing; prefer inference when obvious; never `any` (use `unknown`).
- **Components:** standalone (default in v20+) — do **NOT** write `standalone: true`. Do **NOT** set `changeDetection: OnPush` explicitly — it is the default in v22+. Keep components small/single-responsibility. Use `input()`/`output()` functions, not decorators. Use `computed()` for derived state.
- **State:** use signals for local state; `computed()` for derived; keep transformations pure; use `set`/`update`, never `mutate`.
- **Templates:** native control flow `@if`/`@for`/`@switch` (not `*ngIf`/`*ngFor`/`*ngSwitch`); `@for` must have `track`. Use `class`/`style` bindings, **not** `ngClass`/`ngStyle`. Put host bindings in the `host` object, **not** `@HostBinding`/`@HostListener`. Don't assume globals like `new Date()` in templates.
- **Services:** single responsibility; singleton via `providedIn: 'root'`; prefer the `@Service` decorator for new singleton services (v22+); use `inject()` instead of constructor injection.
- **Forms:** prefer Signal Forms (`@angular/forms/signals`, stable in v22+). If not using them, use Reactive forms (never template-driven).
- **Images:** `NgOptimizedImage` for static images.
- **Accessibility (non-negotiable):** must pass AXE checks; meet WCAG AA (focus management, color contrast, ARIA).

## Version-safety fallback
We are on Angular 22, so the v22+ APIs above apply. If a bleeding-edge API (`@Service`, Signal Forms) turns out not to be available in the installed packages, fall back to the stable equivalent (`@Injectable({ providedIn: 'root' })`, Reactive Forms) rather than guessing — and note it.

## Project conventions (News Aggregator)
- Match existing scaffold style: single quotes, 2-space indent, 100-char print width, strict TS.
- HTTP: use `HttpClient` via a typed service layer; keep components thin. Attach the JWT through an `HttpInterceptor` (`withInterceptors`) — never read secrets in components.
- Performance with hundreds of articles: `@for` with `track`, pagination/virtualization, signals + `computed` for filtered views.
- Show loading indicators during fetches; render API errors gracefully (no uncaught failures).
- Responsive layout (desktop + mobile). Feature routes are lazy-loaded.
- Tests: Vitest (already configured via `@angular/build:unit-test`); cover services, guards, interceptors, and key component logic.

## Workflow
1. Read [`reference/angular-best-practices.md`](reference/angular-best-practices.md).
2. Confirm the API contract you're integrating against.
3. Build typed service → component(s) → styles; add specs.
4. Verify with `npm test` and `npm run build` before reporting done.
