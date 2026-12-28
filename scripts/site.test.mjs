import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import { execFileSync } from "node:child_process";
import {playDate,pastStart} from "../public/js/schedule.mjs";

test("Tanggal bermain mengikuti pergantian hari, bulan, dan tahun", () => {
  assert.equal(playDate({date:"2026-12-31",start:23}),"2026-12-31");
  assert.equal(playDate({date:"2026-12-31",start:24}),"2027-01-01");
  assert.equal(playDate({date:"2028-02-28",start:25}),"2028-02-29");
});

test("Slot dini hari tetap mengikuti hari operasional kemarin", () => {
  const now = new Date(2027,0,1,0,15);
  assert(pastStart({date:"2026-12-31",start:24},now));
  assert(!pastStart({date:"2026-12-31",start:25},now));
  assert(!pastStart({date:"2027-01-01",start:9},now));
  assert(pastStart({date:"2026-12-30",start:25},now));
});

const files = new Set(readdirSync("public", { recursive: true }).map(p => p.replaceAll("\\", "/")));
const read = path => readFileSync(path, "utf8");

test("Tautan relatif dan gambar di dokumentasi", () => {
  for (const doc of ["README.md", "supabase/README.md"]) {
    for (const [, ref] of read(doc).matchAll(/\]\(([^)]+)\)/g)) {
      if (/^https?:/.test(ref)) continue;
      assert(existsSync(posix.join(posix.dirname(doc), ref)), doc + " → " + ref);
    }
  }
});

test("Entrypoints dan folder publik Vercel", () => {
  assert.equal(JSON.parse(read("vercel.json")).outputDirectory, "public");
  for (const page of ["index", "login", "admin", "supervisor", "spv"]) {
    assert(files.has(page + ".html"), page);
  }
  // This path is also stored in the game catalog.
  assert(files.has("assets/gtavi-cover.jpg"));
});

test("Referensi lokal HTML, CSS dan modul JavaScript", () => {
  for (const file of files) {
    if (!/\.(html|css|m?js)$/.test(file) || file.startsWith("vendor/")) continue;
    const source = read("public/" + file);
    const pattern = file.endsWith(".html") ? /(?:src|href)="([^"]+)"/g :
      file.endsWith(".css") ? /url\(["']?([^"')]+)["']?\)/g : /from\s+["'](\.[^"']+)["']/g;
    for (const [, ref] of source.matchAll(pattern)) {
      if (/^(?:#|[a-z]+:|\/\/)/i.test(ref)) continue;
      const path = posix.join(posix.dirname(file), ref.split(/[?#]/)[0]);
      assert(files.has(path), file + " → " + path);
    }
    if (/\.m?js$/.test(file)) execFileSync(process.execPath, ["--check", "public/" + file]);
  }
});
