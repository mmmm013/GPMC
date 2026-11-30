#!/usr/bin/env node
/**
 * LAW — ONE SLUG NAME PER DYNAMIC PATH POSITION.
 *
 * Next allows exactly one dynamic segment NAME at a given position. Two folders
 * that name the same position differently -- app/t/[token] beside app/t/[shop] --
 * do not break the page that added them. They break EVERY page in the app, with
 * "You cannot use different slug names for the same dynamic path", at request
 * time. Not at build time. The build goes green and the store goes dark.
 *
 * 2026-11-23: that is exactly what happened. All 111 law guards passed, the
 * deployment went READY, and www.k-kut.com answered 500 on /buy and on every
 * other route until it was found by hand.
 *
 * The law it broke is "the store is never shut." This guard is cheap, static, and
 * runs before the build, which is where it should have been all along.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = "app";
const problems = [];

console.log("");
console.log("".padEnd(72, "─"));
console.log("LAW — ONE SLUG NAME PER DYNAMIC PATH POSITION");
console.log("".padEnd(72, "─"));
console.log("");

/* A route group -- (marketing) -- is not a path position, and a parallel route -- @modal --
   has its own tree. Both are transparent to the URL, so they are walked, never compared. */
const isGroup = (n) => n.startsWith("(") && n.endsWith(")");
const isParallel = (n) => n.startsWith("@");
const isDynamic = (n) => n.startsWith("[") && n.endsWith("]");
/* [id], [...slug] and [[...slug]] all claim the same position. The brackets and dots
   are syntax; the NAME is what Next compares. */
const slugName = (n) => n.replace(/^\[+\.{0,3}/, "").replace(/\]+$/, "");

let positions = 0;
const walk = (dir) => {
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  const dirs = entries.filter((e) => e.isDirectory()).map((e) => e.name);

  const dynamic = dirs.filter(isDynamic);
  if (dynamic.length) {
    positions += 1;
    const names = [...new Set(dynamic.map(slugName))];
    if (names.length > 1) {
      problems.push(
        `${dir} names one position ${names.length} different ways: ${dynamic.join(", ")}\n` +
        `     Next will refuse EVERY request in the app, not just these routes.\n` +
        `     Pick one name and have the page ask what the value is.`
      );
    }
  }

  for (const d of dirs) {
    if (d === "node_modules") continue;
    walk(path.join(dir, d));
  }
};

if (!fs.existsSync(ROOT)) {
  console.log(`FAIL  there is no ${ROOT}/ to check. A guard that checks nothing is worse than none.`);
  process.exit(1);
}
walk(ROOT);

console.log(`  dynamic path positions checked ... ${positions}`);
console.log(`  positions named more than one way  ${problems.length}`);
console.log("");

if (problems.length) {
  console.log("FAIL");
  for (const p of problems) console.log(`  - ${p}`);
  console.log("");
  process.exit(1);
}
console.log("PASS  every dynamic path position is named exactly one way.");
console.log("");
