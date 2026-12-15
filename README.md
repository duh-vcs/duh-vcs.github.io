# duh-vcs.github.io

The website for [DUH](https://github.com/duh-vcs/duh), version control for
files that aren't text: **https://duh-vcs.github.io/**.

It's an [Astro Starlight](https://starlight.astro.build) site. The docs
themselves aren't here. They live in the duh repository, next to the code
they describe (`README.md`, `CONTRIBUTING.md` and `docs/`), and
`scripts/sync-docs.mjs` copies them in before every build. To change what a
page says, change it in duh.

This repo holds what's only for the website: the home page
(`src/content/docs/index.mdx`), the sidebar (`astro.config.mjs`) and the
colours (`src/styles/theme.css`).

## Working on it

With duh checked out beside this repo (`../duh`):

```bash
npm install
npm run dev       # syncs the docs, then serves the site at localhost:4321
npm run build     # syncs, builds into dist/, and fails on any broken link
```

A checkout somewhere else: `DUH_DIR=/path/to/duh npm run dev`.

A new page in duh's `docs/` shows up on the site at its path, lowercased
(`docs/guides/drafts.md` is `/guides/drafts/`), but it needs a line in the
sidebar in `astro.config.mjs`.

## Publishing

`.github/workflows/pages.yml` builds from duh's `main` and publishes on every
push here, whenever duh's docs change (duh's `.github/workflows/site.yml`
starts it, with a token kept as duh's `SITE_TOKEN` secret), once a day, and
on demand (Actions → pages → Run workflow). Pull requests are built and
link-checked, but not published.

## The logo

`scripts/draw-logo.mjs` draws it (`npm run logo`): a starfield badge, a
glass globe holding a star system seen through a fisheye lens, and a
D-shaped ring lying round the globe. It writes `src/assets/logo.svg` and
`public/favicon.svg`; change the script, not those.
