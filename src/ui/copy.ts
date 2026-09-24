/** "Copy" buttons on code blocks. */

export function initCopyButtons(root: ParentNode = document): void {
  if (!navigator.clipboard) return;
  for (const block of root.querySelectorAll<HTMLElement>(".code-block")) {
    const code = block.querySelector("code");
    if (!code || block.querySelector(".copy-btn")) continue;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "copy-btn";
    btn.textContent = "Copy";
    btn.setAttribute("aria-label", "Copy to clipboard");
    btn.addEventListener("click", async () => {
      // Drop trailing "# comment" annotations so the copied commands run as-is.
      const text = (code.textContent ?? "")
        .split("\n")
        .map((line) => line.replace(/\s+#\s[^'"]*$/, ""))
        .join("\n")
        .trim();
      try {
        await navigator.clipboard.writeText(text);
        btn.textContent = "Copied";
        btn.classList.add("is-done");
        window.setTimeout(() => {
          btn.textContent = "Copy";
          btn.classList.remove("is-done");
        }, 1600);
      } catch {
        btn.textContent = "Select and copy";
      }
    });
    block.append(btn);
  }
}
