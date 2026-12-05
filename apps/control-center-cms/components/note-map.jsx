"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Network, Check, ChevronDown, CircleCheck, Bookmark, Layers3, List, RotateCw, X } from "lucide-react";
import "./note-map.css";

const NoteGraph = dynamic(() => import("./note-graph"), { ssr: false, loading: () => <p role="status">그래프를 여는 중이에요.</p> });

const noteHeadingLimit = 64;
const sectionHeadingLimit = 8;
const views = [
  { id: "all", label: "전체", icon: Layers3 },
  { id: "picked", label: "꺼내 둠", icon: Bookmark },
  { id: "used", label: "사용함", icon: CircleCheck },
  { id: "month", label: "이번 달", icon: Check },
];
const status = r => r?.uses?.length ? "used" : r?.picked ? "picked" : "idle";
const labels = { used: "사용함", picked: "꺼내 둠", idle: "사용 기록 없음" };
function matches(record, view) {
  if (view === "all") return true;
  if (view !== "month") return status(record) === view;
  const now = new Date();
  return record?.uses?.some(({date}) => {
    const d = new Date(date);
    return now.getFullYear() === d.getFullYear() && now.getMonth() === d.getMonth();
  });
}
async function api(path, options) {
  const response = await fetch("/api/notes" + path, {cache:"no-store", ...options});
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "다시 시도해 주세요.");
  return data;
}

function Memo({ memo, record, save, source, open }) {
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const retry = useRef(null);
  const current = status(record);
  async function write(payload) {
    setBusy(true); setError("");
    try {
      await save({id:memo.id, ...payload});
      if (payload.where) { setDraft(""); retry.current=null; }
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  function submit(event) {
    event.preventDefault();
    const where=draft.trim();
    if (!where || busy) return;
    if (retry.current?.where !== where) retry.current={where,event:crypto.randomUUID()};
    write(retry.current);
  }
  return <details className="nm-memo" open={open} data-memo-id={memo.id}><summary>
    <i className={"nm-dot "+current}/><span className="nm-memo-label">
      {source && <span className="nm-source" title={source}>{source}</span>}
      <span className="nm-memo-name" title={memo.name}>{memo.name}</span>
      {source && record?.uses?.length>0 && <span className="nm-destination" title={record.uses.at(-1).where}>사용처 · {record.uses.at(-1).where}</span>}
    </span>
    <small>{labels[current]}</small><ChevronDown size={15}/>
  </summary><div className="nm-content">
    {memo.text && <pre>{memo.text}</pre>}
    {record?.uses?.map(use=><p className="nm-history" key={use.date+use.where}><Check size={14}/><time>{new Date(use.date).toLocaleDateString("ko-KR")}</time><span>{use.where}</span></p>)}
    <form onSubmit={submit}>
      {current!=="used" && <button type="button" disabled={busy} onClick={()=>write({picked:current!=="picked"})}><Bookmark size={14}/>{current==="picked"?"꺼내 둠 해제":"꺼내 두기"}</button>}
      <input aria-label="사용처" placeholder="사용한 문서 제목이나 링크" value={draft} maxLength={2000} onChange={e=>setDraft(e.target.value)}/>
      <button type="submit" className="nm-primary" disabled={busy || !draft.trim()}>사용 기록</button>
    </form>{error && <p role="alert">{error}</p>}
  </div></details>;
}

function RecordList({ entries, records, view, save }) {
  const visible = entries.flatMap(({category, notes}) => notes.flatMap(note => note.groups.flatMap(group =>
    group.items.filter(memo => status(records[memo.id]) !== "idle" && matches(records[memo.id], view))
      .map(memo => ({memo, source: [category, note.name, ...(group.name === memo.name ? [] : [group.name])].join(" / ")}))
  )));
  if (!visible.length) {
    const messages = { all:"아직 꺼내 두거나 사용한 메모가 없어요.", picked:"꺼내 둔 메모가 없어요.", used:"아직 사용한 메모가 없어요.", month:"이번 달에 사용한 메모가 없어요." };
    return <p className="nm-empty" role="status">{messages[view]}</p>;
  }
  return <div className="nm-list">{["picked","used"].map(state=>{
    const rows=visible.filter(({memo})=>status(records[memo.id])===state);
    if(!rows.length)return null;
    return <section key={state} className="nm-category"><header><h2>{labels[state]}</h2><span>{rows.length}</span></header>
      {rows.map(({memo,source})=><Memo key={memo.id} memo={memo} source={source} record={records[memo.id]} save={save}/>)}
    </section>;
  })}</div>;
}

export function NoteMap() {
  const [catalog,setCatalog]=useState(null), [records,setRecords]=useState({});
  const [mode,setMode]=useState("map");
  useEffect(()=>{
    const initial=new URLSearchParams(window.location.search).get("view");
    if(initial==="records" || initial==="graph")setMode(initial);
  },[]);
  function selectMode(next) {
    setMode(next);
    const url=new URL(window.location.href);
    if(next==="map")url.searchParams.delete("view");else url.searchParams.set("view",next);
    window.history.replaceState(null,"",url);
  }
  const [view,setView]=useState("all"), [active,setActive]=useState(null);
  const [sourceError,setSourceError]=useState(""), [recordError,setRecordError]=useState("");
  const [reading,setReading]=useState(false), [ready,setReady]=useState(false);
  const dialog=useRef(null), startedInside=useRef(false), sequence=useRef(0), lastRecords=useRef("");
  const refresh=useCallback(async()=>{
    setReading(true);
    try {setCatalog(await api(""));setSourceError("");} catch(e){setSourceError(e.message);}
    finally{setReading(false);}
  },[]);
  const read=useCallback(async()=>{
    const order=++sequence.current;
    try {const data=await api("/records");if(order===sequence.current){const signature=JSON.stringify(data);if(signature!==lastRecords.current){lastRecords.current=signature;setRecords(data);}setRecordError("");setReady(true);}}
    catch(e){if(order===sequence.current)setRecordError(e.message);}
  },[]);
  useEffect(()=>{
    refresh();read();
    const poll=()=>{if(!document.hidden)read()};
    const timer=setInterval(poll,5000);
    window.addEventListener("focus",poll);
    return ()=>{clearInterval(timer);window.removeEventListener("focus",poll);sequence.current++;};
  },[read,refresh]);
  const notes=useMemo(()=>(catalog?.entries||[]).flatMap(c=>c.notes),[catalog]);
  const all=useMemo(()=>notes.flatMap(n=>n.groups.flatMap(g=>g.items)),[notes]);
  const [targetMemo,setTargetMemo]=useState(null);
  const selected=notes.find(n=>n.path===active);
  useEffect(()=>{
    if(!selected)return;
    const el=dialog.current;
    if(!el.open)el.showModal();
    if(targetMemo){
      const row=el.querySelector('[data-memo-id="'+targetMemo+'"]');
      if(row){row.open=true;const summary=row.querySelector("summary");summary.focus({preventScroll:true});summary.scrollIntoView({block:"center"});}
    }
  },[selected,targetMemo]);
  async function save(payload){
    await api("/records",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
    await read();
  }
  return <section className="nm">
    <div className="nm-overview"><div className="nm-total"><strong>{catalog?all.length.toLocaleString():"—"}</strong><span>개의 메모</span></div>
      <p>{catalog?`주제 ${catalog.entries.length}개 · 노트 ${notes.length}개`:"원본을 읽는 중"}</p>
      <button className="nm-reload" aria-label="지도 새로고침" title="지도 새로고침" disabled={reading} onClick={()=>{refresh();read()}}><RotateCw size={16} className={reading?"animate-spin":""}/></button>
    </div>
    <div className="nm-mode" role="group" aria-label="보기 방식">
      <button aria-pressed={mode==="map"} onClick={()=>selectMode("map")}><Layers3 size={15}/>전체 지도</button>
      <button aria-pressed={mode==="records"} onClick={()=>selectMode("records")}><List size={15}/>기록 모아보기</button>
      <button aria-pressed={mode==="graph"} onClick={()=>selectMode("graph")}><Network size={15}/>그래프</button>
    </div>
    <div className="nm-controls" aria-label="표시할 메모">{views.map(({id,label,icon:Icon})=>
      <button key={id} aria-pressed={view===id} onClick={()=>setView(id)}><Icon size={14}/>{label}
        {id!=="all" && ready && <span>{all.filter(m=>matches(records[m.id],id)).length}</span>}</button>)}
    </div>
    {(sourceError||recordError||catalog?.stale) && <p role="status" className="nm-alert">{sourceError||recordError||"Git 연결을 기다리는 동안 마지막 지도를 표시합니다."}</p>}
    {mode==="records" && catalog && ready && <RecordList entries={catalog.entries} records={records} view={view} save={save}/>}
    {mode==="records" && !ready && !recordError && <p role="status" className="nm-empty">기록을 불러오는 중이에요.</p>}
    {mode==="graph" && catalog && <NoteGraph notes={notes} records={records} view={view} matches={matches} renderMemo={memo=><Memo key={memo.id} memo={memo} record={records[memo.id]} save={save} open/>} openNote={(path,id)=>{setTargetMemo(id||null);setActive(path)}}/>}
    {mode==="map" && catalog?.entries.map(({category,notes:groupNotes})=><section key={category} className="nm-category">
      <header><h2>{category}</h2><span>{groupNotes.length}</span></header>
      <div className="nm-grid">{groupNotes.map(note=>{
        const items=note.groups.flatMap(g=>g.items), matching=items.filter(m=>matches(records[m.id],view)).length;
        const overLimit = note.headingCount > noteHeadingLimit;
        return <button key={note.path} className={"nm-card"+(overLimit ? " nm-over-limit" : "")+(!matching && view!=="all"?" subdued":"")} onClick={()=>setActive(note.path)} title={note.name}>
          <b>{note.name}</b>
          <span className="nm-points">{note.groups.filter(group=>group.items.length).map((group,i)=>{
            const crowded = group.headingCount > sectionHeadingLimit;
            const description = crowded ? group.name+" · 하위 헤더 "+group.headingCount+"개" : undefined;
            return <span key={i} className={crowded ? "nm-section-limit" : undefined} title={description}>
              {crowded && <span className="sr-only">{description}</span>}
              {group.items.map(m=><i aria-hidden key={m.id} className={"nm-dot "+status(records[m.id])+(!matches(records[m.id],view)?" faded":"")}/>)}
            </span>;
          })}</span>
          {overLimit && <span className="nm-limit-count">헤더 {note.headingCount}/{noteHeadingLimit}</span>}
          <small>{view==="all"?items.length+"개":matching+" / "+items.length}</small></button>;
      })}</div>
    </section>)}
    <dialog className="nm-dialog" ref={dialog} aria-labelledby="nm-title" onClose={()=>{setActive(null);setTargetMemo(null)}}
      onPointerDown={e=>{startedInside.current=!!e.target.closest(".nm-sheet")}}
      onClick={e=>{if(e.target===e.currentTarget&&!startedInside.current)dialog.current.close()}}>
      {selected && <><section className="nm-sheet"><header><small>{selected.path.split("/")[0]}</small><h2 id="nm-title" title={selected.name}>{selected.name}</h2></header>
        <div className="nm-sections">{selected.groups.map((group,i)=><section key={i}>
          <h3 className={group.headingCount > sectionHeadingLimit ? "nm-heading-over-limit" : undefined}>
            <span className="nm-heading-name" title={group.name}>{group.name}</span>
            {Number.isInteger(group.headingCount) && <span className="nm-heading-count">
              하위 헤더 {group.headingCount}/{sectionHeadingLimit}{group.headingCount > sectionHeadingLimit && " · 초과"}
            </span>}
          </h3>
          {group.items.map(m=><Memo key={m.id} memo={m} record={records[m.id]} save={save}/>)}
        </section>)}</div>
      </section><button autoFocus className="nm-close" aria-label="닫기" onClick={()=>dialog.current.close()}><X size={22}/></button></>}
    </dialog>
  </section>;
}
