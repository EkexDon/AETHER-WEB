/** Download buttons and the download page's release-dependent parts. */

import { buildCtaModel, firstLaunchHint, type CtaModel } from "../lib/download-model.ts";
import { escapeHtml, formatBytes, formatDate } from "../lib/format.ts";
import { isDesktop, OS_LABEL, type DesktopOS, type Platform } from "../lib/platform.ts";
import { archLabel, classifyAssets, formatLabel, installersFor, pickInstaller, type Installer, type ReleaseResult } from "../lib/releases.ts";
import { RELEASES_URL, REPO_URL } from "../lib/site.ts";
import { BASE } from "./env.ts";
import { loadReleaseContext, type ReleaseContext } from "./release.ts";

const DOWNLOAD_PAGE = `${BASE}download/`;

/* ── Buttons ─────────────────────────────────────────────────────── */

/**
 * The button's icon says what a click does: a download tray for a file, an
 * arrow for a page or a section, a link for "copy the link" on phones.
 */
type ButtonKind = "file" | "page" | "section" | "external" | "copy";

const ICON_PATHS: Record<ButtonKind, string> = {
  file: "M8 2.5v8m0 0 3-3m-3 3-3-3M3 13.5h10",
  page: "M3 8h10m0 0-4-4m4 4-4 4",
  section: "M8 3v10m0 0 4-4m-4 4-4-4",
  external: "M5 11 11 5m0 0H6.5M11 5v4.5",
  copy: "M6.8 9.2l2.4-2.4M7.3 4.6l.9-.9a2.7 2.7 0 0 1 3.9 3.9l-.9.9M8.7 11.4l-.9.9a2.7 2.7 0 0 1-3.9-3.9l.9-.9",
};

function setButtonKind(button: HTMLAnchorElement, kind: ButtonKind): void {
  button.dataset.kind = kind;
  const svg = button.querySelector<SVGSVGElement>(".btn-icon");
  if (!svg) return;
  svg.innerHTML = `<path d="${ICON_PATHS[kind]}" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`;
  // Arrows lead, so they follow the words; the download and link glyphs come first.
  if (kind === "file" || kind === "copy") button.prepend(svg);
  else button.append(svg);
}

function kindFor(href: string, direct: boolean): ButtonKind {
  if (direct) return "file";
  if (href.startsWith("#")) return "section";
  if (/^https?:\/\//.test(href) && !href.startsWith(location.origin)) return "external";
  return "page";
}

/** Absolute URL of the download page, for phones to send to a computer. */
function downloadPageUrl(): string {
  return new URL(DOWNLOAD_PAGE, location.href).href;
}

/**
 * Phones: the button copies the download page's link; next to it, "Email it
 * to yourself" (a mailto: with only the link, no address) and, where the
 * browser has one, the system share sheet.
 */
function applyMobile(root: HTMLElement, button: HTMLAnchorElement, label: HTMLElement, alt: HTMLElement | null, after: HTMLElement | null): void {
  const url = downloadPageUrl();
  const idle = label.textContent ?? "";
  setButtonKind(button, "copy");
  button.href = url;
  button.addEventListener("click", async (e) => {
    e.preventDefault();
    try {
      await navigator.clipboard.writeText(url);
      label.textContent = "Link copied";
      root.classList.add("is-copied");
      window.setTimeout(() => {
        label.textContent = idle;
        root.classList.remove("is-copied");
      }, 2200);
    } catch {
      if (!after) return;
      after.innerHTML = `<strong>Copy this link</strong><input class="dl-link" type="text" readonly value="${escapeHtml(url)}" aria-label="Download page link">`;
      after.hidden = false;
      after.querySelector<HTMLInputElement>("input")?.select();
    }
  });

  if (!alt) return;
  alt.hidden = false;
  alt.replaceChildren();
  const links: HTMLElement[] = [];
  const mail = document.createElement("a");
  mail.className = "link-quiet";
  mail.href = `mailto:?subject=${encodeURIComponent("AETHER-OS for my computer")}&body=${encodeURIComponent(`Download AETHER-OS on a Mac, Windows or Linux PC: ${url}`)}`;
  mail.textContent = "Email it to yourself";
  links.push(mail);
  if (typeof navigator.share === "function") {
    const share = document.createElement("button");
    share.type = "button";
    share.className = "link-quiet";
    share.textContent = "Share…";
    share.addEventListener("click", () => {
      void navigator.share({ title: "AETHER-OS", text: "Download AETHER-OS on your computer", url }).catch(() => {
        /* dismissed */
      });
    });
    links.push(share);
  }
  links.forEach((el, i) => {
    if (i > 0) {
      const dot = document.createElement("span");
      dot.setAttribute("aria-hidden", "true");
      dot.textContent = " · ";
      alt.append(dot);
    }
    alt.append(el);
  });
}

function applyCta(root: HTMLElement, model: CtaModel): void {
  root.dataset.status = model.status;
  const button = root.querySelector<HTMLAnchorElement>("[data-dl-button]");
  const label = root.querySelector<HTMLElement>("[data-dl-label]");
  const meta = root.querySelector<HTMLElement>("[data-dl-meta]");
  const alt = root.querySelector<HTMLElement>("[data-dl-alt]");
  const after = root.querySelector<HTMLElement>("[data-dl-after]");
  if (!button || !label || !meta) return;

  const onDownloadPage = location.pathname.endsWith("/download/") || location.pathname.endsWith("/download/index.html");
  label.textContent = model.label;
  meta.textContent = model.meta;

  if (model.status === "mobile") {
    applyMobile(root, button, label, alt, after);
    return;
  }
  if (onDownloadPage && model.status === "preparing") {
    // Here the useful next step is building it, a few sections down; the status above already says why.
    button.href = "#source";
    label.textContent = "Build it from source";
    meta.textContent = "Rust and Node.js 20 or newer — the steps are below.";
    root.dataset.status = "build-source"; // no status dot: the status block above says why
    setButtonKind(button, "section");
    return;
  }
  // On the download page itself, "go to the download page" means "scroll to the file list".
  button.href = !model.direct && onDownloadPage && model.href.startsWith(DOWNLOAD_PAGE) ? model.href.slice(DOWNLOAD_PAGE.length) || "#all" : model.href;
  setButtonKind(button, kindFor(button.getAttribute("href") ?? "", model.direct));
  if (/^https?:/.test(button.href) && !model.direct) button.rel = "noopener";

  if (alt) {
    alt.hidden = !model.alt;
    alt.replaceChildren();
    if (model.alt) {
      const a = document.createElement("a");
      a.href = model.alt.href;
      a.textContent = model.alt.label;
      a.className = "link-quiet";
      alt.append(a);
    }
  }

  if (after && model.direct && model.installer) {
    const hint = firstLaunchHint(model.installer);
    const guide = `${onDownloadPage ? "" : DOWNLOAD_PAGE}#${hint.anchor}`;
    button.addEventListener("click", () => {
      after.innerHTML = `<strong>${escapeHtml(hint.title)}</strong>${escapeHtml(hint.body)} <a href="${escapeHtml(guide)}">Step by step</a>`;
      after.hidden = false;
    });
  }
}

export async function initDownloadButtons(): Promise<ReleaseContext> {
  const roots = [...document.querySelectorAll<HTMLElement>("[data-download]")];
  const ctx = await loadReleaseContext();
  const model = buildCtaModel({ result: ctx.result, platform: ctx.platform, downloadPage: DOWNLOAD_PAGE });
  roots.forEach((root) => applyCta(root, model));
  return ctx;
}

/* ── Download page ───────────────────────────────────────────────── */

function statusHtml(result: ReleaseResult): { state: string; html: string } {
  switch (result.status) {
    case "ok": {
      const r = result.release;
      const date = formatDate(r.publishedAt);
      return {
        state: "ready",
        html: `<p class="status-line"><span class="status-dot" aria-hidden="true"></span><span>Version ${escapeHtml(r.version)}${date ? ` · released ${escapeHtml(date)}` : ""}</span></p>
          <p>Installers for macOS, Windows and Linux, built by GitHub Actions from the tagged source. ${
            r.htmlUrl ? `<a href="${escapeHtml(r.htmlUrl)}" rel="noopener">Release notes on GitHub</a>` : ""
          }</p>`,
      };
    }
    case "none":
      return {
        state: "preparing",
        html: `<p class="status-line"><span class="status-dot" aria-hidden="true"></span><span>The first public build is being prepared.</span></p>
          <p>No installer is published yet. The source is public today, so you can build AETHER-OS yourself in a few minutes — this page switches to the installers automatically once the first release is out.</p>
          <div class="status-actions">
            <a class="btn btn-quiet btn-sm" href="#source">Build from source</a>
            <a class="btn btn-quiet btn-sm" href="${RELEASES_URL}" rel="noopener">Watch releases on GitHub</a>
          </div>`,
      };
    default: {
      const why =
        result.status === "rate-limited"
          ? "GitHub's API rate limit for your network was reached."
          : result.status === "offline"
            ? "You seem to be offline."
            : "GitHub could not be reached just now.";
      return {
        state: "unreachable",
        html: `<p class="status-line"><span class="status-dot" aria-hidden="true"></span><span>${escapeHtml(why)}</span></p>
          <p>The latest installers are always on the <a href="${RELEASES_URL}/latest" rel="noopener">GitHub releases page</a>. The steps below apply either way.</p>`,
      };
    }
  }
}

const PLANNED: Record<DesktopOS, string[]> = {
  macos: ["Disk image (.dmg) · Apple Silicon + Intel"],
  windows: ["Installer (.exe) · x64", "MSI package (.msi) · x64"],
  linux: ["AppImage · x64", "Debian / Ubuntu (.deb) · x64", "Fedora / RHEL / openSUSE (.rpm) · x64"],
};

const OS_META: Record<DesktopOS, string> = {
  macos: "macOS 12+",
  windows: "Windows 10 / 11",
  linux: "x86_64",
};

function assetRow(installer: Installer, recommended: boolean): string {
  const arch = archLabel(installer);
  const kind = `${formatLabel(installer.format)}${arch ? ` · ${arch}` : ""}`;
  const size = formatBytes(installer.size);
  const digest = installer.digest ? `<span class="asset-digest" title="SHA-256">SHA-256 ${escapeHtml(installer.digest.replace(/^sha256:/, ""))}</span>` : "";
  return `<li class="asset-row${recommended ? " is-recommended" : ""}">
      <div class="asset-main">
        <span class="asset-kind">${escapeHtml(kind)}${recommended ? ' <span class="badge badge-accent">Recommended</span>' : ""}</span>
        <span class="asset-name">${escapeHtml(installer.name)}</span>
      </div>
      <div class="asset-side">
        ${size ? `<span class="asset-size">${escapeHtml(size)}</span>` : ""}
        <a class="btn ${recommended ? "btn-primary" : "btn-quiet"} btn-sm" href="${escapeHtml(installer.url)}" aria-label="Download ${escapeHtml(installer.name)}">Download</a>
      </div>
      ${digest}
    </li>`;
}

function assetTableHtml(result: ReleaseResult, platform: Platform): string {
  const order: DesktopOS[] = ["macos", "windows", "linux"];
  if (isDesktop(platform.os)) order.sort((a, b) => (a === platform.os ? -1 : b === platform.os ? 1 : 0));

  if (result.status === "ok") {
    const { installers, checksums } = classifyAssets(result.release.assets);
    const primary = pickInstaller(installers, platform).primary;
    const groups = order
      .map((os) => {
        const list = installersFor(installers, os);
        const rows = list.length
          ? list.map((i) => assetRow(i, i === primary)).join("")
          : `<li class="asset-row"><div class="asset-main"><span class="asset-kind">No ${OS_LABEL[os]} build in this release</span></div></li>`;
        return `<div class="asset-group" id="files-${os}">
          <div class="asset-group-head"><h3 class="h-small">${OS_LABEL[os]}</h3><span class="os-guide-meta">${OS_META[os]}</span></div>
          <ul class="asset-rows">${rows}</ul>
        </div>`;
      })
      .join("");
    const sums = checksums
      ? `<p class="fine">Checksums for every file: <a href="${escapeHtml(checksums.url)}">${escapeHtml(checksums.name)}</a> — see <a href="#verify">Verify the download</a>.</p>`
      : "";
    const other = result.release.htmlUrl ? `<p class="fine">Everything attached to the release, including updater archives, is on <a href="${escapeHtml(result.release.htmlUrl)}" rel="noopener">GitHub</a>.</p>` : "";
    return groups + sums + other;
  }

  if (result.status === "none") {
    const groups = order
      .map(
        (os) => `<div class="asset-group" id="files-${os}">
          <div class="asset-group-head"><h3 class="h-small">${OS_LABEL[os]}</h3><span class="os-guide-meta">${OS_META[os]}</span></div>
          <ul class="asset-rows">${PLANNED[os]
            .map((label) => `<li class="asset-row"><div class="asset-main"><span class="asset-kind">${escapeHtml(label)}</span></div><div class="asset-side"><span class="asset-pending">Not published yet</span></div></li>`)
            .join("")}</ul>
        </div>`,
      )
      .join("");
    return `<p class="fine">The release workflow builds these for every tagged version. Until the first one is published, <a href="#source">build from source</a>.</p>${groups}`;
  }

  return `<p class="fine">The file list could not be loaded. Every installer is on the <a href="${RELEASES_URL}/latest" rel="noopener">latest release on GitHub</a>; the source is at <a href="${REPO_URL}" rel="noopener">${REPO_URL.replace("https://", "")}</a>.</p>`;
}

function recommendLabel(platform: Platform): string {
  if (platform.mobile || !isDesktop(platform.os)) return "AETHER-OS runs on desktops";
  if (platform.os === "macos") {
    if (platform.arch === "arm64") return "Recommended for your Mac (Apple Silicon)";
    if (platform.arch === "x64") return "Recommended for your Mac (Intel)";
    return "Recommended for your Mac";
  }
  return `Recommended for ${OS_LABEL[platform.os]}`;
}

function highlightGuide(platform: Platform): void {
  if (!isDesktop(platform.os)) return;
  const article = document.getElementById(platform.os);
  if (!article) return;
  article.classList.add("is-yours");
  const head = article.querySelector(".os-guide-head");
  if (head && !head.querySelector(".yours-badge")) {
    const badge = document.createElement("span");
    badge.className = "badge badge-accent yours-badge";
    badge.textContent = "Your system";
    head.append(badge);
  }
}

export async function initDownloadPage(): Promise<void> {
  const ctx = await initDownloadButtons();
  const status = document.querySelector<HTMLElement>("[data-release-status]");
  if (status) {
    const s = statusHtml(ctx.result);
    status.dataset.state = s.state;
    status.innerHTML = s.html;
  }
  const table = document.querySelector<HTMLElement>("[data-asset-table]");
  if (table) table.innerHTML = assetTableHtml(ctx.result, ctx.platform);
  const forLabel = document.querySelector<HTMLElement>("[data-recommend-for]");
  if (forLabel) {
    const model = buildCtaModel({ result: ctx.result, platform: ctx.platform, downloadPage: DOWNLOAD_PAGE });
    forLabel.textContent = model.status === "no-build" ? "No installer for this computer yet" : recommendLabel(ctx.platform);
  }
  highlightGuide(ctx.platform);
}
