"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import cytoscape from "cytoscape";
import { BookOpen, Expand, Maximize, Minimize, ZoomIn, ZoomOut } from "lucide-react";
import { regions, starPositions } from "@/lib/note-stars";

const sprites=new Map();
function glow(color,hub){
  const key=color+hub;
  if(!sprites.has(key)){
    const c=document.createElement("canvas");c.width=c.height=64;
    const ctx=c.getContext("2d"),g=ctx.createRadialGradient(32,32,0,32,32,32);
    g.addColorStop(0,hub?"#ffffff":color);g.addColorStop(.13,hub?"#fff7ff":color);
    g.addColorStop(.26,color+"e8");g.addColorStop(.46,color+"58");g.addColorStop(1,color+"00");
    ctx.fillStyle=g;ctx.fillRect(0,0,64,64);sprites.set(key,c.toDataURL());
  }
  return sprites.get(key);
}
const styles=[
  {selector:"node",style:{width:"data(size)",height:"data(size)","background-opacity":0,
    "background-image":ele=>glow(ele.data("color"),ele.hasClass("hub")),"background-fit":"contain","background-clip":"none",
    "overlay-opacity":0,"font-family":"system-ui","font-size":12,color:"#edeafa","text-valign":"bottom","text-margin-y":1,
    "text-background-color":"#0d0a1b","text-background-opacity":.75,"text-background-padding":2}},
  {selector:".hub",style:{"z-index":3,label:"data(label)","min-zoomed-font-size":26}},
  {selector:".local.hub",style:{"min-zoomed-font-size":7}},
  {selector:"node:active",style:{"overlay-opacity":.16,"overlay-color":"#ffffff"}},
  {selector:"edge",style:{width:.65,"line-color":"#b4a0fb",opacity:.28,"curve-style":"bezier","overlay-opacity":0}},
  {selector:".reference",style:{"line-color":"#a0e0ff",opacity:.42,width:.9}},
  {selector:".branch",style:{width:.42,"line-color":"data(color)",opacity:.13,"curve-style":"straight"}},
  {selector:"edge.local:not(.branch)",style:{opacity:.85,"target-arrow-shape":"triangle","target-arrow-color":"#b6b1e6","arrow-scale":.55}},
  {selector:"node.hovered",style:{label:"data(label)","min-zoomed-font-size":0,"z-index":10}},
];

function galaxy(notes,records,view,matches,positions,focus){
  const visible=notes.filter(n=>view==="all"||n.groups.some(g=>g.items.some(m=>matches(records[m.id],view))));
  const selected=visible.find(n=>n.path===focus);
  const outgoing=visible.filter(n=>selected?.links.includes(n.path));
  const incoming=visible.filter(n=>n.links.includes(selected?.path));
  const neighbors=new Set([...outgoing,...incoming]);
  const hubs=selected?[selected,...neighbors]:visible;
  const hubIds=new Set(hubs.map(n=>n.path));
  const stars=[], lines=[], memos=new Map(), owners=new Map();
  for(const n of visible)for(const g of n.groups)for(const m of g.items)if(matches(records[m.id],view))owners.set(m.id,n);
  const linkedIds=new Set();
  if(selected)for(const n of visible)for(const g of n.groups)for(const m of g.items){
    if(!owners.has(m.id))continue;
    for(const id of m.headingLinks||[])if(owners.has(id)&&(n===selected||owners.get(id)===selected)){
      linkedIds.add(id);linkedIds.add(m.id);
    }
  }
  const link=(source,target,classes,color)=>lines.push({data:{source,target,color},classes});
  for(const n of hubs){
    const [color]=regions[n.path.split("/")[0]];
    stars.push({data:{id:n.path,label:n.name,color,size:17+Math.min(12,n.links.length)},position:positions.get(n.path),classes:selected?"hub local":"hub"});
    for(const to of n.links)if(hubIds.has(to)&&(!selected||n===selected||to===selected.path))link(n.path,to,selected?"file local":"file",color);
  }
  for(const n of visible){
    const [color]=regions[n.path.split("/")[0]];
    for(const group of n.groups)for(const m of group.items){
      if(!owners.has(m.id)||(selected&&n!==selected&&!linkedIds.has(m.id)))continue;
      memos.set(m.id,{memo:m,note:n,group});
      const marked=records[m.id]?.picked||records[m.id]?.uses?.length;
      const size=(marked?11:4.5)+Math.min(6,Math.log2(1+m.text.length)/2);
      stars.push({data:{id:m.id,label:m.name,color,size},position:positions.get(m.id),classes:"memo"});
      if(hubIds.has(n.path))link(n.path,m.id,"branch",color);
    }
  }
  for(const [id,{memo}] of memos)for(const target of memo.headingLinks||[])if(memos.has(target))link(id,target,"reference"+(selected?" local":""),"#a0e0ff");
  // Bring the chosen note's own stars together; arrange adjacent notes outside its cloud.
  if(selected){
    const ring=[...new Set([...hubs.filter(n=>n!==selected),...[...memos.values()].map(v=>v.note).filter(n=>n!==selected)])];
    const anchors=new Map(ring.map((n,i)=>{const a=(i/Math.max(ring.length,1))*Math.PI*2-.7;return [n.path,{x:170*Math.cos(a),y:150*Math.sin(a)}]}));
    for(const star of stars){
      const owner=memos.get(star.data.id)?.note.path||star.data.id;
      const base=positions.get(owner), anchor=anchors.get(owner)||{x:0,y:0};
      star.position={x:anchor.x+(star.position.x-base.x)*1.3,y:anchor.y+(star.position.y-base.y)*1.3};
    }
  }
  return {visible,selected,incoming,outgoing,memos,elements:[...lines,...stars],hubCount:hubs.length};
}

export default function NoteGraph({notes,records,view,matches,openNote}){
  const [focus,setFocus]=useState(""),[expanded,setExpanded]=useState(false),[hover,setHover]=useState("");
  const canvas=useRef(null),graph=useRef(null),onOpen=useRef(openNote);onOpen.current=openNote;
  const positions=useMemo(()=>starPositions(notes),[notes]);
  const data=useMemo(()=>galaxy(notes,records,view,matches,positions,focus),[notes,records,view,matches,positions,focus]);
  const {visible,selected,incoming,outgoing,memos,elements}=data;
  useEffect(()=>{
    if(!elements.length)return;
    const container=canvas.current;
    const cy=cytoscape({container,elements,style:styles,autoungrabify:true,boxSelectionEnabled:false,
      minZoom:.1,maxZoom:12,layout:{name:"preset",fit:true,padding:25}});
    graph.current=cy;
    cy.on("tap","node",e=>{
      const id=e.target.id(),item=memos.get(id);
      if(item)onOpen.current(item.note.path,id);else setFocus(id);
    });
    cy.on("mouseover","node",e=>{e.target.addClass("hovered");setHover(e.target.data("label"))});
    cy.on("mouseout","node",e=>{e.target.removeClass("hovered");setHover("")});
    const observer=new ResizeObserver(()=>{cy.resize();cy.fit(undefined,25)});
    observer.observe(container);
    return ()=>{observer.disconnect();cy.destroy();graph.current=null};
  },[elements,memos]);
  useEffect(()=>{
    if(!expanded)return;
    const exit=e=>{if(e.key==="Escape"&&!document.querySelector("dialog[open]"))setExpanded(false)};
    window.addEventListener("keydown",exit);return ()=>window.removeEventListener("keydown",exit);
  },[expanded]);
  function zoom(factor){const cy=graph.current;if(cy)cy.zoom({level:cy.zoom()*factor,renderedPosition:{x:cy.width()/2,y:cy.height()/2}})}
  return <section className={"nm-graph ng-galaxy"+(expanded?" ng-expanded":"")} aria-label="노트와 헤딩 그래프">
    <div className="ng-toolbar"><select aria-label="중심 노트" value={selected?.path||""} onChange={e=>setFocus(e.target.value)}>
      <option value="">전체 연결 보기</option>{visible.map(n=><option key={n.path} value={n.path}>{n.name} · {n.path.split("/")[0]}</option>)}</select>
      <span>노트 {data.hubCount} · 메모 {memos.size.toLocaleString()}</span></div>
    {elements.length>0?<div className="ng-stage"><div ref={canvas} className="ng-canvas" role="img" aria-label="카테고리별 노트와 메모. 중심 노트와 메모 선택으로도 탐색할 수 있습니다."/>
      <div className="ng-tools"><button aria-label="확대" onClick={()=>zoom(1.4)}><ZoomIn size={17}/></button><button aria-label="축소" onClick={()=>zoom(1/1.4)}><ZoomOut size={17}/></button><button aria-label="화면에 맞추기" onClick={()=>graph.current?.fit(undefined,25)}><Maximize size={16}/></button><button aria-label={expanded?"화면 줄이기":"넓게 보기"} aria-pressed={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?<Minimize size={16}/>:<Expand size={16}/>}</button></div>
      {hover&&<span className="ng-hover">{hover}</span>}</div>:<p className="nm-empty">이 상태에 해당하는 노트가 없어요.</p>}
    <div className="ng-key">{Object.entries(regions).map(([name,[color]])=><span key={name}><i style={{backgroundColor:color}}/>{name}</span>)}</div>
    {selected?<div className="ng-inspector"><header><div><small>{selected.path.split("/")[0]}</small><h3>{selected.name}</h3></div><button onClick={()=>openNote(selected.path)}><BookOpen size={15}/>노트 열기</button></header>
      <select aria-label="메모 바로 열기" value="" onChange={e=>{const item=memos.get(e.target.value);if(item)openNote(item.note.path,item.memo.id)}}>
        <option value="">메모 바로 열기</option>{selected.groups.map((g,i)=><optgroup key={i} label={g.name}>{g.items.filter(m=>memos.has(m.id)).map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</optgroup>)}</select>
      {[[outgoing,"이 노트가 가리키는 노트"],[incoming,"이 노트를 가리키는 노트"]].map(([list,label])=><div key={label} className="ng-neighbors"><h4>{label}</h4>{list.length?list.map(n=><button key={n.path} onClick={()=>setFocus(n.path)}>{n.name}</button>):<span>없음</span>}</div>)}
    </div>:<p className="ng-help">큰 점은 노트, 작은 점은 메모예요. 큰 점을 눌러 주변을 살펴보거나 작은 점을 눌러 본문을 여세요.</p>}
  </section>;
}
