import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createIndex, respond } from "../dist/books/next-home/dialogue.js";
const book = JSON.parse(
  readFileSync(new URL("./manuscript.json", import.meta.url)),
);
const index = createIndex(book.chapters);
const desk = respond("좁은 책상에 스탠드를 새로 사야 할까요?", index);
assert.equal(desk.entry.id, "ch2-s2");
const follow = respond("그럼 뭘 먼저 옮겨요?", index, {
  id: desk.entry.id,
  position: desk.position,
});
assert.equal(follow.entry.id, desk.entry.id);
assert.match(follow.text, /스탠드 받침/);
const shared = respond("그럼 가족과 같이 쓰는 서랍은요?", index, {
  id: desk.entry.id,
  position: 0,
});
assert.equal(shared.entry.id, "ch4-s2");
assert.equal(respond("램프 가격이 얼마예요?", index).entry, undefined);
for (const [q, chapter] of [
  ["선물 받은 컵은요?", "ch5"],
  ["배낭에 뭘 챙길까요?", "ch3"],
  ["단추를 수선할까요?", "ch6"],
  ["북마크와 파일정리를 어디서 시작할까요?", "ch7"],
  ["7일 기록지를 써보고 싶어요", "workbook"],
]) {
  const answer = respond(q, index);
  assert.equal(answer.entry.chapterId, chapter, q);
  assert.ok(!answer.quote || answer.entry.paragraphs.includes(answer.quote));
}
console.log("독서 문답의 주제 전환·후속 질문·인용·범위 밖 질문 확인");
