import * as React from "react";
import { cn } from "@/lib/utils";

const CODE_KEY = "sns_photo_delete_code";

const quiet =
  "inline-flex h-11 shrink-0 items-center rounded-lg px-3 text-[13px] font-semibold text-zinc-950 hover:bg-zinc-950/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40";
const solid =
  "inline-flex h-11 shrink-0 items-center rounded-lg bg-zinc-900 px-4 text-[13px] font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-40";
// 16px보다 작으면 iOS가 입력할 때 화면을 확대한다
const field =
  "w-full rounded-lg border border-zinc-950/15 bg-white px-3 text-base text-zinc-950 placeholder:text-zinc-600 focus:border-zinc-900 focus:outline-none lg:text-sm";

interface PhotoToolsProps {
  note: string;
  placeholder?: string;
  onSaveNote: (note: string) => Promise<boolean>;
  /** 삭제 코드가 틀렸으면 "code"를 돌려준다. */
  onDelete: (code: string) => Promise<"ok" | "code" | "error">;
}

/** 사진 한 장의 메모와 삭제. 사진이 바뀌면 key로 새로 만들어 입력 중이던 값이 넘어가지 않게 한다. */
export function PhotoTools({ note, placeholder = "기억해 둘 내용을 적어 두세요.", onSaveNote, onDelete }: PhotoToolsProps) {
  const [mode, setMode] = React.useState<"view" | "note" | "delete">("view");
  const [draft, setDraft] = React.useState(note);
  const [code, setCode] = React.useState(() => localStorage.getItem(CODE_KEY) || "");
  const [askCode, setAskCode] = React.useState(() => !localStorage.getItem(CODE_KEY));
  const [wrong, setWrong] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  if (mode === "note") {
    return (
      <form
        className="space-y-1"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const ok = await onSaveNote(draft.trim());
          setBusy(false);
          if (ok) setMode("view");
        }}
      >
        <textarea
          autoFocus
          aria-label="메모"
          rows={3}
          maxLength={2000}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={placeholder}
          className={cn(field, "resize-none py-2")}
        />
        <div className="flex justify-end gap-1">
          <button type="button" className={quiet} onClick={() => setMode("view")}>
            취소
          </button>
          <button type="submit" className={solid} disabled={busy}>
            {busy ? "저장 중" : "메모 저장"}
          </button>
        </div>
      </form>
    );
  }

  if (mode === "delete") {
    return (
      <form
        className="space-y-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const result = await onDelete(code);
          if (result === "ok") {
            localStorage.setItem(CODE_KEY, code);
            return; // 지운 사진과 함께 이 화면도 사라진다
          }
          setBusy(false);
          if (result === "code") {
            localStorage.removeItem(CODE_KEY);
            setCode("");
            setAskCode(true);
            setWrong(true);
          }
        }}
      >
        <p role={wrong ? "alert" : undefined} className="text-sm text-zinc-950">
          {wrong ? "삭제 코드가 맞지 않아요. 다시 입력해 주세요." : "이 사진을 지울까요? 분류와 메모도 함께 지워져요."}
        </p>
        {askCode && (
          <input
            autoFocus
            type="password"
            autoComplete="off"
            aria-label="삭제 코드"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="삭제 코드 (이 기기에서 한 번만 입력)"
            className={cn(field, "h-11")}
          />
        )}
        <div className="flex justify-end gap-1">
          <button type="button" className={quiet} onClick={() => setMode("view")}>
            취소
          </button>
          <button type="submit" className={cn(solid, "bg-red-700")} disabled={busy || !code}>
            {busy ? "지우는 중" : "사진 지우기"}
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex items-start gap-1">
      <p className="max-h-20 min-h-11 min-w-0 flex-1 overflow-y-auto whitespace-pre-wrap break-words py-3 text-sm leading-5 text-zinc-900">
        {note}
      </p>
      <button
        type="button"
        className={quiet}
        onClick={() => {
          setDraft(note);
          setMode("note");
        }}
      >
        {note ? "메모 고치기" : "메모 쓰기"}
      </button>
      <button type="button" className={cn(quiet, "text-red-700")} onClick={() => setMode("delete")}>
        삭제
      </button>
    </div>
  );
}
