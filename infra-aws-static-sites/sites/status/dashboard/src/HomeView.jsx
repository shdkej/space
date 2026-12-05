import React from "react";
import { ArrowUpRight, ChevronRight, Clock3, MoveHorizontal, Pause, Play } from "lucide-react";
import { HomePlanet } from "./HomePlanet.jsx";


export function HomeView({ cards, currentMessage, loading, liveAge, hasLoaded, attentionCount,
  attentionState, onAttention, navigate, dialogOpen }) {
  const [paused, setPaused] = React.useState(false);
  const [focusRegion, setFocusRegion] = React.useState(null);
  return <>
    <section className="orbit-view" aria-labelledby="home-title">
      <div className="planet-frame">
        <HomePlanet paused={paused || dialogOpen} focusRegion={focusRegion} />
        <div className="planet-leader" aria-hidden="true" />
        <div className="planet-pin" aria-hidden="true" />
        <button className="orbit-reading" disabled={!hasLoaded} onClick={onAttention}
          aria-haspopup="dialog" aria-label={hasLoaded ? `확인 필요 ${attentionCount}건, 항목 보기` : "운영 상태 확인 중"}>
          <span className="reading-label"><i className={`reading-dot ${attentionState}`} />확인 필요</span>
          <span className="reading-value"><strong>{hasLoaded ? attentionCount : "—"}</strong><small>건</small><ChevronRight size={15} /></span>
        </button>
      </div>
      <div className="orbit-copy">
        <span className="orbit-time"><Clock3 size={13} />{loading ? "불러오는 중" : `갱신 ${liveAge}`}</span>
        <h1 id="home-title">운영 현황</h1>
        <p aria-live="polite">{currentMessage}</p>
      </div>
      <div className="orbit-controls">
        <span><MoveHorizontal size={16} aria-hidden="true" />드래그해 회전</span>
        <button aria-label={paused ? "자동 회전 재생" : "자동 회전 일시정지"} title={paused ? "자동 회전 재생" : "자동 회전 일시정지"}
          onClick={() => setPaused(!paused)}>{paused ? <Play size={13} /> : <Pause size={13} />}</button>
      </div>
    </section>
    <nav className="orbit-index" aria-label="운영 상세">
      {cards.map(({ id, label, value, note, icon: Icon }) => (
        <button key={id} onClick={() => navigate(id)}
          onFocus={() => setFocusRegion(id)} onBlur={() => setFocusRegion(null)}
          onPointerEnter={event => { if (event.pointerType !== "touch") setFocusRegion(id); }}
          onPointerLeave={() => setFocusRegion(null)}>
          <span className="orbit-index-label"><Icon size={15} />{label}</span>
          <strong>{value}</strong><small>{note}</small>
          <ArrowUpRight className="orbit-index-arrow" size={16} />
        </button>
      ))}
    </nav>
  </>;
}
