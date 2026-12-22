# AETHER-OS website

The product site for [AETHER-OS](https://github.com/EkexDon/AETHER-OS): a landing page that follows one day with the app, a download page that picks the right installer for each visitor and explains how to open the not-yet-notarized builds the first time, and a changelog.

Static HTML built with Vite and TypeScript — no UI framework, no CDN, no analytics. Fonts (Inter, Geist Mono) are bundled from `@fontsource-variable`; the only third-party request a visitor's browser makes is to `api.github.com` for the latest release.

## Commands

```sh
npm install
npm run dev          # http://127.0.0.1:5180, reloads when partials or content change
npm run build        # tsc --noEmit + vite build → dist/
npm run preview      # serve dist/ at http://127.0.0.1:4180
npm test             # vitest
npm run check-release             # what every platform's button offers right now (live GitHub API)
npm run check-release -- --fixture
npm run sync-changelog            # copy CHANGELOG.md from ../AETHER/AETHER-OS
```

Node 22.18 or newer (the scripts in `scripts/` run as TypeScript directly).

### Previewing download states (dev only)

The release lookup has query flags in `npm run dev` — production builds ignore them:

| URL | Shows |
| --- | --- |
| `/?release=fixture`, `/download/?release=fixture` | a populated v0.2.0 release with exactly the assets the release workflow attaches (universal DMG, x64 setup EXE and MSI, AppImage, deb, rpm, `SHA256SUMS.txt`; placeholder sizes and digests) |
| `?release=fixture-split` | the same with per-architecture DMGs instead of a universal one (Intel / Apple Silicon logic) |
| `?release=none` | "There is no installer yet" (the real state until the first release) |
| `?release=ratelimit`, `?release=offline`, `?release=error` | the GitHub fallbacks |
| `?os=windows&arch=x64`, `?os=linux`, `?os=macos&arch=unknown`, `?os=ios`, `?os=android` | another visitor's platform (phones get "Copy the download link", "Email it to yourself" and the share sheet) |

`npm run preview` behaves like GitHub Pages: unknown paths get `404.html` with status 404, `/download` redirects to `/download/`.

## How it looks, and why

- **Two grounds:** paper (`#F8F8F6`) and, for the evening, anthracite (`#0D0D0F`). No gradients, no glass, no glow, no shadows.
- **One accent:** slate blue, used for the hours, the focus ring and links under the pointer.
- **Type:** Inter with its optical sizes, set tight in large sizes; Geist Mono only for commands.
- **Structure:** lines of one pixel and space. Corners have a radius of 6 px.
- **The page is a day.** Each hour shows one real view of the app; the hour stays beside its picture while you read, and at 20:00 the page turns dark.
- **Words:** say what the app does. A test refuses slogans and emoji.

Colors, type and radius are variables at the top of `src/styles/base.css`.

## How it fits together

```
index.html, download/, changelog/, 404.html   page templates
partials/*.html                               head, bar, foot
content/CHANGELOG.md                          copy of the app's changelog (rendered at build time)
src/content/data.ts                           the hours, the places and the pictures of the landing page
src/build/                                    build-time rendering (runs inside vite.config.ts)
src/lib/                                      platform detection, release lookup, installer ranking (pure, tested)
src/ui/, src/pages/                           browser behaviour per page
src/styles/                                   base, home, guide (download, changelog, 404)
public/pictures/                              pictures of the app, made by scripts/pictures/make.sh
public/icons/, public/og-image.png            icon and share picture (scripts/og-card.html)
```

The Vite plugin in `vite.config.ts` fills `<!--@include:…-->` partials, `<!--@fragment:…-->` blocks and `{{base}}`-style tokens in every page.

### Download logic

- `src/lib/platform.ts` — OS and CPU from `navigator.userAgentData` (with the high-entropy `architecture` hint), the user-agent string, and for Macs the WebGL renderer name ("Apple M…" vs Intel/AMD). Safari never reveals a Mac's CPU; the universal DMG makes that irrelevant.
- `src/lib/releases.ts` — asks `GET /repos/EkexDon/AETHER-OS/releases?per_page=1` (200 with `[]` while nothing is published, so first visits log no failed request), falls back to `/releases/latest` when the newest release is a pre-release, 8 s timeout, 10-minute `sessionStorage` cache, and distinguishes "no release yet", rate limit, offline and errors. Assets are matched by pattern, never by exact name: universal DMG › matching-arch DMG, setup EXE › MSI, AppImage › deb › rpm, plus `SHA256SUMS.txt` and GitHub's per-asset SHA-256 digests.
- `src/lib/download-model.ts` — turns both into the button label, link and one-line status. Every state leads somewhere: the installer, the download page, the GitHub releases page, or build-from-source. Phones and tablets never get a file: the button copies the download page's link, with "Email it to yourself" (a `mailto:` carrying only the link) and the system share sheet next to it.

## Pictures

Every picture shows the real interface, taken from the app's browser preview with a small demo world (a student with a lecture, a thesis and an open-source project):

```sh
scripts/pictures/make.sh ../AETHER-OS    # about a minute; the checkout needs `npm ci`
```

It copies the checkout, puts `scripts/pictures/demo-world.py` into the copy, takes each view twice as sharp as the screen, once wide and once narrow for phones, and writes `public/pictures/*.webp`. When a size changes, enter the printed numbers into `PICTURES` in `src/content/data.ts`; a test checks that every file exists.

## Deploying

### GitHub Pages (included)

`.github/workflows/pages.yml` type-checks, tests, builds and deploys on every push to `main`. Enable it once in the repository's **Settings → Pages → Source: GitHub Actions**. The workflow passes the Pages URL and base path to the build, so a project site (`https://<user>.github.io/AETHER-WEB/`) and a custom domain both work without code changes.

For a custom domain, add `public/CNAME` containing the domain and set it in the Pages settings.

### Any static host

```sh
SITE_BASE=/ SITE_URL=https://aether-os.example/ npm run build   # upload dist/
```

| Variable | Default | Meaning |
| --- | --- | --- |
| `SITE_BASE` | `/` | path the site is served from, e.g. `/AETHER-WEB/` |
| `SITE_URL` | `https://ekexdon.github.io` + `SITE_BASE` | absolute URL of that path, for canonical links, Open Graph and `sitemap.xml` |
| `DOCS_REF` | `main` | git ref of the AETHER-OS repository that documentation links point at (e.g. `v0.2.0` to pin them to a release tag) |

## Keeping it true

When AETHER-OS changes:

1. `npm run sync-changelog` and raise `APP_VERSION` in `src/lib/site.ts`.
2. Check the sentences in `src/content/data.ts` and `index.html` against the app, and the steps in `download/index.html` against `docs/INSTALL.md`.
3. Take the pictures anew when the interface changed.
4. Links to the documentation point at the `main` branch: `DOCS_REF` in `src/lib/site.ts` (or the `DOCS_REF` build variable).
