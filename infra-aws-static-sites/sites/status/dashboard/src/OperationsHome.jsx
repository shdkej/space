import React, { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, Check, ChevronRight, CircleAlert, Clock3, Cpu, Layers3, Network, Repeat2, X } from "lucide-react";
import "./operations-home.css";

const instruments = { system: Cpu, agents: Network, output: Repeat2 };
const stateNames = { ok: "정상", warn: "확인 필요", bad: "중단", none: "확인 대기" };

const signalOrder = ["bad", "warn", "none", "ok"];
const observedState = item => signalOrder.includes(item.state) ? item.state : "none";

function SignalStrip({ observations = [] }) {
  const ordered = signalOrder.flatMap(state => observations.filter(item => observedState(item) === state)).slice(0, 24);
  if (!ordered.length) return null;
  return <span className="ops-observations" aria-hidden="true">{ordered.map((item, index) =>
    <i key={index} data-state={observedState(item)} title={item.name} />
  )}</span>;
}

function signalSummary(observations = []) {
  return signalOrder.map(state => {
    const count = observations.filter(item => observedState(item) === state).length;
    return count ? `${stateNames[state]} ${count}` : null;
  }).filter(Boolean).join(" · ");
}

function Circuit({ id }) {
  return <span className={`ops-circuit ops-circuit-${id}`} aria-hidden="true">
    <i className="ops-bus" /><i className="ops-bus" /><i className="ops-bus" />
    <i className="ops-trace" /><i className="ops-trace" />
    <i className="ops-chip"><i /></i>
  </span>;
}

export function OperationsHome({ sections, hasLoaded, attentionCount, currentMessage, onAttention, navigate,
  liveAge, loading }) {
  const [selected, setSelected] = useState(null);
  const scene = useRef(null);
  const trigger = useRef(null);
  const detailTitle = useRef(null);
  const active = sections.find(section => section.id === selected);
  const alert = hasLoaded && attentionCount > 0;
  const StatusIcon = alert ? CircleAlert : hasLoaded ? Check : Clock3;

  function closeDetail() {
    setSelected(null);
    trigger.current?.focus({ preventScroll: true });
    trigger.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  useEffect(() => {
    if (!selected) return;
    detailTitle.current?.focus({ preventScroll: true });
    detailTitle.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
    const closeOnEscape = event => { if (event.key === "Escape" && !event.defaultPrevented && !document.querySelector('[role="dialog"][data-state="open"]')) closeDetail(); };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [selected]);

  function tilt(event) {
    if (event.pointerType === "touch" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = scene.current.getBoundingClientRect();
    scene.current.style.setProperty("--lean-x", `${((event.clientX - box.left) / box.width - .5) * 9}deg`);
    scene.current.style.setProperty("--lean-y", `${((event.clientY - box.top) / box.height - .5) * 7}deg`);
  }
  function resetTilt() {
    scene.current.style.removeProperty("--lean-x");
    scene.current.style.removeProperty("--lean-y");
  }
  return <section className="ops-home" aria-labelledby="ops-title">
    <div className="ops-stage" ref={scene} onPointerMove={tilt} onPointerLeave={resetTilt}>
      <div className="ops-verdict" data-alert={alert}>
        <div className="ops-kicker"><Layers3 size={15} aria-hidden="true" />운영 현황</div>
        <h1 id="ops-title" className={active ? "ops-title-compact" : undefined}>
          {hasLoaded ? <>확인할 항목 <span>{alert ? <>{attentionCount}<small>건</small></> : "없음"}</span></> : "상태 확인 중"}
        </h1>
        {active ? <section className="ops-detail" id="ops-detail" aria-labelledby="ops-detail-title">
          <div className="ops-detail-head">
            <h2 id="ops-detail-title" ref={detailTitle} tabIndex={-1}>{active.label}</h2>
            <button type="button" aria-label="상세 닫기" className="ops-close" onClick={closeDetail}><X size={17} /></button>
          </div>
          <p className="ops-detail-status" data-state={active.state}><i className="ops-led" />{active.value}</p>
          {active.details?.length ? <dl>{active.details.map((entry, index) => <div key={index}>
            <dt>{entry.label}</dt><dd>{entry.view ? <button onClick={() => navigate(entry.view)}>{entry.value}<ArrowUpRight size={12} /></button> : entry.value}</dd>
          </div>)}</dl> : <p className="ops-detail-note">{active.note}</p>}
          {active.observations?.length > 0 && <p className="ops-observation-summary">{signalSummary(active.observations)}</p>}
          <button className="ops-deep-link" onClick={() => navigate(active.id)}>{active.label} 전체 보기<ArrowUpRight size={14} /></button>
        </section> : <>
          <p className="ops-message" aria-live="polite"><StatusIcon aria-hidden="true" size={17} /><span>{currentMessage}</span></p>
          {alert && <button className="ops-attention" aria-haspopup="dialog" onClick={onAttention}>확인할 항목 보기<ArrowRight size={15} /></button>}
        </>}
      </div>
      <div className="ops-instrument" aria-label="운영 영역">
        <div className="ops-ground" aria-hidden="true" />
        {sections.map((section, index) => {
          const Icon = instruments[section.id] || Layers3;
          return <button key={section.id} type="button" className="ops-module" data-state={section.state}
            style={{ "--level": index }} aria-expanded={selected === section.id}
            aria-controls={selected === section.id ? "ops-detail" : undefined}
            onClick={event => {
              if (selected === section.id) { closeDetail(); return; }
              trigger.current = event.currentTarget;
              setSelected(section.id);
            }}>
            <span className="ops-board" aria-hidden="true">
              <span className="ops-board-top"><Circuit id={section.id} /><SignalStrip observations={section.observations} /><span className="ops-edge-light" /></span>
            </span>
            <span className="ops-nameplate">
              <span className="ops-module-name"><Icon size={14} aria-hidden="true" />{section.label}<ChevronRight size={13} /></span>
              <strong>{section.value}</strong>
              <span className="ops-module-note">{section.note}</span>
              <span className="ops-sr-only">{stateNames[section.state]} {signalSummary(section.observations)}</span>
            </span>
          </button>;
        })}
      </div>
    </div>
    <div className="ops-foot"><Clock3 size={13} aria-hidden="true" />{loading ? "상태를 불러오는 중" : `최근 갱신 · ${liveAge}`}</div>
  </section>;
}
