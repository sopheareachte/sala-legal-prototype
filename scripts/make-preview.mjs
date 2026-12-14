// Turns the static export (out/) into a self-contained folder (preview/) that works
// from any sub-path: moves _next/ to assets/ (some hosts reserve names starting with "_"),
// rewrites absolute /_next/ asset paths to relative ./assets/ ones, and drops the
// unused _buildManifest-style files.
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const src = "out";
const dst = "preview";
if (!existsSync(src)) throw new Error("Run `npm run build` first (no out/ folder).");
rmSync(dst, { recursive: true, force: true });
cpSync(join(src, "_next"), join(dst, "assets"), {
  recursive: true,
  filter: (p) => !/(^|[\\/])_[^\\/]*$/.test(p.slice(join(src, "_next").length)),
});

const walk = (dir) =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

for (const file of walk(dst)) {
  if (file.endsWith(".js")) {
    const s = readFileSync(file, "utf8");
    const t = s.replaceAll('"/_next/"', '"./assets/"');
    if (t !== s) writeFileSync(file, t);
  }
}

let html = readFileSync(join(src, "index.html"), "utf8");
html = html.replaceAll('"/_next/', '"./assets/').replaceAll("'/_next/", "'./assets/");
html = html.replace(
  "</title>",
  '</title><meta name="claude:search" content="Clickable prototype of a legal case management web app for a law firm in Cambodia. Browse a dashboard, cases, contracts, clients, lawyers and staff, billing, a calendar and document templates with sample data. Looks like a modern admin app with a dark blue sidebar."/>'
);
writeFileSync(join(dst, "index.html"), html);
const files = walk(dst);
console.log(`preview/ ready: ${files.length} files`);
