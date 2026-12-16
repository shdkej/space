export type Platform = "threads" | "instagram";
export type TriageStatus = "미판별" | "채택" | "보류" | "패스";

export interface ClefVerdict {
  topic: string;
  topic_code?: string;
  fit: "high" | "medium" | "low";
  fit_label: "높음" | "보통" | "낮음" | string;
  fit_prob?: number;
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

export interface SnsItem {
  id: string;
  platform: Platform;
  canonical_url: string;
  original_url: string;
  notion_url: string;
  author: string;
  saved_date: string;
  title: string;
  content: string;
  summary: string;
  traits: string;
  category: string;
  format: string;
  likes: string;
  comments: string;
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
