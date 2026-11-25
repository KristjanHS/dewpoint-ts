// Doc-link guard: every relative Markdown link or image (`](path)`) in a
// tracked *.md file must resolve to a tracked file, or to a directory that
// holds one. External (http, https, mailto) and same-page (#...) links are
// skipped; anchors are stripped, not checked.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { posix } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const LINK = /\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;
const SKIP = /^(?:https?:|mailto:|#)/i;

function trackedFiles(): string[] {
  return execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8" })
    .split("\0")
    .filter(Boolean);
}

function resolves(target: string, tracked: Set<string>): boolean {
  if (tracked.has(target)) return true;
  const dir = target.endsWith("/") ? target : `${target}/`;
  for (const f of tracked) if (f.startsWith(dir)) return true;
  return false;
}

// Returns the link targets in `text` (from the file at repo path `from`)
// that do not resolve to anything in `tracked`.
function deadLinks(text: string, from: string, tracked: Set<string>): string[] {
  const dead: string[] = [];
  for (const m of text.matchAll(LINK)) {
    const raw = m[1];
    if (SKIP.test(raw)) continue;
    const path = decodeURI(raw.replace(/[?#].*$/, ""));
    const target = path.startsWith("/")
      ? posix.normalize(path.slice(1))
      : posix.join(posix.dirname(from), path);
    if (!resolves(target.replace(/\/$/, ""), tracked)) dead.push(raw);
  }
  return dead;
}

describe("relative links in tracked Markdown", () => {
  const files = trackedFiles();
  const tracked = new Set(files);

  it("resolve to tracked files", () => {
    const dead: string[] = [];
    for (const file of files.filter((f) => f.endsWith(".md"))) {
      const text = readFileSync(posix.join(ROOT, file), "utf8");
      for (const d of deadLinks(text, file, tracked)) dead.push(`${file}: ${d}`);
    }
    expect(dead).toEqual([]);
  });

  it("flags a planted dead link and image, and skips external ones", () => {
    const known = new Set(["README.md", "LICENSE", "docs/screenshot.png", "docs/plans/a.md"]);
    const md = [
      "[gone](docs/missing.md)",
      "![gone](docs/missing.png)",
      "[ok](LICENSE) ![ok](docs/screenshot.png) [ok](docs/plans/) [ok](docs/plans/a.md#x)",
      "[web](https://example.com/x) [mail](mailto:a@b.c) [here](#limits)",
    ].join("\n");
    expect(deadLinks(md, "README.md", known)).toEqual(["docs/missing.md", "docs/missing.png"]);
    // Relative to the linking file's directory, not the repo root.
    expect(deadLinks("[ok](a.md) ![ok](../screenshot.png) [gone](b.md)", "docs/plans/c.md", known))
      .toEqual(["b.md"]);
  });
});
