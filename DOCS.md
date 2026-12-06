# Rikza Studio — Design and Engineering Guide

Rikza Studio is a dependency-free website built with HTML, CSS, and browser-native JavaScript. Its design system is Apple-inspired: editorial type, restrained color, soft surfaces, considered transitions, and direct interaction feedback.

## Architecture

The site is static and can be served from the repository root. Shared markup and assets use relative paths so the pages also work when hosted beneath a repository subpath.

- Root-level HTML files provide the page structure and content.
- `assets/css/tokens.css` defines design values and theme colors.
- `assets/css/layout.css` defines container scales, grids, and shared layout primitives.
- `assets/css/components.css` contains reusable interface components.
- `assets/css/pages.css` contains page-specific compositions.
- `assets/js/` contains separate, progressively initialized browser modules.

## Design tokens and themes

`tokens.css` is the source of truth for typography, colors, spacing, radii, motion, and stacking order.

- **Typography:** Plus Jakarta Sans is used for both display and body text.
- **Light sections:** white canvas, light gray surfaces and controls, dark primary text.
- **Dark sections:** black canvas, charcoal surfaces and controls, near-white primary text.
- **Motion:** `--ease-decelerate` (`cubic-bezier(0.16, 1, 0.3, 1)`) and `--ease-morph` (`cubic-bezier(0.4, 0, 0.2, 1)`) are the primary easing curves. Duration tokens keep transitions consistent.
- **Color and spacing:** shared custom properties define the accent blue, neutral palette, type scale, spacing scale, and standard surface radii.

Apply section themes with `data-theme="light"` or `data-theme="dark"`. Components should use the theme tokens rather than hard-coding page-specific text and surface colors.

## Layout

`layout.css` provides the site-wide container and edge-alignment system:

- Reading content uses a `980px` maximum width.
- Wide page content uses a `1260px` maximum width.
- Narrow reading content uses a `720px` maximum width.
- `--bleed-offset` aligns full-width tracks and media with the wide content while preserving a minimum `24px` viewport inset.

Use the shared `.container-reading`, `.container-wide`, and `.container-narrow` classes rather than creating isolated page widths. Full-bleed tracks should use the shared offset so their first item aligns with the content grid.

## Interaction modules

Each script checks for its own data attributes and leaves pages without its components unchanged.

- **`navigation.js`:** direct-link primary navigation with page-active states, sticky page-section navigation, the mobile curtain, and chapter-strip scrolling.
- **`interactions.js`:** carousel controls and pagination, autoplay, category pills, exclusive accordions, detail dialogs, Labs demonstrations, scroll-linked effects, sticky comparisons, configurator behavior, and reveal animations.
- **`filters.js`:** archive search and multi-select filters. Search and selected categories are reflected in the URL; category and capability tabs also restore from deep links.
- **`forms.js`:** contact brief validation, inline field errors, accessible focus handling, URL-based intake prefill, and success feedback.

Keep the existing `data-*` hooks when editing component markup. These attributes connect the static HTML to the appropriate module without requiring framework-specific markup.

## Content and media

Replace sample copy and media in the relevant page HTML. Preserve semantic heading order, meaningful link text, and descriptive alternative text for informative images. Give media explicit dimensions or an aspect ratio to avoid layout shifts.

Keep internal links and asset references relative, for example `work.html`, `assets/css/tokens.css`, and `assets/js/interactions.js`. This keeps navigation and assets valid on both a local static server and a GitHub Pages repository subpath.

## Reusing components as standalone UI kits

To package a component for reuse:

1. Copy the component’s semantic HTML and its directly related styles from `components.css` or the relevant page stylesheet.
2. Include the tokens it uses from `tokens.css`, or map those variables to the host project’s equivalent design tokens.
3. Include only the JavaScript module and `data-*` hooks required for that component.
4. Keep keyboard behavior, accessible names, reduced-motion handling, and responsive styles intact.
5. Test the extracted component independently at narrow and wide viewport sizes, including its empty and boundary states.

For a genuinely standalone kit, replace relative asset references with paths appropriate to the package and document any required tokens or hooks. The site itself has no third-party runtime dependencies.

## GitHub Pages deployment

`.github/workflows/deploy.yml` uploads the repository root and deploys it to GitHub Pages on pushes to `main`; it can also be started manually. In the repository settings, configure Pages to use GitHub Actions. The site requires no build step.

The workflow uses `actions/checkout@v4`, `actions/configure-pages@v5`, `actions/upload-pages-artifact@v3`, and `actions/deploy-pages@v4`.
