import React, { useId, useRef, useState } from "react";
import {
  Activity, Archive, ArrowUpRight, Bot, CalendarRange, Camera, ChevronDown, Clapperboard,
  Clock3, FlaskConical, GalleryVerticalEnd, Globe2, Images, Landmark, ListTree, Luggage,
  RadioTower, Rocket, ShieldCheck, SlidersHorizontal, Sprout,
} from "lucide-react";
import "./surfaces.css";

const icons = new Map([
  ["Agent Adapt", Bot], ["Instagram Maker", Camera], ["Status", Activity], ["Travel Ops", Luggage],
  ["Night Ledger / Safety Map", ShieldCheck], ["Safety Map Experiment 03", FlaskConical],
  ["Schengen Calculator", CalendarRange], ["Card News Library", GalleryVerticalEnd],
  ["Image Archive", Images], ["Infinity", ListTree], ["Virtue", Sprout], ["Launch Timeline", Rocket],
  ["Control Center CMS", SlidersHorizontal], ["Reel Room", Clapperboard],
  ["Minimal Collector", Archive], ["모두의정책", Landmark],
]);
const stateText = { ok: "정상 응답", bad: "점검 실패", warn: "확인 필요", none: "상태 미확인" };
const statePriority = { bad: 0, warn: 1, none: 2, ok: 3 };
const formatTime = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul", year: "numeric", month: "short", day: "numeric",
  hour: "2-digit", minute: "2-digit", hour12: false,
});

function serviceAddress(value) {
  try {
    const address = new URL(value);
    return ["https:", "http:"].includes(address.protocol) ? address : null;
  } catch {
    return null;
  }
}

function SurfaceRow({ row, expanded, toggle, highlight }) {
  const { item, name, state, address } = row;
  const Icon = icons.get(name) || Globe2;
  const evidenceId = useId();
  const trigger = useRef(null);
  const latency = Number.isFinite(item.latencyMs) && item.latencyMs > 0 ? Math.round(item.latencyMs) : null;
  return <li className="sv-row" data-state={state} data-expanded={expanded}
    onPointerEnter={() => highlight(row.key)} onPointerLeave={() => highlight(null)}
    onFocus={() => highlight(row.key)} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) highlight(null);
    }} onKeyDown={event => {
      if (event.key === "Escape" && expanded) {
        event.preventDefault();
        toggle(null);
        trigger.current?.focus({ preventScroll: true });
      }
    }}>
    <div className="sv-row-main">
      <button className="sv-disclosure" ref={trigger} aria-expanded={expanded}
        aria-controls={expanded ? evidenceId : undefined} onClick={() => toggle(expanded ? null : row.key)}>
        <span className="sv-glyph" aria-hidden="true"><Icon size={19} strokeWidth={1.55} /></span>
        <span className="sv-identity"><strong>{name}</strong><small>{state === "ok" ? address?.host || stateText.ok : stateText[state]}</small></span>
        <span className="sv-latency" aria-label={latency === null ? "응답 시간 미측정" : `응답 시간 ${latency}밀리초`}>
          {latency === null ? "미측정" : <>{latency}<small>ms</small></>}
        </span>
        <ChevronDown aria-hidden="true" className="sv-chevron" size={14} />
      </button>
      {address ? <a className="sv-open" href={address.href} target="_blank" rel="noopener noreferrer"
        aria-label={`${name} 서비스 열기 (새 탭)`} title={`${name} 열기`}><ArrowUpRight size={16} /></a>
        : <span className="sv-link-space" aria-hidden="true" />}
    </div>
    {expanded && <div className="sv-evidence" id={evidenceId}>
      <div className="sv-evidence-line"><span className="sv-state-mark" aria-hidden="true" /><strong>{stateText[state]}</strong></div>
      <p><span className="sv-description-label">서비스 설명</span>{item.detail || "등록된 설명이 없습니다."}</p>
      {address && <small>{address.href}</small>}
    </div>}
  </li>;
}

export function SurfacesView({ checks, generatedAt, hasLoaded }) {
  const [selected, setSelected] = useState(null);
  const [highlighted, setHighlighted] = useState(null);
  const rows = (Array.isArray(checks) ? checks : []).filter(item => item && typeof item === "object").map((item, index) => {
    const address = serviceAddress(item.url);
    const name = item.name || address?.host || "이름 없는 접점";
    const state = Object.hasOwn(stateText, item.state) ? item.state : "none";
    return { item, address, name, state, key: `${name}::${item.url || ""}::${index}` };
  }).sort((a,b) => statePriority[a.state] - statePriority[b.state]);
  const normal = rows.filter(row => row.state === "ok");
  const attention = rows.filter(row => row.state !== "ok");
  const measured = hasLoaded && rows.length > 0;
  const emptyMessage = !hasLoaded ? "접점 점검 결과를 불러오는 중입니다."
    : Array.isArray(checks) && checks.length === 0 ? "등록된 점검 결과가 없습니다."
    : "접점 점검 피드를 확인할 수 없습니다.";
  const date = Date.parse(generatedAt);
  const groups = [{ title: "확인 필요", rows: attention, alert: true }, { title: "정상 응답", rows: normal }];
  return <section className="surfaces-view" aria-labelledby="sv-title">
    <div className="sv-overview">
      <span className="sv-kicker"><RadioTower size={14} aria-hidden="true" />Surfaces</span>
      <h1 id="sv-title">서비스 접점</h1>
      <div className="sv-summary">
        <div className="sv-console">
          <span className="sv-console-label">정상 응답</span>
          <p className="sv-reading"><b>{measured ? normal.length : "—"}</b>{measured && <><span>/</span><small>{rows.length}</small></>}</p>
          {measured && <div className="sv-state-bank" aria-hidden="true" style={{ "--cell-count": Math.min(rows.length, 20) }}>
            {rows.map(row => <i className="sv-state-cell" data-state={row.state}
              data-active={(highlighted || selected) === row.key} key={row.key} />)}
          </div>}
        </div>
        <div className="sv-snapshot"><span><Clock3 size={13} aria-hidden="true" />최근 배포 점검</span>
          {Number.isFinite(date) ? <time dateTime={new Date(date).toISOString()}>{formatTime.format(date)} KST</time> : <span>시각 미확인</span>}
        </div>
      </div>
    </div>
    <div className="sv-directory" aria-label="서비스 접점 목록">
      {measured ? groups.filter(group => group.rows.length).map(group => <section className="sv-group" key={group.title} data-attention={Boolean(group.alert)}>
        <div className="sv-group-heading"><h2>{group.title} <span>{group.rows.length}</span></h2><small>응답 시간</small></div>
        <ul>{group.rows.map(row => <SurfaceRow key={row.key} row={row} expanded={selected === row.key}
          toggle={setSelected} highlight={setHighlighted} />)}</ul>
      </section>) : <p className="sv-empty" role="status">{emptyMessage}</p>}
    </div>
  </section>;
}
