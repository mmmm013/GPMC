#!/usr/bin/env node
/**
 * NO PRIVATE DOCUMENTS IN THIS PUBLIC REPOSITORY.
 *
 * GD, 2026-12-01, on finding billing PDFs, a tax sheet, an emergency-access document and patent drafts in the
 * top folder of this public repository: "Take care of this now. We can't have all this." / "Where's the DMAIC
 * running? ... Engage it." This is the Control step: the files were removed (PR #146), and this guard fails
 * every build if one of their kind comes back.
 *
 * Fails on:
 *   1. any office or scan document (.doc, .docx, .xls, .xlsx, .pdf, .numbers, .pages, .key) outside public/,
 *      except files named in ALLOWED below;
 *   2. any Office lock file (~$...);
 *   3. any file whose name says it is private (tax, billing, invoice, password, emergency access, patent draft,
 *      invention disclosure, bank, statement, 1099, W-9);
 *   4. any text file holding an AWS access key or a signed AWS link (CLAUDE.md: MetaGrab CSVs carry AWS keys
 *      and must never enter the repo).
 */
import { readdirSync, statSync, readFileSync } from "node:fs";
import { join, relative, extname, basename } from "node:path";

const ROOT = process.cwd();
const SKIP_DIRS = new Set(["node_modules", ".next", ".git", ".vercel", ".npm-cache", "out", "build", "dist"]);
/* Public on purpose, by GD: a press release and an artist bio that are meant to be read. */
const ALLOWED = new Set([
  "public/Dreamer's Dance Press RELEASE.docx",
  "public/assets/Dreamer's Dance Press RELEASE.docx",
  "Clayton Gunn Art Catalogue As Of 28022026/Clayton Gunn Artist Bio 18062025.pdf",
]);
const DOC_EXT = new Set([".doc", ".docx", ".xls", ".xlsx", ".pdf", ".numbers", ".pages", ".key", ".rtf"]);
const PRIVATE_NAME = /(tax|billing|invoice|password|passwd|emergency.{0,12}access|patent.{0,6}draft|invention.{0,6}disclosure|\bbank|statement|1099|w-?9\b|ssn)/i;
const CODE_EXT = new Set([".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".py", ".sh", ".css"]);
const TEXT_EXT = new Set([".csv", ".tsv", ".json", ".txt", ".md", ".env", ".yml", ".yaml", ".js", ".mjs", ".ts", ".tsx", ".py"]);
const AWS = new RegExp(["AKI" + "A[0-9A-Z]{16}", "X-Amz-" + "Credential="].join("|"));

const fails = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    let st;
    try { st = statSync(full); } catch { continue; }
    if (st.isDirectory()) { walk(full); continue; }
    const rel = relative(ROOT, full).split("\\").join("/");
    if (ALLOWED.has(rel)) continue;
    const ext = extname(name).toLowerCase();
    if (basename(name).startsWith("~$")) fails.push(`${rel}: an Office lock file`);
    else if (DOC_EXT.has(ext) && !rel.startsWith("public/")) fails.push(`${rel}: a private-looking document outside public/`);
    else if (PRIVATE_NAME.test(name) && !CODE_EXT.has(ext)) fails.push(`${rel}: its name says it is private`);
    if (TEXT_EXT.has(ext) && st.size < 8 * 1024 * 1024) {
      try { if (AWS.test(readFileSync(full, "utf8"))) fails.push(`${rel}: holds an AWS key or a signed AWS link`); } catch {}
    }
  }
}
walk(ROOT);

if (fails.length) {
  console.error("FAIL  no private documents in this public repository");
  for (const f of fails) console.error("  - " + f);
  console.error("Move the file somewhere private (not this repository). If it is meant to be public, put it under public/ or name it in ALLOWED with GD's yes.");
  process.exit(1);
}
console.log("PASS  no private documents in this public repository");
