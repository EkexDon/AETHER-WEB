# AETHER-OS website

The product site for [AETHER-OS](https://github.com/EkexDon/AETHER-OS): a landing page with films of the app and parts to try, a download page that picks the right installer for each visitor and explains how to open the not-yet-notarized builds the first time, and a changelog.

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

- **Two grounds:** paper (`#F8F8F6`) and anthracite (`#0D0D0F`) take turns, block by block. No gradients, no glass, no glow, no shadows.
- **One accent:** slate blue, for links, the focus ring and the answers in the parts to try.
- **Type:** Inter with its optical sizes, set tight in large sizes; Geist Mono for files and commands.
- **Structure:** lines of one pixel and space. Corners have a radius of 6 px.
- **Films carry the page.** They show the real interface. A film loads when it comes near, plays while it is well in view, rests on its last picture and always has a Pause button. With reduced motion or data saving switched on, nothing moves by itself.
- **Things to try** run real code: the to-do line is the app's own parser (`src/lib/quick-task.ts`), the slider compares the versions word by word (`src/build/versions.ts`).
- **Words:** say what the app does. A test refuses slogans and emoji.

Colors, type and radius are variables at the top of `src/styles/base.css`.

## How it fits together

```
index.html, download/, changelog/, 404.html   page templates
partials/*.html                               head, bar, foot
content/CHANGELOG.md                          copy of the app's changelog (rendered at build time)
src/content/data.ts                           words, pictures and films of the landing page
src/build/                                    build-time rendering (runs inside vite.config.ts)
src/lib/                                      platform detection, release lookup, installer ranking (pure, tested)
src/ui/, src/pages/                           browser behaviour per page
src/styles/                                   base, home, guide (download, changelog, 404)
public/pictures/, public/films/               pictures and films of the app, made by scripts/pictures/make.sh
public/icons/, public/og-image.png            icon and share picture (scripts/og-card.html)
```

The Vite plugin in `vite.config.ts` fills `<!--@include:…-->` partials, `<!--@fragment:…-->` blocks and `{{base}}`-style tokens in every page.

### Download logic

- `src/lib/platform.ts` — OS and CPU from `navigator.userAgentData` (with the high-entropy `architecture` hint), the user-agent string, and for Macs the WebGL renderer name ("Apple M…" vs Intel/AMD). Safari never reveals a Mac's CPU; the universal DMG makes that irrelevant.
- `src/lib/releases.ts` — asks `GET /repos/EkexDon/AETHER-OS/releases?per_page=1` (200 with `[]` while nothing is published, so first visits log no failed request), falls back to `/releases/latest` when the newest release is a pre-release, 8 s timeout, 10-minute `sessionStorage` cache, and distinguishes "no release yet", rate limit, offline and errors. Assets are matched by pattern, never by exact name: universal DMG › matching-arch DMG, setup EXE › MSI, AppImage › deb › rpm, plus `SHA256SUMS.txt` and GitHub's per-asset SHA-256 digests.
- `src/lib/download-model.ts` — turns both into the button label, link and one-line status. Every state leads somewhere: the installer, the download page, the GitHub releases page, or build-from-source. Phones and tablets never get a file: the button copies the download page's link, with "Email it to yourself" (a `mailto:` carrying only the link) and the system share sheet next to it.

## Pictures and films

Everything shows the real interface, taken from the app's browser preview with a small demo world (a student with a lecture, a thesis and an open-source project):

```sh
scripts/pictures/make.sh ../AETHER-OS pictures    # a minute
scripts/pictures/make.sh ../AETHER-OS films       # about half an hour, needs ffmpeg
```

`scripts/trailer/` makes the trailers for YouTube (4K, 60 s) and TikTok (upright, 28 s) from the same scenes. `cut.mjs` is the script of both, in beats; the picture (`stage.html`) and the music (`music.py`, made by code alone) read it, so a changed time moves both. `finish.sh` renders one, `cover.cjs` draws the picture YouTube shows before it plays. The films themselves are not in the repository.


The script copies the checkout, puts `demo-world.py` into the copy and never changes the app itself.

- `shoot.cjs` and `encode.cjs` take the still pictures. When a size changes, enter the printed numbers into `PICTURES` in `src/content/data.ts`.
- `film.cjs` plays each scene with the clock standing still between two frames, so the films are smooth on any computer. It notes where the pointer is and what matters; `render-films.cjs` moves a camera over the pictures and writes AV1 and H.264, wide (16:9) and upright for phones (4:5).
- `day-film.cjs` joins the scenes to the film at the top and prints where they start, for `CHAPTERS` in `src/content/data.ts`.

A test checks that every picture and film exists in every size.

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
3. Take the pictures and films anew when the interface changed, and compare `src/lib/quick-task.ts` with the app's `src/lib/planner/plan.ts`.
4. Links to the documentation point at the `main` branch: `DOCS_REF` in `src/lib/site.ts` (or the `DOCS_REF` build variable).
