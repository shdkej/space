import type { SnsItem } from "@/types";

export const REEL_ROOM_URL = "https://reel.oracle.shdkej.com/";

export function platformName(item: Pick<SnsItem, "platform">): string {
  return item.platform === "threads" ? "Threads" : item.platform === "youtube" ? "YouTube" : "Instagram";
}

export function youTubeId(item: SnsItem): string {
  if (item.video_id) return item.video_id;
  const m = item.canonical_url.match(/(?:v=|youtu\.be\/|shorts\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : "";
}

export function formatCount(value: string): string {
  return /^\d+$/.test(value.trim()) ? Number(value).toLocaleString("en-US") : value;
}

export function ratioText(item: SnsItem): string {
  if (item.outlier_ratio != null) {
    if (item.outlier_ratio < 0.05) return "0.1x 미만";
    return item.outlier_ratio >= 10 ? `${Math.round(item.outlier_ratio)}x` : `${item.outlier_ratio.toFixed(1)}x`;
  }
  return item.engagement_ratio != null ? `ER ${item.engagement_ratio}%` : "";
}

export function fitText(item: SnsItem): string {
  const clef = item.clef;
  if (!clef) return "";
  return `${clef.fit_label}${clef.fit_prob ? ` ${Math.round(clef.fit_prob * 100)}%` : ""}`;
}

export interface ItemTexts {
  author: string;
  title: string;
  summary: string;
  /** 제목이나 요약에 이미 전부 나온 본문은 빈 문자열이다 */
  content: string;
  /** 본문 안에서 칠할 인용문 */
  quote: string;
  /** full: 본문 전체를 인용, separate: 본문에 없어 따로 보여줄 인용 */
  quoteKind: "none" | "mark" | "full" | "separate";
}

/** 같은 문장이 한 카드에 두 번 나오지 않도록 화면에 쓸 글을 고른다. 원본 값은 바꾸지 않는다. */
export function itemTexts(item: SnsItem): ItemTexts {
  const rawTitle = item.title.trim().replace(/^\(\d+\)\s*/, "");
  let summary = (item.summary || "").trim();
  let content = (item.content || "").trim();
  let title = rawTitle;
  let author = item.author;

  // "Threads의 이름(@계정)님"은 제목이 아니라 작성자 정보다
  const auto = rawTitle.match(/^Threads의 (.+?)(?:\((@[^)]+)\))?님$/);
  if (auto && summary) {
    title = summary;
    summary = "";
    if (!item.author.includes(auto[1])) author = `${auto[1]} ${item.author}`.trim();
  }

  const quote = (item.clef?.evidence_quote || "").trim();
  const quoteKind = !quote ? "none" : quote === content ? "full" : content.includes(quote) ? "mark" : "separate";

  if (summary === title) summary = "";
  if (content === title || content === summary) content = "";
  return { author, title, summary, content, quote, quoteKind };
}
