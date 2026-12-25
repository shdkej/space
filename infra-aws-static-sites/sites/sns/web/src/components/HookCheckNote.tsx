import type { HookCheck } from "@/types";

export function HookCheckNote({ check }: { check?: HookCheck | null }) {
  if (!check) return null;
  return (
    <div className="space-y-1 rounded-xl border border-zinc-200/80 bg-white px-3.5 py-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="font-semibold text-zinc-900">
          첫 줄 점검 {check.score}점 · {check.verdict === "보류" ? "보류(과장·낚시 표현 확인)" : check.verdict}
        </span>
        <span className="text-[11px] text-zinc-500">다듬기용 · 조회수 예측 아님</span>
      </div>
      <p className="break-words border-l-2 border-zinc-300 pl-2.5 text-zinc-500">“{check.text}”</p>
      {check.fix && (
        <p className="break-keep text-zinc-800">
          <span className="font-semibold">내 글로 옮길 때 먼저 · {check.fix_label}</span> — {check.fix}
        </p>
      )}
    </div>
  );
}
