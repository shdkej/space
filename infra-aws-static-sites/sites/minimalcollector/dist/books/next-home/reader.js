import { createIndex, respond } from "./dialogue.js";
const $ = (s) => document.querySelector(s);
const reader = Boolean(document.body.dataset.reader);
const chapterNodes = [...document.querySelectorAll(".chapter")];
const storageKey = "mimo.book.next-home.position.v1";
let visibleId = "opening";
function showChapter() {
  if (!reader) return;
  const id = location.hash.slice(1);

  const target =
    (id && id !== "ask" && document.getElementById(id)) ||
    document.getElementById("opening");
  const chapter = target.closest(".chapter") || chapterNodes[0];
  visibleId = target.id;
  chapterNodes.forEach((node) => (node.hidden = node !== chapter));
  $("#chapter-select").value = chapter.id;
  const i = chapterNodes.indexOf(chapter);
  for (const [selector, step] of [
    ["#prev", -1],
    ["#next", 1],
  ]) {
    const neighbor = chapterNodes[i + step],
      link = $(selector);
    link.hidden = !neighbor;
    if (neighbor) {
      link.href = "#" + neighbor.id;
      link.setAttribute(
        "aria-label",
        (step < 0 ? "이전 장 · " : "다음 장 · ") +
          (neighbor.querySelector("h2")?.textContent || ""),
      );
    }
  }
  if (chapter.id !== "edition")
    try {
      localStorage.setItem(storageKey, visibleId);
    } catch {}
  requestAnimationFrame(() => {
    if (target === chapter) window.scrollTo({ top: 0, behavior: "instant" });
    else target.scrollIntoView({ block: "start", behavior: "instant" });
  });
}
if (reader) {
  showChapter();
  $("#chapter-select").addEventListener(
    "change",
    (e) => (location.hash = e.target.value),
  );
} else {
  let saved;
  try {
    saved = localStorage.getItem(storageKey);
  } catch {}
  if (saved && /^(?:ch\d+|workbook|closing)(?:-s\d+)?$/.test(saved)) {
    const start = $(".start");
    start.firstChild.textContent = "이어서 읽기 ";
    start.href = "read.html#" + saved;
  }
}
const dialog = $("#chat"),
  question = $("#question"),
  form = $("#ask-form"),
  transcript = $("#turns");
const modelButton = $("#load-model"),
  cancelButton = $("#cancel-model"),
  modelStatus = $("#model-status");
let indexPromise = null,
  previous = null,
  running = false,
  worker = null,
  ready = false,
  pendingAnswer = null,
  updateAnswer = null,
  loadTimer = null;
const history = [];
function indexBook() {
  if (!indexPromise)
    indexPromise = fetch("passages.json")
      .then((r) => {
        if (!r.ok) throw Error("본문을 불러오지 못했습니다.");
        return r.json();
      })
      .then(createIndex)
      .catch((error) => {
        indexPromise = null;
        throw error;
      });
  return indexPromise;
}
// Keep only the latest turns for this book in this browser tab.
const conversationKey = "mimo.book.next-home.conversation.v1";
let savedTurns = [];
try {
  const saved = JSON.parse(sessionStorage.getItem(conversationKey) || "[]");
  if (Array.isArray(saved))
    savedTurns = saved
      .filter((t) => typeof t.q === "string" && typeof t.text === "string")
      .slice(-8);
} catch {}
function sourceLink(id, label) {
  const link = document.createElement("a");
  link.href = "read.html#" + id;
  link.textContent = label;
  if (reader)
    link.addEventListener("click", (e) => {
      e.preventDefault();
      if (dialog.open) closeChat();
      location.hash = id;
      showChapter();
      const section = document.getElementById(id);
      if (section) {
        section.tabIndex = -1;
        section.focus({ preventScroll: true });
      }
    });
  return link;
}
function appendSource(node, turn) {
  if (turn.quote) {
    const quote = document.createElement("blockquote");
    quote.textContent = turn.quote;
    node.append(quote);
  }
  if (turn.id && /^[a-z0-9]+-s[0-9]+$/.test(turn.id))
    node.append(sourceLink(turn.id, turn.label));
}
for (const turn of savedTurns) {
  bubble("you", turn.q);
  appendSource(bubble("reply", turn.text), turn);
  previous = turn.id ? { id: turn.id, position: turn.position || 0 } : null;
  history.push(
    { role: "user", content: turn.q },
    { role: "assistant", content: turn.text },
  );
}
function storeTurns() {
  try {
    sessionStorage.setItem(conversationKey, JSON.stringify(savedTurns));
  } catch {}
}
$("#clear-chat").addEventListener("click", () => {
  if (running) return;
  previous = null;
  savedTurns = [];
  history.length = 0;
  transcript.replaceChildren();
  storeTurns();
  question.focus();
});
function openChat() {
  if (!dialog.open) dialog.showModal();
  question.focus({ preventScroll: true });
  scrollChat();
}
function closeChat() {
  dialog.close();
  if (location.hash === "#ask") historyReplace();
}
function historyReplace() {
  window.history.replaceState(
    null,
    "",
    location.pathname + location.search + (reader ? "#" + visibleId : ""),
  );
}
document
  .querySelectorAll(".ask-open")
  .forEach((b) => b.addEventListener("click", openChat));
$(".close").addEventListener("click", closeChat);
dialog.addEventListener("close", () => {
  if (location.hash === "#ask") historyReplace();
});
dialog.addEventListener("click", (e) => {
  if (e.target === dialog) closeChat();
});
function onHash() {
  if (location.hash === "#ask") openChat();
  else {
    if (dialog.open) closeChat();
    showChapter();
  }
}
window.addEventListener("hashchange", onHash);
if (location.hash === "#ask") openChat();
function bubble(side, text) {
  const node = document.createElement("div");
  node.className = "turn " + side;
  node.textContent = text;
  transcript.append(node);
  return node;
}
function scrollChat() {
  const body = $(".chat-body");
  body.scrollTop = body.scrollHeight;
}
function resetWorker(message) {
  clearTimeout(loadTimer);
  worker?.terminate();
  worker = null;
  ready = false;
  if (pendingAnswer) {
    pendingAnswer(null);
    pendingAnswer = null;
  }
  modelButton.hidden = false;
  modelButton.disabled = false;
  cancelButton.hidden = true;
  modelStatus.textContent = message;
}
modelButton.addEventListener("click", async () => {
  modelButton.disabled = true;
  try {
    const adapter = await navigator.gpu?.requestAdapter();
    if (!adapter) {
      resetWorker(
        "이 브라우저에서는 모델을 실행할 수 없어요. 본문 문답은 그대로 이용할 수 있어요.",
      );
      return;
    }
    modelButton.hidden = true;
    cancelButton.hidden = false;
    modelStatus.textContent = "모델을 준비하고 있어요…";
    worker = new Worker("model-worker.js", { type: "module" });
    const extend = () => {
      clearTimeout(loadTimer);
      loadTimer = setTimeout(
        () =>
          resetWorker(
            "다운로드가 멈췄어요. 본문 문답을 쓰거나 다시 시도해 주세요.",
          ),
        180000,
      );
    };
    extend();
    worker.onmessage = (event) => {
      const data = event.data;
      if (data.type === "progress") {
        extend();
        modelStatus.textContent =
          "모델 준비 중 · " + Math.round((data.progress || 0) * 100) + "%";
      } else if (data.type === "ready") {
        clearTimeout(loadTimer);
        ready = true;
        cancelButton.textContent = "AI 끄기";
        modelStatus.textContent =
          "준비됐어요. 다음 답변부터 기기 내 AI가 작성합니다.";
      } else if (data.type === "writing") {
        updateAnswer?.(data.text);
      } else if (data.type === "answer") {
        pendingAnswer?.(data.text || null);
        pendingAnswer = null;
      } else if (data.type === "error")
        resetWorker(
          "기기에서 모델을 실행하지 못했어요. 본문 문답으로 이어갑니다.",
        );
    };
    worker.onerror = () =>
      resetWorker("모델을 열 수 없어요. 본문 문답을 이용해 주세요.");
    worker.postMessage({
      type: "load",
      halfPrecision: adapter.features.has("shader-f16"),
    });
  } catch {
    resetWorker(
      "기기 내 모델을 사용할 수 없어요. 본문 문답은 이용할 수 있어요.",
    );
  }
});
cancelButton.addEventListener("click", () => {
  cancelButton.textContent = "중단";
  resetWorker("본문 문답으로 돌아왔어요.");
});
function modelReply(q, entry, excerpt, onProgress) {
  return new Promise((resolve) => {
    let timer;
    const extend = () => {
      clearTimeout(timer);
      timer = setTimeout(
        () => resetWorker("모델의 응답이 멈춰 본문 문답으로 이어갑니다."),
        120000,
      );
    };
    extend();
    updateAnswer = (text) => {
      extend();
      onProgress(text);
    };
    pendingAnswer = (value) => {
      clearTimeout(timer);
      updateAnswer = null;
      resolve(value);
    };
    worker.postMessage({
      type: "ask",
      messages: [
        {
          role: "system",
          content:
            "당신은 한국어 독서 도우미입니다. 제공한 책 본문 안에서만 짧은 한국어 두세 문장으로 대답하세요. 독자의 상황에 맞춰 행동 하나를 제안하세요. 저자의 실제 경험을 상상하거나 가격, 수치를 만들어내지 마세요.",
        },
        ...history.slice(-4),
        {
          role: "user",
          content:
            "책의 대목: " +
            entry.title +
            "\n" +
            (excerpt || entry.paragraphs[0]).slice(0, 580) +
            "\n\n독자 질문: " +
            q,
        },
      ],
    });
  });
}
async function ask(raw) {
  const q = raw.trim().slice(0, 600);
  if (!q || running) return;
  running = true;
  $("#clear-chat").disabled = true;
  question.value = "";
  form.querySelector("button").disabled = true;
  bubble("you", q);
  const reply = bubble("reply", "본문을 찾고 있어요…");
  scrollChat();
  try {
    const index = await indexBook();
    const answer = respond(q, index, previous, reader ? visibleId : null);
    let text = answer.text;
    if (ready && answer.entry) {
      reply.textContent = answer.text + "\n\n기기에서 답을 쓰고 있어요…";
      const generated = await modelReply(q, answer.entry, answer.quote, (t) => {
        reply.textContent = "기기 내 AI · " + t;
        scrollChat();
      });
      if (generated) text = "기기 내 AI · " + generated;
    }
    reply.textContent = text;
    const turn = {
      q,
      text,
      id: answer.entry?.id,
      quote: answer.quote,
      position: answer.position || 0,
      label: answer.entry
        ? "본문 읽기 · " +
          answer.entry.label +
          " 「" +
          answer.entry.title +
          "」 ↗"
        : "",
    };
    appendSource(reply, turn);
    previous = turn.id ? { id: turn.id, position: turn.position } : null;
    savedTurns = [...savedTurns, turn].slice(-8);
    storeTurns();
    history.push(
      { role: "user", content: q },
      { role: "assistant", content: text },
    );
    if (history.length > 4) history.splice(0, history.length - 4);
  } catch {
    reply.textContent =
      "책 본문을 불러오지 못했어요. 인터넷 연결을 확인한 뒤 질문을 다시 보내 주세요.";
  } finally {
    running = false;
    $("#clear-chat").disabled = false;
    form.querySelector("button").disabled = false;
    scrollChat();
  }
}
form.addEventListener("submit", (e) => {
  e.preventDefault();
  ask(question.value);
});
question.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
    e.preventDefault();
    ask(question.value);
  }
});
document
  .querySelectorAll(".prompts button")
  .forEach((b) => b.addEventListener("click", () => ask(b.textContent)));
