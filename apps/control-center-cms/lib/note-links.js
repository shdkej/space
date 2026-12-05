import path from "node:path";

// Extract destinations from the note body, excluding Markdown examples and embeds.
export function noteTargets(source) {
  const targets = new Set();
  let fence = "";
  for (const line of source.split(/\r?\n/)) {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (marker[1].startsWith(fence) && !marker[2].trim()) fence = "";
      continue;
    }
    if (fence) continue;
    const prose = line.replace(/(`+).*?\1/g, "");
    for (const match of prose.matchAll(/(!?)\[\[([^\]\n]+)\]\]|(!?)\[[^\]\n]*\]\(\s*(?:<([^>]+)>|([^\s)]+))(?:\s+["'][^)]*["'])?\s*\)/g)) {
      if (match[1] || match[3]) continue;
      const raw = (match[2]?.split("|")[0] ?? match[4] ?? match[5]).split("#")[0].trim();
      if (!raw || /^(?:[a-z][a-z\d+.-]*:|\/\/|~|\?)/i.test(raw)) continue;
      try { targets.add(decodeURIComponent(raw)); } catch { /* Invalid URL in note. */ }
    }
  }
  return [...targets];
}

const key = value => value.normalize("NFC").replace(/\.md$/i, "").replaceAll("_"," ").toLowerCase();
export function resolveNoteLinks(notes) {
  const byPath = new Map(), byName = new Map();
  for (const note of notes) {
    byPath.set(key(note.path),note.path);
    const name = key(path.posix.basename(note.path));
    byName.set(name, byName.has(name) ? null : note.path);
  }
  for (const note of notes) {
    const links = new Set();
    for (const target of note.targets) {
      const relative = path.posix.join(path.posix.dirname(note.path),target);
      const root = target.replace(/^\/?(?:content\/)?/, "").replace(/\/$/, "");
      const dest = (!target.startsWith("/") && byPath.get(key(relative))) || byPath.get(key(root)) ||
        (!root.includes("/") && byName.get(key(root)));
      if (dest && dest !== note.path) links.add(dest);
    }
    note.links = [...links];
    delete note.targets;
  }
}
