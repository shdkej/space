import type { HookCheck } from "@/types";

// Plain-language wording per rubric row in scripts/score-hooks.py. Rubric names are never shown.
const ROWS = [
  {
    key: "target",
    full: 25,
    good: "누구에게 하는 말인지 바로 보여요",
    weak: "누구에게 하는 말인지 흐릿해요",
    tip: "읽을 사람을 콕 집어 주세요. 예: “이사 앞두고 짐이 막막하다면”",
  },
  {
    key: "benefit",
    full: 20,
    good: "읽으면 뭘 얻는지 보여요",
    weak: "읽으면 뭘 얻는지 잘 안 보여요",
    tip: "읽고 나면 뭐가 좋은지 말해 주세요. 예: “옷장 정리 순서만 알려드려요”",
  },
  {
    key: "curiosity",
    full: 20,
    good: "다음 줄이 궁금해져요",
    weak: "다음 줄이 별로 안 궁금해요",
    tip: "뜻밖의 결과를 먼저 꺼내 보세요. 예: “수납함을 버렸더니 방이 넓어졌어요”",
  },
  {
    key: "specificity",
    full: 15,
    good: "숫자나 물건이 있어 장면이 그려져요",
    weak: "말이 두루뭉술해서 장면이 안 그려져요",
    tip: "실제 숫자나 물건 이름을 넣어 주세요. 예: “옷 40벌을 12벌로 줄였어요”",
  },
  {
    key: "clarity",
    full: 10,
    good: "한 번에 읽혀요",
    weak: "한 번에 안 읽혀요",
    tip: "한 문장에 한 가지만 말해 주세요.",
  },
  {
    key: "platform",
    full: 10,
    good: "길이와 말투가 자연스러워요",
    weak: "첫 줄치고 길거나 말투가 어색해요",
    tip: "더 짧게, 친구에게 말하듯 써 주세요.",
  },
] as const;

function headline(check: HookCheck) {
  if (check.verdict === "보류") return "첫 줄이 과장처럼 들릴 수 있어요";
  if (check.score >= 80) return "첫 줄이 눈길을 끌어요";
  if (check.score >= 60) return "첫 줄이 조금 아쉬워요";
  return "첫 줄이 약해요";
}

export function HookCheckNote({ check }: { check?: HookCheck | null }) {
  if (!check?.items) return null;
  const points = check.items;
  const good = ROWS.find((r) => points[r.key] === r.full);
  const lost = (r: (typeof ROWS)[number]) => r.full - (points[r.key] ?? r.full);
  const worst = ROWS.reduce((a, b) => (lost(b) > lost(a) ? b : a));
  return (
    <div className="space-y-1 break-keep rounded-xl border border-zinc-200/80 bg-white px-3.5 py-2.5 text-xs text-zinc-800">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="font-semibold text-zinc-900">{headline(check)}</span>
        <span className="text-[11px] text-zinc-500">100점 중 {check.score}점</span>
      </div>
      <p className="break-words border-l-2 border-zinc-300 pl-2.5 text-zinc-500">“{check.text}”</p>
      {good && (
        <p>
          <span className="font-semibold">좋은 점</span> {good.good}
        </p>
      )}
      {lost(worst) > 0 && (
        <>
          <p>
            <span className="font-semibold">아쉬운 점</span> {worst.weak}
          </p>
          <p>
            <span className="font-semibold">따라 쓸 때</span> {worst.tip}
          </p>
        </>
      )}
    </div>
  );
}
