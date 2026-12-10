// stores.raw.json -> ../site/data/stores.json + ../site/img/*.webp
// 같은 계정 댓글은 하나로 합치고, 사진은 카드용(480w)·상세용(1080w) webp로 줄인다.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire("/tmp/sam-tmp/claude-1000/s/247736785104/scratchpad/imgtool/");
const sharp = require("sharp");

const HERE = path.dirname(new URL(import.meta.url).pathname);
const SITE = path.join(HERE, "..", "site");
const IMG_SRC = "/home/sam/workspace/outputs/managed/2026-12-10/local-threads-issueha2-replies-notion/images";
const raw = JSON.parse(fs.readFileSync(path.join(HERE, "stores.raw.json"), "utf8"));
const MAX_GALLERY = 4;

fs.mkdirSync(path.join(SITE, "img"), { recursive: true });
fs.mkdirSync(path.join(SITE, "data"), { recursive: true });
const srcFiles = fs.readdirSync(IMG_SRC);

const byHandle = new Map();
for (const s of raw.stores) {
  const imgs = srcFiles.filter((f) => f.startsWith(String(s.src_index).padStart(4, "0") + "_")).sort();
  const cur = byHandle.get(s.handle);
  const post = { url: s.url, text: s.text, likes: s.likes, date: s.date, imgs };
  if (!cur) byHandle.set(s.handle, { handle: s.handle, cat: s.cat, posts: [post], video: s.video });
  else { cur.posts.push(post); cur.video ||= s.video; }
}

const out = [];
let n = 0;
for (const st of byHandle.values()) {
  st.posts.sort((a, b) => b.likes - a.likes || b.text.length - a.text.length);
  const main = st.posts[0];
  const texts = [];
  for (const p of st.posts) if (p.text && !texts.some((t) => t.includes(p.text))) texts.push(p.text);
  const srcImgs = st.posts.flatMap((p) => p.imgs).slice(0, MAX_GALLERY);
  const id = st.handle.replace(/[^a-z0-9_]/gi, "_");
  const imgs = [];
  for (const [i, f] of srcImgs.entries()) {
    const full = `img/${id}-${i}.webp`;
    const abs = path.join(SITE, full);
    if (!fs.existsSync(abs)) await sharp(path.join(IMG_SRC, f)).rotate().resize({ width: 900, withoutEnlargement: true }).webp({ quality: 68 }).toFile(abs);
    imgs.push(full);
  }
  let thumb = null;
  if (srcImgs.length) {
    thumb = `img/${id}-t.webp`;
    const abs = path.join(SITE, thumb);
    if (!fs.existsSync(abs)) await sharp(path.join(IMG_SRC, srcImgs[0])).rotate().resize({ width: 480, height: 360, fit: "cover", position: "attention" }).webp({ quality: 70 }).toFile(abs);
  }
  out.push({
    id, handle: st.handle, cat: st.cat,
    text: texts.join("\n\n").trim(),
    likes: Math.max(...st.posts.map((p) => p.likes)),
    date: main.date.slice(0, 10),
    posts: st.posts.map((p) => p.url),
    thumb, imgs, video: !!st.video,
  });
  if (++n % 25 === 0) console.log("stores", n);
}

// 카테고리마다 공감이 가장 많은 가게를 맨 위 하이라이트로 고정
const cats = raw.cats.filter((c) => out.some((s) => s.cat === c.key));
for (const c of cats) {
  const top = out.filter((s) => s.cat === c.key).sort((a, b) => b.likes - a.likes)[0];
  if (top) top.pinned = true;
}
out.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.likes - a.likes);
const json = { source: "https://www.threads.com/@issueha2/post/DelbQP4kwSZ", collected: "2026-12-10", cats, stores: out };
fs.writeFileSync(path.join(SITE, "data", "stores.json"), JSON.stringify(json));
const size = fs.readdirSync(path.join(SITE, "img")).reduce((a, f) => a + fs.statSync(path.join(SITE, "img", f)).size, 0);
console.log({ stores: out.length, cats: cats.map((c) => `${c.label} ${out.filter((s) => s.cat === c.key).length}`), withPhoto: out.filter((s) => s.thumb).length, images: fs.readdirSync(path.join(SITE, "img")).length, MB: (size / 1e6).toFixed(1) });
