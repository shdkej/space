import React, { useState } from "react";
import {
  Activity, Archive, Bot, CalendarRange, Camera, Clapperboard, FlaskConical,
  Globe2, Images, Infinity as InfinityIcon, Landmark, Luggage,
  Rocket, ShieldCheck, SlidersHorizontal, Sprout,
} from "lucide-react";
import { surfaceIconAssets } from "./surfaceIconAssets.js";
import "./surfaces.css";

// Services without a published app icon use the same glyph wherever they appear.
const symbols = new Map([
  ["Agent Adapt", [Bot, "violet", "사이트를 이해하고 방문자를 돕는 웹 에이전트"]], ["Instagram Maker", [Camera, "berry", "스토리와 릴스 커버를 만드는 세로 편집기"]],
  ["Status", [Activity, "forest", "서비스와 자동 작업의 상태를 확인하는 대시보드"]], ["Travel Ops", [Luggage, "clay", "장기 여행의 일정과 경로를 정리하는 보드"]],
  ["Night Ledger / Safety Map", [ShieldCheck, "navy", "여행 중 참고할 장소 정보를 기록하는 지도"]], ["Safety Map Experiment 03", [FlaskConical, "iris", "세계 지도를 펼쳐 장소를 탐색하는 실험"]],
  ["Schengen Calculator", [CalendarRange, "blue", "셴겐 지역의 체류 가능 일수를 계산하는 도구"]], ["Card News Library", [CardNewsMark, "charcoal", "사진과 인사이트를 담은 카드뉴스 아카이브"]],
  ["Image Archive", [Images, "teal", "이미지를 주제별로 모으고 메모하는 아카이브"]], ["Infinity", [InfinityIcon, "navy", "작업 요청과 진행 상황을 살펴보는 대시보드"]],
  ["Virtue", [Sprout, "forest", "Virtue Rebirth의 점수를 기록하는 앱"]], ["Launch Timeline", [Rocket, "clay", "앱 출시 홍보 사례를 날짜순으로 보는 타임라인"]],
  ["Control Center CMS", [SlidersHorizontal, "slate", "서비스 등록과 상태 화면을 관리하는 도구"]], ["Reel Room", [Clapperboard, "berry", "릴스 영상을 제작하는 작업실"]],
  ["Minimal Collector", [Archive, "ochre", "좋아하는 공간과 사물을 모은 취향 아카이브"]], ["모두의정책", [Landmark, "blue", "의회와 정치인의 정책을 탐색하고 저장하는 지도"]],
]);

function CardNewsMark() {
  return <span className="sv-cn-mark">CN</span>;
}

function appAddress(value) {
  try {
    const address = new URL(value);
    return ["https:", "http:"].includes(address.protocol) ? address : null;
  } catch {
    return null;
  }
}

function AppIcon({ name }) {
  const [failed, setFailed] = useState(null);
  const asset = surfaceIconAssets[name];
  const [Symbol, tone] = symbols.get(name) || [Globe2, "slate"];
  const hasImage = typeof asset === "string" && asset !== failed;
  return <span className="sv-app-icon" data-tone={hasImage ? "image" : tone} aria-hidden="true">
    {hasImage ? <img src={asset} alt="" draggable={false} onError={() => setFailed(asset)} />
      : <Symbol strokeWidth={1.8} />}
  </span>;
}

const shelves = [
  { id: "content", title: "콘텐츠·아카이브", names: [
    "Instagram Maker", "Card News Library", "Image Archive", "Launch Timeline", "Reel Room", "Minimal Collector",
  ] },
  { id: "operations", title: "서비스 운영", names: [
    "Agent Adapt", "Status", "Infinity", "Control Center CMS",
  ] },
  { id: "life", title: "여행·생활", names: [
    "Travel Ops", "Night Ledger / Safety Map", "Safety Map Experiment 03", "Schengen Calculator", "Virtue", "모두의정책",
  ] },
  { id: "other", title: "기타 앱", names: [] },
];
const shelfForName = new Map(shelves.flatMap(shelf => shelf.names.map(name => [name, shelf.id])));

function AppLink({ app, previewHover, previewFocus }) {
  const address = appAddress(app.url);
  const name = app.name || address?.host || "이름 없는 앱";
  const contents = <><AppIcon name={name} /><span className="sv-app-name">{name}</span></>;
  const previewEvents = {
    onPointerEnter: event => { if (event.pointerType !== "touch") previewHover(name); },
    onPointerLeave: () => previewHover(null),
    onFocus: () => previewFocus(name),
    onBlur: () => previewFocus(null),
  };
  return address
    ? <a {...previewEvents} className="sv-app" href={address.href} target="_blank" rel="noopener noreferrer" aria-label={`${name} 열기 (새 탭)`}>{contents}</a>
    : <span {...previewEvents} className="sv-app" aria-disabled="true" title="등록된 주소 없음">{contents}</span>;
}

export function SurfacesView({ checks, hasLoaded }) {
  const [hovered, previewHover] = useState(null);
  const [focused, previewFocus] = useState(null);
  const apps = Array.isArray(checks) ? checks.filter(item => item && typeof item === "object") : [];
  return <section className="surfaces-view" aria-labelledby="sv-title">
    <h1 id="sv-title">Surfaces</h1>
    {apps.length ? <div className="sv-shelves">
      {shelves.map(shelf => {
        const members = apps.filter(app => (shelfForName.get(app.name) || "other") === shelf.id);
        if (!members.length) return null;
        const preview = members.find(app => app.name === (hovered || focused));
        const description = preview && (symbols.get(preview.name)?.[2] || preview.detail);
        return <section className="sv-shelf" key={shelf.id} data-group={shelf.id} aria-labelledby={`sv-${shelf.id}`}>
          <div className="sv-shelf-caption">
            <h2 id={`sv-${shelf.id}`}>{shelf.title}</h2>
            {description && <p className="sv-shelf-preview">{description}</p>}
          </div>
          <ul className="sv-app-grid" style={{ "--members": Math.min(members.length, 6) }}>
            {members.map((app, index) => <li key={`${app.url || app.name}-${index}`}><AppLink app={app} previewHover={previewHover} previewFocus={previewFocus} /></li>)}
          </ul>
        </section>;
      })}
    </div> : <p className="sv-empty" role="status">{!hasLoaded ? "앱을 불러오는 중입니다." :
      Array.isArray(checks) ? "등록된 앱이 없습니다." : "앱 목록을 불러올 수 없습니다."}</p>}
  </section>;
}
