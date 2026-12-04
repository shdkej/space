"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, CircleCheck, Bookmark, Layers3, RotateCw, X } from "lucide-react";
import "./note-map.css";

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

function Memo({ memo, record, save }) {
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
  return <details className="nm-memo"><summary>
    <i className={"nm-dot "+current}/><span className="nm-memo-name" title={memo.name}>{memo.name}</span>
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

export function NoteMap() {
  const [catalog,setCatalog]=useState(null), [records,setRecords]=useState({});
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
  const selected=notes.find(n=>n.path===active);
  useEffect(()=>{if(selected && !dialog.current.open)dialog.current.showModal();},[selected]);
  async function save(payload){
    await api("/records",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
    await read();
  }
  return <section className="nm">
    <div className="nm-overview"><div className="nm-total"><strong>{catalog?all.length.toLocaleString():"—"}</strong><span>개의 메모</span></div>
      <p>{catalog?`주제 ${catalog.entries.length}개 · 노트 ${notes.length}개`:"원본을 읽는 중"}</p>
      <button className="nm-reload" aria-label="지도 새로고침" title="지도 새로고침" disabled={reading} onClick={()=>{refresh();read()}}><RotateCw size={16} className={reading?"animate-spin":""}/></button>
    </div>
    <div className="nm-controls" aria-label="표시할 메모">{views.map(({id,label,icon:Icon})=>
      <button key={id} aria-pressed={view===id} onClick={()=>setView(id)}><Icon size={14}/>{label}
        {id!=="all" && ready && <span>{all.filter(m=>matches(records[m.id],id)).length}</span>}</button>)}
    </div>
    {(sourceError||recordError||catalog?.stale) && <p role="status" className="nm-alert">{sourceError||recordError||"Git 연결을 기다리는 동안 마지막 지도를 표시합니다."}</p>}
    {catalog?.entries.map(({category,notes:groupNotes})=><section key={category} className="nm-category">
      <header><h2>{category}</h2><span>{groupNotes.length}</span></header>
      <div className="nm-grid">{groupNotes.map(note=>{
        const items=note.groups.flatMap(g=>g.items), matching=items.filter(m=>matches(records[m.id],view)).length;
        return <button key={note.path} className={"nm-card"+(!matching && view!=="all"?" subdued":"")} onClick={()=>setActive(note.path)} title={note.name}>
          <b>{note.name}</b><span className="nm-points" aria-hidden>{note.groups.map((g,i)=><span key={i}>{g.items.map(m=><i key={m.id} className={"nm-dot "+status(records[m.id])+(!matches(records[m.id],view)?" faded":"")}/>)}</span>)}</span>
          <small>{view==="all"?items.length+"개":matching+" / "+items.length}</small></button>;
      })}</div>
    </section>)}
    <dialog className="nm-dialog" ref={dialog} aria-labelledby="nm-title" onClose={()=>setActive(null)}
      onPointerDown={e=>{startedInside.current=!!e.target.closest(".nm-sheet")}}
      onClick={e=>{if(e.target===e.currentTarget&&!startedInside.current)dialog.current.close()}}>
      {selected && <><section className="nm-sheet"><header><small>{selected.path.split("/")[0]}</small><h2 id="nm-title" title={selected.name}>{selected.name}</h2></header>
        <div className="nm-sections">{selected.groups.map((group,i)=><section key={i}><h3 title={group.name}>{group.name}</h3>{group.items.map(m=><Memo key={m.id} memo={m} record={records[m.id]} save={save}/>)}</section>)}</div>
      </section><button autoFocus className="nm-close" aria-label="닫기" onClick={()=>dialog.current.close()}><X size={22}/></button></>}
    </dialog>
  </section>;
}
