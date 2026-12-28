export type Platform = "threads" | "instagram" | "youtube";
export type TriageStatus = "미판별" | "채택" | "보류" | "패스" | "제외";

export interface ClefVerdict {
  topic: string;
  topic_code?: string;
  fit: "high" | "medium" | "low";
  fit_label: "높음" | "보통" | "낮음" | string;
  fit_prob?: number;
  fit_reason?: string;
  fit_reason_code?: string;
  click?: string;
  click_code?: string;
  risk?: string;
  risk_code?: string;
  evidence_quote?: string;
  scope?: string;
  hook: string;
  hook_code?: string;
  originality?: string;
  originality_code?: string;
  effort?: string;
  effort_code?: string;
  best_format?: string;
  best_format_code?: string;
  noise?: string;
  noise_code?: string;
  suggest: "채택" | "보류" | "패스" | string;
  suggest_code?: string;
  confidence?: number;
  scored_at?: string;
}

export type UseTag = "소재" | "레퍼런스" | "나중에";
export const USE_TAGS: UseTag[] = ["소재", "레퍼런스", "나중에"];

export type ReferencePolarity = "참고 사례" | "반례";
export const REFERENCE_POLARITIES: ReferencePolarity[] = ["참고 사례", "반례"];

export type LaterKind = "보류 정보" | "영감" | "아카이브";
export const LATER_KINDS: LaterKind[] = ["보류 정보", "영감", "아카이브"];

export interface ClassificationEntry {
  use: "레퍼런스" | "나중에";
  category?: string;
  polarity?: ReferencePolarity;
  later_kind?: LaterKind;
}

export interface ReferencePhotoMeta {
  note?: string;
  // 이미지 아카이브에서 옮겨 온 옛 주제와 태그. 검색에만 쓴다.
  topic?: string;
  tags?: string[];
}

export interface ReferencePayload {
  categories: string[];
  polarities?: ReferencePolarity[];
  later_kinds?: LaterKind[];
  record_category?: string;
  entries?: Record<string, ClassificationEntry>;
  photos?: Record<string, ReferencePhotoMeta>;
  items: Record<string, string>;
  images: { key: string; uploaded: string }[];
  archive_ok: boolean;
}

/** 채택한 소재로 콘텐츠를 이미 만들었는지. 판별 상태·용도와 별개이며 채택일 때만 화면에 보인다. */
export type UsageState = "사용 전" | "사용함";
export const USAGE_STATES: UsageState[] = ["사용 전", "사용함"];

export interface SnsItem {
  use_tag?: UseTag;
  use_state?: UsageState;
  id: string;
  platform: Platform;
  canonical_url: string;
  original_url: string;
  notion_url: string;
  video_id?: string;
  author: string;
  saved_date: string;
  title: string;
  content: string;
  summary: string;
  traits: string;
  category: string;
  format: string;
  views?: string;
  followers?: string;
  outlier_ratio?: number | null;
  engagement_ratio?: number | null;
  likes: string;
  comments: string;
  captions?: string;
  triage_status: TriageStatus;
  memo: string;
  source_origin?: string;
  clef?: ClefVerdict | null;
  oembed_ok: boolean;
  oembed_html: string;
}

export interface ItemsPayload {
  source?: {
    system?: string;
    database?: string;
    database_id?: string;
    criteria_page_id?: string;
    criteria_page_url?: string;
    focus_topics?: string[];
    clef_model?: string;
    synced_at?: string;
  };
  counts?: Record<string, number>;
  items: SnsItem[];
}

export interface YouTubeTriage {
  fit: "high" | "medium" | "low";
  fit_label: string;
  reason_code: string;
  reason: string;
  prob?: number;
}

export interface YouTubeCandidate {
  video_id: string;
  url: string;
  title: string;
  channel: string;
  channel_id?: string;
  published_at: string;
  description: string;
  thumbnail: string;
  duration: string;
  duration_sec: number;
  is_short: boolean;
  views: number;
  subscribers?: number | null;
  outlier_ratio?: number | null;
  likes: number;
  comments: number;
  triage?: YouTubeTriage | null;
  review?: ClefVerdict | null;
  draft_script?: string;
  promoted_id?: string;
  affinity?: number;
  lifted?: boolean;
}

export interface YouTubeBoard {
  board_id?: string;
  day: string;
  query: string;
  audience: string;
  days_back?: number;
  criteria_len?: number;
  updated_at: string;
  selected?: string | null;
  items: YouTubeCandidate[];
  counts: {
    total: number;
    scored?: number;
    high: number;
    medium: number;
    low: number;
  };
  feedback_picks?: number;
  lifted_count?: number;
}

export interface YouTubeDaySummary {
  board_id?: string;
  day: string;
  query: string;
  count: number;
  high_count: number;
  updated_at: string;
}

export interface ApifyQuota {
  used_usd: number;
  limit_usd: number;
  remaining_usd: number;
  pct: number;
  est_runs_30: number;
  cycle_end: string;
  checked_at?: string;
}

export interface IgCandidate {
  shortcode: string;
  url: string;
  title: string;
  caption: string;
  author: string;
  published_at: string;
  thumbnail: string;
  is_reel: boolean;
  duration: string;
  duration_sec: number;
  views: number;
  likes: number;
  comments: number;
  followers?: number | null;
  outlier_ratio?: number | null;
  engagement_ratio?: number | null;
  triage?: YouTubeTriage | null;
  review?: ClefVerdict | null;
  draft_script?: string;
  promoted_id?: string;
  affinity?: number;
  lifted?: boolean;
}

export interface IgBoard {
  board_id?: string;
  day: string;
  query: string;
  mode?: string;
  audience: string;
  criteria_len?: number;
  updated_at: string;
  selected?: string | null;
  items: IgCandidate[];
  counts: {
    total: number;
    reels?: number;
    scored?: number;
    high: number;
    medium: number;
    low: number;
  };
  feedback_picks?: number;
  lifted_count?: number;
}

export interface IgBoardSummary {
  board_id: string;
  day: string;
  query: string;
  count: number;
  high_count: number;
  updated_at: string;
}
