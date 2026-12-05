import path from "node:path";

// Extract destinations from the note body, excluding Markdown examples and embeds.
function* linkTargets(source) {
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
    for (const match of prose.matchAll(/(!?)\[\[([^\]\n]+)\]\]|(!?)\[[^\]\n]*\]\(\s*(?:<([^>]+)>|(#[^)]*?|[^\s)]+))(?:\s+["'][^)]*["'])?\s*\)/g)) {
      if (match[1] || match[3]) continue;
      const raw = (match[2]?.split("|")[0] ?? match[4] ?? match[5]).trim();
      if (!raw || /^(?:[a-z][a-z\d+.-]*:|\/\/|~|\?)/i.test(raw)) continue;
      const separator = raw.indexOf("#");
      const file = separator < 0 ? raw : raw.slice(0, separator);
      const fragment = separator < 0 ? "" : raw.slice(separator + 1);
      try {
        yield { file: decodeURIComponent(file).trim(), fragment: decodeURIComponent(fragment).trim().normalize("NFC") };
      } catch { /* Invalid URL in note. */ }
    }
  }
}

export function noteTargets(source) {
  return [...new Set(Array.from(linkTargets(source), target => target.file).filter(Boolean))];
}

const key = value => value.normalize("NFC").replace(/\.md$/i, "").replaceAll("_"," ").toLowerCase();
export function resolveNoteLinks(notes) {
  const byPath = new Map(), byName = new Map();
  for (const note of notes) {
    byPath.set(key(note.path),note.path);
    const name = key(path.posix.basename(note.path));
    byName.set(name, byName.has(name) ? null : note.path);
  }
  const byFile = new Map(notes.map(note => [note.path, note]));
  function resolveFile(note, target) {
    if (!target) return note.path;
    const relative = path.posix.join(path.posix.dirname(note.path),target);
    const root = target.replace(/^\/?(?:content\/)?/, "").replace(/\/$/, "");
    return (!target.startsWith("/") && byPath.get(key(relative))) || byPath.get(key(root)) ||
      (!root.includes("/") && byName.get(key(root)));
  }
  for (const note of notes) {
    const links = new Set();
    for (const target of note.targets) {
      const dest = resolveFile(note, target);
      if (dest && dest !== note.path) links.add(dest);
    }
    for (const group of note.groups) {
      for (const memo of group.items) {
        const destinations = new Set();
        for (const { file, fragment } of linkTargets(memo.text)) {
          if (!fragment) continue;
          const target = byFile.get(resolveFile(note, file));
          const id = target?.anchors.get(fragment)?.id;
          if (id && id !== memo.id) destinations.add(id);
        }
        memo.headingLinks = [...destinations];
      }
    }
    note.links = [...links];
    delete note.targets;
  }
  for (const note of notes) delete note.anchors;
}
