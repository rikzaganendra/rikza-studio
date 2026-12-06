# Rikza Studio

A responsive studio website built with semantic HTML, modern CSS, and vanilla JavaScript. Its visual language uses Apple-inspired editorial typography, quiet surfaces, generous spacing, and restrained motion. The project has no framework or runtime package dependencies.

## Run locally

From the repository root, start any static file server. For example:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

## Project structure

- HTML files at the repository root are the site pages.
- `assets/css/` contains design tokens, shared layout and components, and page-specific styles.
- `assets/js/` contains navigation, interactions, archive filters, and contact form behavior.
- `.github/workflows/deploy.yml` publishes the static site to GitHub Pages when changes are pushed to `main`.

For the design architecture, interaction hooks, deployment details, and reuse guidance, see [DOCS.md](./DOCS.md).
