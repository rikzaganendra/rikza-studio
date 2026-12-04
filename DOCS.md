# Studio Rikza — Component Architecture & Asset Manual

A production manual for the Studio Rikza studio site: how the system is structured, how to replace media, how every interaction is wired, and what the accessibility and motion guarantees are.

---

## 1. Directory Structure

```
studio-rikza/
├── index.html            Home · Hero · Coupled carousel · Highlights · Accordion · Scrollytelling · CTA
├── work.html             Work archive · Category pill · Bento + modal · Dot-capsule gallery
├── case-study.html       Meridian case detail · Sub-nav · B/A slider · Bench · System bento · Next project
├── services.html         Compare sticky header · Comparison table · Configurator · FAQ accordion
├── about.html            Editorial bands · Value cards + modals · Tech standards
├── labs.html             Dark-mode sandbox · Tokens · Type samples · Interactive primitives · Notes
├── careers.html          Editorial + Exhaustive accordion roles · Working conditions
├── contact.html          Intake form (pill selectors + fields) · Direct email
├── 404.html              Minimal error page
├── assets/
│   ├── css/
│   │   ├── tokens.css        Surface themes, type, radii, easings
│   │   ├── layout.css        Reset, three-scale containers, grid primitives
│   │   ├── components.css    10 Apple interaction mechanics + shared primitives
│   │   └── pages.css         Page-level layouts (hero, footer, intakes, etc.)
│   └── js/
│       ├── navigation.js     Global/mobile nav + flyout + chapter strip
│       ├── interactions.js   All 10 interaction engines
│       ├── filters.js        Reusable filter engine + URL hash sync
│       └── forms.js          Intake validation
└── DOCS.md
```

---

## 2. Design Token Reference

Defined in `assets/css/tokens.css` and scoped per `<section data-theme="light|dark">`.

| Token               | Light              | Dark                     |
| ------------------- | ------------------ | ------------------------ |
| `--bg-canvas`       | `#FFFFFF`          | `#000000`                |
| `--bg-surface`      | `#F5F5F7`          | `#1D1D1F`                |
| `--bg-control`      | `#E8E8ED`          | `#2C2C2E`                |
| `--border-hairline` | `rgba(0,0,0,0.08)` | `rgba(255,255,255,0.12)` |
| `--text-primary`    | `#1D1D1F`          | `#F5F5F7`                |
| `--text-secondary`  | `#6E6E73`          | `#86868B`                |

Accents: `--accent-blue: #0071E3` · `--accent-badge: #BF4800`

Radii: `--radius-card: 24px` · `--radius-hero: 28px` · `--radius-pill: 980px`

Easings: `--ease-decelerate` `cubic-bezier(0.16, 1, 0.3, 1)` · `--ease-morph` `cubic-bezier(0.4, 0, 0.2, 1)` · `--ease-apple-nav` `cubic-bezier(0.04, 0.04, 0.12, 0.96)`

**Adding a new theme:** copy the `[data-theme="light"]` block, override only the tokens you need to change, and it works site-wide.

---

## 3. Container System

| Container            | Max Width | Use                                       |
| -------------------- | --------- | ----------------------------------------- |
| `.container-reading` | `980px`   | Editorial copy, headlines, manifestos     |
| `.container-wide`    | `1260px`  | Bento grids, comparison strips, galleries |
| `.container-narrow`  | `720px`   | Modal-adjacent or focused single-column   |

`--bleed-offset: max(22px, calc((100vw - var(--container-wide)) / 2))` is used by horizontal galleries to align the first card with the page header's left edge while letting the final card bleed past the right viewport edge. Apply as `padding-left: var(--bleed-offset)` on the scroll track.

---

## 4. Component Architecture — Data Attribute Map

Every interaction is initialized by `interactions.js` via `data-*` hooks. No page-specific JavaScript needed — if the markup exists, the engine wires itself up.

### Mechanic 1 — Global Navigation (`navigation.js`)

| Data attribute              | Behavior                                          |
| --------------------------- | ------------------------------------------------- |
| `[data-nav-global]`         | Root nav; toggles `[data-scrolled]` on scroll     |
| `[data-nav-flyout-trigger]` | Hover-intent (160ms) + click to open flyout       |
| `[data-nav-flyout]`         | Flyout curtain; animates via `max-height`         |
| `[data-nav-scrim]`          | Backdrop; clicking closes flyout                  |
| `[data-nav-toggle]`         | Two-bar morph button (`=` → `×`)                  |
| `[data-nav-curtain]`        | Full-height mobile curtain                        |
| `[data-chapter-strip]`      | Chapter icon strip; arrow auto-disables at bounds |

**Two-phase morph sequence:** open path runs `top/bottom` (0–160ms) then `transform: rotate` (160–320ms). Close path reverses via base-state transition delays.

### Mechanic 2 — Coupled Carousel (`initCoupledCarousel`)

| Data attribute           | Behavior                     |
| ------------------------ | ---------------------------- |
| `[data-carousel]`        | Root container               |
| `[data-carousel-stage]`  | Top full-bleed 100vw stage   |
| `[data-carousel-slide]`  | Individual slides            |
| `[data-carousel-thumbs]` | Synchronized thumbnail track |
| `[data-carousel-thumb]`  | Individual thumbnail button  |
| `[data-carousel-play]`   | Shared play/pause control    |

Both tracks share one `activeIndex` state via `setActive(i)`. Auto-advance 5.2s, pauses on hover, `aria-pressed` on play button.

### Mechanic 3 — Sliding Category Pill (`initCategoryPill`)

| Data attribute                        | Behavior                   |
| ------------------------------------- | -------------------------- |
| `[data-cat-bar]`                      | Container                  |
| `[data-cat-pill]`                     | Pill capsule               |
| `[data-cat-thumb]`                    | Sliding black thumb        |
| `[data-cat-tab]`                      | Individual tab button      |
| `[data-cat-grid]`                     | Grid panels swapped by tab |
| `[data-cat-prev]` / `[data-cat-next]` | Flanking arrows            |

Thumb transition: `320ms cubic-bezier(0.4, 0, 0.2, 1)` on both `transform` and `width`. Full keyboard support (Arrow keys, Home, End).

### Mechanic 4 — Multi-Dot Capsule (`initDotCapsule`)

| Data attribute                                | Behavior                     |
| --------------------------------------------- | ---------------------------- |
| `[data-gallery]`                              | Root                         |
| `[data-gallery-track]`                        | Scroll-snap track            |
| `[data-gallery-prev]` / `[data-gallery-next]` | Paddles (disabled at bounds) |
| `[data-gallery-dot]`                          | Pagination dots              |

### Mechanic 5 — Highlights + Sticky Capsule (`initHighlightsGallery`)

| Data attribute                                      | Behavior                                                |
| --------------------------------------------------- | ------------------------------------------------------- |
| `[data-highlights]`                                 | Root                                                    |
| `[data-highlights-track]`                           | Scroll track with `padding-left: var(--bleed-offset)`   |
| `[data-highlights-dot]`                             | Pagination dot; active dot morphs to 48px progress pill |
| `[data-highlights-play]`                            | Play/pause autoplay                                     |
| `[data-highlights-prev]` / `[data-highlights-next]` | Paddles                                                 |

Capsule uses `position: sticky; bottom: 24px` with `backdrop-filter: saturate(180%) blur(20px)`. Active dot fills via `--progress` custom property (updated each rAF tick).

### Mechanic 6 — Exclusive Accordion (`initExclusiveAccordion`)

| Data attribute        | Behavior                                                       |
| --------------------- | -------------------------------------------------------------- |
| `[data-xacc]`         | Root; add `data-xacc-exclusive="false"` to allow multiple open |
| `[data-xacc-row]`     | Individual row                                                 |
| `[data-xacc-trigger]` | Button; manages `aria-expanded`                                |
| `[data-xacc-panel]`   | Panel; animates `max-height` over 350ms                        |

Mutually exclusive by default; opening one closes the currently open row.

### Mechanic 7 — Bento + Detail Modal (`initDetailModal`)

| Data attribute                                                         | Behavior                                                                                                 |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `[data-detail-modal]`                                                  | Modal shell                                                                                              |
| `[data-detail-dialog]`                                                 | Focusable dialog                                                                                         |
| `[data-detail-title]` / `[data-detail-body]` / `[data-detail-eyebrow]` | Content targets                                                                                          |
| `[data-detail-trigger]`                                                | Trigger (rotates 45° when open); reads `data-detail-title`, `data-detail-content`, `data-detail-eyebrow` |
| `[data-detail-close]`                                                  | Close button                                                                                             |

Body scroll locks via `body.nav-locked`. `Escape` and scrim click both close.

### Mechanic 8 — Pinned Scrollytelling (`initScrollytelling`)

| Data attribute             | Behavior                                           |
| -------------------------- | -------------------------------------------------- |
| `[data-scrolly]`           | 250vh wrapper                                      |
| `[data-scrolly-layer]`     | Visual layer; transforms on scroll                 |
| `[data-scrolly-narrative]` | Text block; opacity/translate driven by bell-curve |

Opacity curve: `Math.max(0, 1 - Math.abs(sectionP - i))`. Passive scroll + `requestAnimationFrame`.

### Mechanic 9 — Benchmark + Device Frame (`initBenchmark`)

| Data attribute            | Behavior                                                |
| ------------------------- | ------------------------------------------------------- |
| `[data-bench]`            | Root                                                    |
| `[data-bench-select]`     | Comparison dropdown                                     |
| `[data-bench-row]`        | Bar row; `data-bench-key` for dataset targeting         |
| `[data-bench-bar]`        | Bar (animates `width` over 900ms)                       |
| `[data-bench-multiplier]` | Headline multiplier text                                |
| `[data-device-frame]`     | Simulated device; `is-live` class added on intersection |

### Mechanic 10 — Compare Sticky + Configurator (`initStickyCompare`, `initConfigurator`)

| Data attribute               | Behavior                                            |
| ---------------------------- | --------------------------------------------------- |
| `[data-compare]`             | Root; sentinel auto-inserted                        |
| `[data-compare-header]`      | Header; gets `is-stuck` when scrolled past sentinel |
| `[data-configurator]`        | Root                                                |
| `[data-config-step]`         | Step; `is-expanded` class controls disclosure       |
| `[data-config-toggle]`       | Step head; click to expand                          |
| `[data-config-summary-text]` | Live summary line                                   |

---

## 5. Filters Engine (`filters.js`)

A general-purpose filtering engine, ready to mount on any page.

### To enable on a page

```html
<script src="assets/js/filters.js" defer></script>
```

### Markup

```html
<div data-filters data-filter-key="discipline">
  <input
    data-filter-input
    type="search"
    placeholder="Search projects…"
    aria-label="Search projects"
  />
  <button
    data-filter-chip
    data-filter-chip-value="interface"
    aria-pressed="false"
  >
    Interface
  </button>
  <button data-filter-chip data-filter-chip-value="brand" aria-pressed="false">
    Brand
  </button>
  <button data-filter-clear>Clear</button>
  <p data-filter-count aria-live="polite"></p>

  <article data-filter-item data-filter-tags="interface wealth 2025">…</article>
  <article data-filter-item data-filter-tags="brand editorial 2024">…</article>

  <p data-filter-empty hidden>No items match those filters.</p>
</div>
```

### Behavior

- **Debounced text search** (180ms) matches item text or `data-filter-tags`.
- **Chips** combine with AND logic.
- **URL persistence**: `?q=search&discipline=interface,brand` — shareable filter state.
- **`rikza:filterchange` custom event** fires on the root for external listeners.
- **Graceful no-op** if `[data-filters]` is absent.

### Work archive deep links

Filters engine also enhances any `[data-work-archive]` container by syncing the active category pill with the URL hash. Add `data-work-archive` and `data-cat-tab-value="interface"` attributes; then `work.html#interface` opens the right tab.

---

## 6. Asset Replacement Guide

All media containers are `.media-frame` primitives with CSS gradients and labelled placeholders.

### To replace a placeholder with real media

```html
<!-- Placeholder -->
<div class="media-frame media-frame--16-9">
  <span class="media-label">Project · Visual</span>
</div>

<!-- Real media (image) -->
<div class="media-frame media-frame--16-9">
  <img
    src="assets/media/project.jpg"
    alt="Descriptive alt text"
    loading="lazy"
    width="1280"
    height="720"
    style="width:100%;height:100%;object-fit:cover;"
  />
</div>

<!-- Real media (video) -->
<div class="media-frame media-frame--16-9">
  <video
    src="assets/media/project.mp4"
    muted
    loop
    playsinline
    preload="metadata"
    poster="assets/media/project-poster.jpg"
    aria-label="Project motion study"
  ></video>
</div>
```

**Aspect ratio classes:** `media-frame--16-9` · `media-frame--4-3` · `media-frame--1-1` · `media-frame--21-9`

The `::after` grid overlay is defined in `layout.css`. To hide it on a specific frame, add `style="--media-placeholder-line: transparent;"` on the `.media-frame`.

### Hero artwork, feature visuals

Each page's hero (`.hero-curtain__media`, `.ent-slide__bg`) uses CSS gradients intentionally. Replace with `<img>` or `<video>` inside the same container; keep the container class to preserve radius and overflow clipping.

---

## 7. Motion & Accessibility Guarantees

### Reduced motion

- Every auto-advancing component (coupled carousel, highlights gallery, scrollytelling progress) checks `prefers-reduced-motion` before animating.
- The global override in `layout.css` collapses every `transition-duration` and `animation-duration` to `0.01ms`.
- Device-frame row reveals and pulse stop animating entirely (targeted override in `components.css`).
- Scrollytelling still responds to scroll (spatial position is essential to the pattern) but with `transition: none`.

### Keyboard

- **Flyout curtain**: `Escape` closes · focus returns to trigger.
- **Mobile curtain**: `Escape` closes · toggle retains focus.
- **Category pill**: `→ ← Home End` move focus + selection.
- **Accordion**: native `<button>` triggers; `aria-expanded` managed.
- **Detail modal**: focus moves to dialog on open, returns to trigger on close · `Escape` closes.
- **Benchmark select, configurator radios**: native controls.

### ARIA states

| Element                  | Attributes                                                                                          |
| ------------------------ | --------------------------------------------------------------------------------------------------- |
| Flyout triggers          | `aria-expanded`, `aria-controls`, `aria-haspopup`                                                   |
| Flyout / curtain / modal | `aria-hidden` toggling                                                                              |
| Play/pause buttons       | `aria-pressed` toggling                                                                             |
| Carousel slides          | `aria-hidden` per-active state                                                                      |
| Tabs (pills, dots)       | `role="tab"`, `aria-selected`, `tabindex` management                                                |
| Mobile curtain toggle    | `aria-label` and `aria-expanded` swap between open/close                                            |
| Form errors              | `aria-invalid`, `aria-describedby` linking input to error node, `aria-live="polite"` on error nodes |

### Scroll

- Every `scroll` listener is registered `{ passive: true }`.
- Every scroll handler is coalesced via `requestAnimationFrame` (`rafPassive` helper in `interactions.js`).
- No `wheel` or `touchmove` overrides. Native momentum scrolling throughout.

### Contrast

- Light theme text on white: `#1D1D1F` on `#FFFFFF` = **16.1:1**.
- Dark theme text on black: `#F5F5F7` on `#000000` = **18.7:1**.
- Accent blue `#0071E3` on white = **4.6:1** (AA for large text and UI controls).
- All interactive controls have visible focus via `:focus-visible` (2px `--accent-blue` outline, 2px offset).

---

## 8. Form Intake (`contact.html` + `forms.js`)

Three radiogroups (Service, Timeline, Investment) and three text fields (Name, Email, Brief).

- **Progressive validation**: errors surface on `blur`, and on submit for untouched fields.
- **Debounced live summary**: `#intakeSummary` updates to `"{Service} · {Timeline} · {Investment}"` on selection.
- **Live re-validation**: text fields debounce at 220ms while typing.
- **Focus management**: submit-with-errors focuses the first invalid field or radio group.
- **No network**: static site — form resets and displays a local confirmation with `aria-live="polite"`.
- **To wire a real endpoint**: replace the `form.addEventListener("submit", ...)` body in `forms.js` with a `fetch()` call to your backend, preserving the existing validation and success-message flow.

---

## 9. Browser Support

- **Modern evergreen** (Chrome 105+, Safari 15.4+, Firefox 110+, Edge 105+): full parity.
- **Safari 15.4+**: required for `@container`, `:has()`, and `backdrop-filter` without `-webkit-` prefix fallbacks everywhere.
- **No polyfills loaded.** Fallbacks exist for `backdrop-filter` via `@supports not (backdrop-filter: ...)` — falls back to solid `--nav-glass-solid`.
- **No IE11 support.** No transpilation configured.

---

## 10. Pre-Launch Checklist

- [ ] Replace every `.media-frame` placeholder with real `<img>` / `<video>` and descriptive `alt` / `aria-label`.
- [ ] Replace hero gradients in `.hero-curtain__media` and `.ent-slide__bg` with production media.
- [ ] Update `meta name="description"` per page.
- [ ] Update `<title>` per page.
- [ ] Replace the `© 2026` line in every footer with the current year.
- [ ] Update the footer contact email, address, and social links.
- [ ] Verify fonts load (Plus Jakarta Sans + JetBrains Mono).
- [ ] Run Lighthouse — all four categories should score 95+.
- [ ] Test with keyboard only: full nav reachability, `Escape` closes every overlay.
- [ ] Test with `prefers-reduced-motion: reduce` enabled: no auto-advance, no movement.
- [ ] Test with a screen reader (VoiceOver / NVDA): all tab pills, dots, and accordions announce correctly.
- [ ] Verify form validation with empty submit, invalid email, then valid submit.
- [ ] If using `filters.js`: mount it with `data-filters` markup on at least one page and confirm URL persistence.
- [ ] If wiring a real backend for `forms.js`: replace the local confirmation with a `fetch()` request.

---

## 11. Extending the System

**Add a new section:** copy an existing `.section` + `.container-*` structure. Choose `section--surface` for variety or default white. Add `data-theme="dark"` on a `<section>` wrapper to switch surfaces locally.

**Add a new mechanic:** prefer composing from existing primitives (`media-frame`, `pill-btn`, `badge`, `xacc`, `bento__card`, `detail-modal`). If a new mechanic is truly needed, keep the same discipline: `data-*` attribute hooks, passive listeners, reduced-motion branch, ARIA state management.

**Add a new page:** copy the nav + footer + script tags from any existing page. The nav is duplicated (not templated), so any structural nav change requires editing all nine files. This is intentional: no build step, no templating language, no hidden coupling.

---

_Studio Rikza · Design & code in-house · hello@studio-rikza.com_
