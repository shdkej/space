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
  ["Agent Adapt", [Bot, "violet"]], ["Instagram Maker", [Camera, "berry"]],
  ["Status", [Activity, "forest"]], ["Travel Ops", [Luggage, "clay"]],
  ["Night Ledger / Safety Map", [ShieldCheck, "navy"]], ["Safety Map Experiment 03", [FlaskConical, "iris"]],
  ["Schengen Calculator", [CalendarRange, "blue"]], ["Card News Library", [CardNewsMark, "charcoal"]],
  ["Image Archive", [Images, "teal"]], ["Infinity", [InfinityIcon, "navy"]],
  ["Virtue", [Sprout, "forest"]], ["Launch Timeline", [Rocket, "clay"]],
  ["Control Center CMS", [SlidersHorizontal, "slate"]], ["Reel Room", [Clapperboard, "berry"]],
  ["Minimal Collector", [Archive, "ochre"]], ["모두의정책", [Landmark, "blue"]],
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

export function SurfacesView({ checks, hasLoaded }) {
  const apps = Array.isArray(checks) ? checks.filter(item => item && typeof item === "object") : [];
  return <section className="surfaces-view" aria-labelledby="sv-title">
    <h1 id="sv-title">Surfaces</h1>
    {apps.length ? <ul className="sv-app-grid">
      {apps.map((app, index) => {
        const address = appAddress(app.url);
        const name = app.name || address?.host || "이름 없는 앱";
        const contents = <><AppIcon name={name} /><span className="sv-app-name">{name}</span></>;
        return <li key={`${app.url || name}-${index}`}>
          {address
            ? <a className="sv-app" href={address.href} target="_blank" rel="noopener noreferrer" aria-label={`${name} 열기 (새 탭)`}>{contents}</a>
            : <span className="sv-app" aria-disabled="true" title="등록된 주소 없음">{contents}</span>}
        </li>;
      })}
    </ul> : <p className="sv-empty" role="status">{!hasLoaded ? "앱을 불러오는 중입니다." :
      Array.isArray(checks) ? "등록된 앱이 없습니다." : "앱 목록을 불러올 수 없습니다."}</p>}
  </section>;
}
