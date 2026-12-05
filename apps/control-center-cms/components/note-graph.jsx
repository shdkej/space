"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import ForceGraph from "force-graph";
import { ArrowLeft, BookOpen, Expand, Maximize, Minimize, X, ZoomIn, ZoomOut } from "lucide-react";
import { regions, starPositions } from "@/lib/note-stars";

function galaxy(notes) {
  const positions = starPositions(notes), nodes = [], links = [], byId = new Map();
  function add(id, name, note, memo, group) {
    const { x, y } = positions.get(id);
    const node = { id, name, note, memo, group, x, y, homeX:x, homeY:y, color:regions[note.path.split("/")[0]][0] };
    byId.set(id,node); nodes.push(node);
  }
  for (const note of notes) {
    add(note.path,note.name,note);
    for (const group of note.groups) for (const memo of group.items) add(memo.id,memo.name,note,memo,group);
  }
  function link(source,target,kind) {
    if (!byId.has(target)) return;
    const a=byId.get(source), b=byId.get(target);
    links.push({source,target,kind,length:Math.hypot(a.x-b.x,a.y-b.y),color:a.color});
  }
  for (const node of nodes) {
    if (node.memo) {
      link(node.note.path,node.id,"branch");
      for (const target of node.memo.headingLinks || []) link(node.id,target,"reference");
    } else for (const target of node.note.links) link(node.id,target,"file");
  }
  // Paint bright note centers last so clustered headings cannot eclipse them.
  nodes.sort((a,b)=>Number(!a.memo)-Number(!b.memo));
  return {nodes,links,byId};
}

const sprites = new Map();
function sprite(color,hub) {
  const key=color+hub;
  if (!sprites.has(key)) {
    const c=document.createElement("canvas"); c.width=c.height=64;
    const ctx=c.getContext("2d"), gradient=ctx.createRadialGradient(32,32,0,32,32,32);
    for (const [stop,value] of [[0,hub?"#fff":color],[.18,hub?"#fff":color],[.34,color+"df"],[.6,color+"49"],[1,color+"00"]]) gradient.addColorStop(stop,value);
    ctx.fillStyle=gradient; ctx.fillRect(0,0,64,64); sprites.set(key,c);
  }
  return sprites.get(key);
}

function skyForce(model) {
  const homes=new Map(model.nodes.map(n=>[n.id,{x:n.homeX,y:n.homeY}]));
  return alpha=>{
    for (const n of model.nodes) {
      const hub=model.byId.get(n.note.path), origin=homes.get(hub.id);
      const x=n.memo ? n.homeX+hub.x-origin.x : n.homeX;
      const y=n.memo ? n.homeY+hub.y-origin.y : n.homeY;
      n.vx+=(x-n.x)*alpha*.13;
      n.vy+=(y-n.y)*alpha*.13;
    }
  };
}

const duration=()=>window.matchMedia("(prefers-reduced-motion: reduce)").matches?0:450;
const camera=g=>({...g.centerAt(),k:g.zoom()});
const nodeId=end=>typeof end==="object"?end.id:end;
const radius=node=>node.memo?3.2+Math.min(1.5,Math.log1p(node.memo.text.length)/7):9+Math.min(4,node.note.links.length*.3);

export default function NoteGraph({notes,records,view,matches,openNote,renderMemo}) {
  const model=useMemo(()=>galaxy(notes),[notes]);
  const [focus,setFocus]=useState(""), [reader,setReader]=useState(""), [hover,setHover]=useState("");
  const [expanded,setExpanded]=useState(false);
  const container=useRef(null), graph=useRef(null), current=useRef(null), overview=useRef(null), returnFocus=useRef(null);
  const readerPanel=useRef(null), noteSelect=useRef(null), history=useRef([]), initialFit=useRef(false);
  const noteIds=useMemo(()=>new Set(notes.filter(note=>note.groups.some(g=>g.items.some(m=>matches(records[m.id],view)))).map(n=>n.path)),[notes,records,view,matches]);
  const selected=noteIds.has(focus)?model.byId.get(focus)?.note:null;
  const item=model.byId.get(reader);
  const visible=useMemo(()=>{
    const ids=new Set(), neighbors=new Set();
    if(selected){
      neighbors.add(selected.path);
      for(const n of notes)if(selected.links.includes(n.path)||n.links.includes(selected.path))neighbors.add(n.path);
    }
    for(const n of model.nodes){
      if(!noteIds.has(n.note.path))continue;
      if(n.memo&&!matches(records[n.id],view))continue;
      if(!selected || (n.memo?n.note===selected:neighbors.has(n.id)))ids.add(n.id);
    }
    if(selected)for(const l of model.links){
      if(l.kind!=="reference")continue;
      const a=model.byId.get(nodeId(l.source)), b=model.byId.get(nodeId(l.target));
      if((a.note===selected||b.note===selected)&&matches(records[a.id],view)&&matches(records[b.id],view)){
        ids.add(a.id);ids.add(b.id);ids.add(a.note.path);ids.add(b.note.path);
      }
    }
    return ids;
  },[model,notes,records,view,matches,noteIds,selected]);
  function move(c){
    if(!c||!graph.current)return;
    graph.current.centerAt(c.x,c.y,duration()).zoom(c.k,duration());
  }
  function choose(id){
    const g=graph.current;
    if(!g)return;
    setReader("");history.current=[];
    if(!id){ setFocus("");move(overview.current);overview.current=null;return; }
    const node=model.byId.get(id);if(!node)return;
    if(!overview.current)overview.current=camera(g);
    setFocus(id);
    const scale=Math.min(g.width(),g.height())/155;
    move({x:node.x,y:node.y,k:Math.max(2.1,Math.min(4.5,scale))});
  }
  function showReader(id){
    const n=model.byId.get(id);if(!n?.memo)return;
    if(!reader){returnFocus.current=document.activeElement;history.current=[];}
    else history.current.push(reader);
    setReader(id);
  }
  function closeReader(){
    setReader("");history.current=[];
    const target=returnFocus.current;
    requestAnimationFrame(()=>{(target?.isConnected&&target!==document.body?target:noteSelect.current)?.focus({preventScroll:true})});
  }
  current.current={model,selected,choose,showReader,closeReader,reader};
  useEffect(()=>{
    const host=container.current;
    const g=new ForceGraph(host);
    graph.current=g;
    g.width(host.clientWidth).height(host.clientHeight).backgroundColor("rgba(0,0,0,0)")
      .minZoom(.12).maxZoom(18).nodeLabel("").linkLabel("").nodeRelSize(1)
      .nodeVal(n=>radius(n)**2).enableNodeDrag(true).linkHoverPrecision(0)
      .cooldownTicks(95).d3AlphaDecay(.045).d3VelocityDecay(.44)
      .onNodeClick(n=>n.memo?current.current.showReader(n.id):current.current.choose(n.id))
      .onBackgroundClick(()=>{
        const state=current.current;
        if(state.reader)state.closeReader();else if(state.selected)state.choose("");
      })
      .onNodeHover(n=>{setHover(n?.id||"");host.style.cursor=n?"grab":""})
      .onNodeDrag(()=>{host.style.cursor="grabbing"})
      .onNodeDragEnd(n=>{
        const hub=current.current.model.byId.get(n.note.path);
        const rest=current.current.model.seeds.get(hub.id);
        n.homeX=n.memo?n.x-(hub.x-rest.x):n.x;
        n.homeY=n.memo?n.y-(hub.y-rest.y):n.y;
        host.style.cursor="grab";
      });
    g.d3Force("center",null);
    g.d3Force("charge").strength(n=>n.memo?-.19:-2.4).distanceMax(30);
    g.d3Force("link").distance(l=>Math.max(4,l.length)).strength(l=>l.kind==="branch"?.042:.007);
    const resize=new ResizeObserver(()=>{
      const {x,y}=g.centerAt();
      g.width(host.clientWidth).height(host.clientHeight).centerAt(x,y);
    });
    resize.observe(host);
    return ()=>{resize.disconnect();graph.current=null;g._destructor();host.replaceChildren()};
  },[]);
  useEffect(()=>{
    const g=graph.current;
    model.seeds=new Map(model.nodes.map(n=>[n.id,{x:n.homeX,y:n.homeY}]));
    g.d3Force("cloud",skyForce(model)).graphData(model);
    if(!initialFit.current&&model.nodes.length){
      const frame=requestAnimationFrame(()=>{g.zoomToFit(0,20);initialFit.current=true});
      return ()=>cancelAnimationFrame(frame);
    }
  },[model]);
  useEffect(()=>{
    const g=graph.current;
    g.nodeVisibility(n=>visible.has(n.id))
      .linkVisibility(l=>visible.has(nodeId(l.source))&&visible.has(nodeId(l.target)))
      .linkColor(l=>l.kind==="reference"?"#9ad5ff83":l.kind==="file"?"#b5a7ff54":l.color+"23")
      .linkWidth(l=>l.kind==="branch"?.28:.65)
      .nodeCanvasObject((n,ctx,k)=>{
        const r=radius(n),mark=records[n.id],active=n.id===reader||n.id===hover;
        ctx.drawImage(sprite(n.color,!n.memo),n.x-r,n.y-r,r*2,r*2);
        if(active||mark?.picked||mark?.uses?.length){
          ctx.beginPath();ctx.arc(n.x,n.y,r*.8,0,Math.PI*2);ctx.strokeStyle=active?"#ffffff":mark.uses?.length?"#79f5c8":"#ffce8c";ctx.lineWidth=1/k;ctx.stroke();
        }
        if(active||(!n.memo&&(n.id===selected?.path||k>2.3))){
          const label=n.name.length>45?n.name.slice(0,44)+"…":n.name;
          ctx.font=`${12/k}px system-ui`;ctx.textAlign="center";ctx.textBaseline="top";
          const w=ctx.measureText(label).width;ctx.fillStyle="#121022d9";ctx.fillRect(n.x-w/2-2/k,n.y+r*.6,w+4/k,16/k);
          ctx.fillStyle="#f3f1ff";ctx.fillText(label,n.x,n.y+r*.6);
        }
      })
      .nodePointerAreaPaint((n,color,ctx,k)=>{
        ctx.beginPath();ctx.arc(n.x,n.y,Math.max(radius(n)*.66,(n.memo?3:6)/k),0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
      });
  },[model,records,visible,selected,reader,hover]);
  useEffect(()=>{
    if(focus&&!selected)choose("");
  },[focus,selected]);
  useEffect(()=>{
    if(readerPanel.current&&reader){
      readerPanel.current.scrollTop=0;
      readerPanel.current.focus({preventScroll:true});
      const bounds=readerPanel.current.getBoundingClientRect();
      if(bounds.top<0||bounds.bottom>window.innerHeight){
        readerPanel.current.scrollIntoView({block:"nearest",behavior:duration()?"smooth":"instant"});
      }
    }
  },[reader]);
  useEffect(()=>{
    const escape=e=>{
      if(e.key!=="Escape"||document.querySelector("dialog[open]"))return;
      if(reader)closeReader();else if(focus)choose("");else if(expanded)setExpanded(false);
    };
    window.addEventListener("keydown",escape);return ()=>window.removeEventListener("keydown",escape);
  });
  function zoom(by){const g=graph.current;if(g)g.zoom(g.zoom()*by,duration())}
  const hubs=model.nodes.filter(n=>!n.memo&&visible.has(n.id));
  const linked=item?.memo?.headingLinks?.map(id=>model.byId.get(id)).filter(Boolean)||[];
  return <section className={"nm-graph ng-galaxy"+(expanded?" ng-expanded":"")} aria-label="노트와 헤딩 그래프">
    <div className="ng-toolbar"><select ref={noteSelect} aria-label="중심 노트" value={selected?.path||""} onChange={e=>choose(e.target.value)}>
      <option value="">전체 연결 보기</option>{notes.filter(n=>noteIds.has(n.path)).map(n=><option key={n.path} value={n.path}>{n.name} · {n.path.split("/")[0]}</option>)}</select>
      {selected&&<button className="ng-back" onClick={()=>choose("")}><ArrowLeft size={15}/>전체로 돌아가기</button>}
      <span>노트 {hubs.length} · 메모 {(visible.size-hubs.length).toLocaleString()}</span></div>
    <div className="ng-stage"><div ref={container} className="ng-canvas" role="img" aria-label="노트와 메모 은하. 점을 끌어 움직이거나 중심 노트와 메모 선택으로 탐색하세요."/>
      {!visible.size&&<p className="ng-empty">이 상태에 해당하는 노트가 없어요.</p>}
      <div className="ng-tools"><button aria-label="확대" onClick={()=>zoom(1.4)}><ZoomIn size={17}/></button><button aria-label="축소" onClick={()=>zoom(1/1.4)}><ZoomOut size={17}/></button>
        <button aria-label="화면에 맞추기" onClick={()=>graph.current?.zoomToFit(duration(),20,n=>visible.has(n.id))}><Maximize size={16}/></button>
        <button aria-label={expanded?"화면 줄이기":"넓게 보기"} aria-pressed={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?<Minimize size={16}/>:<Expand size={16}/>}</button></div>
      {item?.memo&&<aside ref={readerPanel} tabIndex={-1} className="ng-reader" aria-label="메모 읽기">
        <header><span>{item.note.path.split("/")[0]} / {item.note.name} / {item.group.name}</span><button aria-label="메모 닫기" onClick={closeReader}><X size={18}/></button></header>
        {renderMemo(item.memo)}
        {linked.length>0&&<div className="ng-related"><h4>이 메모가 가리키는 메모</h4>{linked.map(n=><button key={n.id} onClick={()=>showReader(n.id)}>{n.note.name} · {n.name}</button>)}</div>}
        {history.current.length>0&&<button className="ng-back" onClick={()=>setReader(history.current.pop())}><ArrowLeft size={15}/>이전 메모</button>}
      </aside>}
    </div>
    <div className="ng-key">{Object.entries(regions).map(([name,[color]])=><span key={name}><i style={{backgroundColor:color}}/>{name}</span>)}</div>
    {selected?<div className="ng-inspector"><header><div><small>{selected.path.split("/")[0]}</small><h3>{selected.name}</h3></div><button onClick={()=>openNote(selected.path)}><BookOpen size={15}/>노트 열기</button></header>
      <select aria-label="메모 바로 열기" value="" onChange={e=>showReader(e.target.value)}><option value="">메모 바로 열기</option>{selected.groups.map((g,i)=><optgroup key={i} label={g.name}>{g.items.filter(m=>visible.has(m.id)).map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</optgroup>)}</select>
      {[[hubs.filter(n=>selected.links.includes(n.id)),"이 노트가 가리키는 노트"],[hubs.filter(n=>n.note.links.includes(selected.path)),"이 노트를 가리키는 노트"]].map(([list,label])=><div className="ng-neighbors" key={label}><h4>{label}</h4>{list.length?list.map(n=><button key={n.id} onClick={()=>choose(n.id)}>{n.name}</button>):<span>없음</span>}</div>)}
    </div>:<p className="ng-help">큰 점은 노트, 작은 점은 메모예요. 점을 끌어 연결을 움직이거나 작은 점을 눌러 본문을 여세요.</p>}
  </section>;
}
