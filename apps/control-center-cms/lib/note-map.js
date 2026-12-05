import { noteTargets, resolveNoteLinks } from "./note-links.js";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const origin = "https://github.com/shdkej/shdkej.github.io.git";
const categories = ["Communication", "Deep Knowledge", "Fundamental", "Health", "Human", "Idea", "Integration", "Meta"];
const cache = globalThis.__cmsNoteMap ??= { directory: null, value: null, checked: 0, pending: null };

function parseNote(category, file, markdown) {
  const groups = [], occurrences = new Map(), anchors = new Map();
  let currentAnchor = null, headingCount = 0, inSection = false;
  let group = { name: "도입", items: [] }, title = "", level = 0, body = [], fence = "";
  function flush() {
    const text = body.join("\n").trim();
    if (!text && level !== 4) return;
    const name = title || group.name;
    const key = "[" + [category + "/" + file, group.name, level, name].map(v => JSON.stringify(v)).join(", ") + "]";
    const count = (occurrences.get(key) || 0) + 1;
    occurrences.set(key, count);
    const id = createHash("sha256").update(key + "/" + count).digest("hex").slice(0, 24);
    group.items.push({ id, name, text });
    if (currentAnchor) currentAnchor.id = id;
  }
  const source = markdown.replace(/^\uFEFF/,"").replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, "");
  for (const line of source.split(/\r\n|[\n\r\v\f\u001c-\u001e\u0085\u2028\u2029]/)) {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (marker[1].startsWith(fence) && !marker[2].trim()) fence = "";
      body.push(line); continue;
    }
    const heading = !fence && line.match(/^ {0,3}(#{1,6})[ \t]+(.+?)\s*$/);
    if (!heading) { body.push(line); continue; }
    const depth = heading[1].length;
    headingCount++;
    if (depth <= 2) inSection = depth === 2;
    else if (inSection) group.headingCount++;
    const name = heading[2].replace(/\s+#+$/, "").trim();
    const normalized = name.normalize("NFC");
    const anchor = { id: null };
    // A duplicated title or a heading without its own memo has no exact target.
    anchors.set(normalized, anchors.has(normalized) ? null : anchor);
    if (![2, 4].includes(heading[1].length)) { body.push(line); continue; }
    flush();
    level = heading[1].length; title = name; currentAnchor = anchor; body = [];
    if (level === 2) {
      if (group.items.length || group.headingCount !== undefined) groups.push(group);
      group = { name: title, headingCount: 0, items: [] };
    }
  }
  flush();
  if (group.items.length || group.headingCount !== undefined) groups.push(group);
  return { path: category + "/" + file, name: file.slice(0, -3).replaceAll("_", " "), headingCount, groups, anchors, targets: noteTargets(source) };
}

async function updateIndex() {
  if (!cache.directory) {
    const directory = await mkdtemp(path.join(tmpdir(), "cms-note-map-"));
    await run("git", ["init", "-q", directory]);
    await run("git", ["-C", directory, "remote", "add", "origin", origin]);
    await run("git", ["-C", directory, "sparse-checkout", "set", "--no-cone", ...categories.map(c => "/content/" + c + "/*.md")]);
    cache.directory = directory;
  }
  const git = (...args) => run("git", ["-C", cache.directory, ...args], { timeout: 45000 });
  const remote = await git("ls-remote", "origin", "refs/heads/master");
  const latest = remote.stdout.split(/\s/)[0];
  if (!cache.value || cache.value.revision !== latest) {
    await git("fetch", "--quiet", "--depth=1", "--filter=blob:none", "origin", "refs/heads/master");
    await git("checkout", "-q", "--detach", "FETCH_HEAD");
    const revision = (await git("rev-parse", "HEAD")).stdout.trim();
    const entries = await Promise.all(categories.map(async category => {
      const dir = path.join(cache.directory, "content", category);
      const files = (await readdir(dir,{withFileTypes:true})).filter(f=>f.isFile() && f.name.endsWith(".md")).map(f=>f.name).sort();
      const notes = await Promise.all(files.map(async file => parseNote(category, file, await readFile(path.join(dir,file),"utf8"))));
      return { category, notes };
    }));
    resolveNoteLinks(entries.flatMap(entry => entry.notes));
    cache.value = { revision, entries };
  }
  cache.checked = Date.now();
  return cache.value;
}

export async function noteIndex() {
  if (cache.value && Date.now() - cache.checked < 60000) return cache.value;
  cache.pending ??= updateIndex().catch(error => {
    if (!cache.value) throw error;
    return { ...cache.value, stale: true };
  }).finally(() => { cache.pending = null; });
  return cache.pending;
}
