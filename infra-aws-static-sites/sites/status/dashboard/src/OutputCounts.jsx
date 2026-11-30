import * as React from "react";
import { ChevronDown } from "lucide-react";
import { outputDates, outputRows } from "./outputCounts.js";

export function OutputCounts({ payload }) {
  const dates = outputDates();
  const [selected, setSelected] = React.useState("");
  const date = dates.includes(selected) ? selected : dates[0];
  const rows = outputRows(payload, date);
  const todayRows = outputRows(payload, dates[0]).filter(row => row.id !== "genie-remote");
  const total = todayRows.length && todayRows.every(row => row.count !== null)
    ? todayRows.reduce((sum, row) => sum + row.count, 0) : null;
  return <details className="history-item output-counts">
    <summary className="history-item-summary">
      <span className={`status-dot ${total === null ? "none" : "ok"}`} aria-hidden="true" />
      <span className="history-item-copy"><strong>일별 아웃풋</strong><small>{total === null ? "에이전트별 생성 파일 수 · 수집 확인 필요" : `오늘 서버 ${total.toLocaleString("ko-KR")}개 · 에이전트별 생성 파일 수`}</small></span>
      <span className="row-state">최근 7일</span><ChevronDown className="history-item-chevron" size={16} aria-hidden="true" />
    </summary>
    <div className="history-item-body collection-body">
      <div className="output-counts-toolbar"><label htmlFor="output-date">생성일 <small>한국 시간</small></label>
        <select id="output-date" value={date} onChange={event => setSelected(event.target.value)}>
          {dates.map((day, index) => <option key={day} value={day}>{index === 0 ? "오늘 · " : index === 1 ? "어제 · " : ""}{day}</option>)}
        </select>
      </div>
      {rows.length ? <ul className="collection-details" aria-label={`${date} 에이전트별 생성 파일 수`} aria-live="polite">
        {rows.map(row => <li key={row.id}><span className="history-item-copy"><strong>{row.name}</strong>{row.id === "genie-remote" && <small>원격 PC</small>}</span><span className="row-state collection-count">{row.value}</span></li>)}
      </ul> : <p className="empty-state" role="status">파일 집계가 아직 수집되지 않았습니다.</p>}
      <p className="output-counts-note">현재 outputs에 남아 있는 파일의 생성일 기준입니다. 숨김 파일과 링크는 제외하며 10분마다 갱신합니다.</p>
    </div>
  </details>;
}
