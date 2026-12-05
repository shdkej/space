"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import cytoscape from "cytoscape";
import { Maximize, ZoomIn, ZoomOut, BookOpen } from "lucide-react";

function styles(canvas) {
  const computed = getComputedStyle(canvas);
  const tone = name => "hsl(" + computed.getPropertyValue("--"+name).trim().replace(/\s+/g,",") + ")";
  return [
    {selector:"node",style:{
      "background-color":tone("primary"),width:"data(size)",height:"data(size)",
      label:"data(label)","font-size":13,color:tone("foreground"),"font-family":"system-ui",
      "min-zoomed-font-size":8,"text-valign":"bottom","text-margin-y":4,
      "text-background-color":tone("card"),"text-background-opacity":0.88,"text-background-padding":2,
    }},
    {selector:"node.picked",style:{"background-color":tone("warn"),shape:"round-rectangle"}},
    {selector:"node.used",style:{"background-color":tone("ok")}},
    {selector:"node.focus",style:{"border-width":4,"border-color":tone("foreground"),"font-weight":700,"min-zoomed-font-size":0}},
    {selector:"edge",style:{width:1.2,"curve-style":"bezier","line-color":tone("muted-foreground"),
      "target-arrow-color":tone("muted-foreground"),"target-arrow-shape":"triangle","arrow-scale":0.8,opacity:0.42}},
  ];
}

export default function NoteGraph({ notes, records, view, matches, openNote }) {
  const [focus,setFocus]=useState("");
  const canvas=useRef(null), graph=useRef(null);
  const visible=useMemo(()=>notes.filter(note=>view==="all" || note.groups.some(g=>g.items.some(m=>matches(records[m.id],view)))),[notes,records,view,matches]);
  const selected=visible.find(n=>n.path===focus);
  const outgoing=visible.filter(n=>selected?.links?.includes(n.path));
  const incoming=visible.filter(n=>n.links?.includes(selected?.path));
  const {elements, nodeCount, edgeCount}=useMemo(()=>{
    const neighbors=new Set(selected ? [selected.path,...(selected.links||[]),...visible.filter(n=>n.links?.includes(selected.path)).map(n=>n.path)] : []);
    const subset=selected ? visible.filter(n=>neighbors.has(n.path)) : visible;
    const ids=new Set(subset.map(n=>n.path));
    const edges=subset.flatMap(note=>(note.links||[]).filter(to=>ids.has(to)&&(!selected || to===selected.path || note===selected)).map(to=>({data:{source:note.path,target:to}})));
    const degrees=new Map();
    for(const {data} of edges)for(const id of [data.source,data.target])degrees.set(id,(degrees.get(id)||0)+1);
    const nodes=subset.map((n,i)=>{
      const memos=n.groups.flatMap(g=>g.items);
      const used=memos.some(m=>records[m.id]?.uses?.length);
      const picked=memos.some(m=>records[m.id]?.picked);
      const phase=view==="picked"&&picked?"picked":used?"used":picked?"picked":"";
      const angle=i*Math.PI*(3-Math.sqrt(5)),radius=38*Math.sqrt(i);
      return {data:{id:n.path,label:n.name,size:17+Math.min(18,(degrees.get(n.path)||0)*1.4)},
        classes:[phase,n===selected?"focus":""].join(" "),position:{x:radius*Math.cos(angle),y:radius*Math.sin(angle)}};
    });
    return {elements:[...nodes,...edges],nodeCount:nodes.length,edgeCount:edges.length};
  },[visible,records,selected,view]);

  useEffect(()=>{
    if(!elements.length)return;
    const container=canvas.current;
    const cy=cytoscape({container,elements,style:styles(container),minZoom:0.08,maxZoom:4,
      layout:{name:"cose",animate:false,randomize:false,fit:true,padding:28,idealEdgeLength:110,nodeRepulsion:8500,
        componentSpacing:55,nodeDimensionsIncludeLabels:true,numIter:420}});
    graph.current=cy;
    cy.on("tap","node",event=>setFocus(event.target.id()));
    const observer=new ResizeObserver(()=>{cy.resize();cy.fit(undefined,28)});
    observer.observe(container);
    const theme=new MutationObserver(()=>cy.style(styles(container)));
    theme.observe(document.documentElement,{attributes:true,attributeFilter:["class"]});
    return ()=>{observer.disconnect();theme.disconnect();graph.current=null;cy.destroy()};
  },[elements]);
  const zoom=factor=>{const cy=graph.current;if(cy)cy.zoom({level:cy.zoom()*factor,renderedPosition:{x:cy.width()/2,y:cy.height()/2}})};
  return <section className="nm-graph" aria-label="노트 연결 그래프">
    <div className="ng-toolbar"><select aria-label="중심 노트" value={selected?.path||""} onChange={e=>setFocus(e.target.value)}>
      <option value="">전체 연결 보기</option>{visible.map(n=><option key={n.path} value={n.path}>{n.name} · {n.path.split("/")[0]}</option>)}</select>
      <span>노트 {nodeCount}개 · 연결 {edgeCount}개</span></div>
    {nodeCount>0 ? <div className="ng-stage"><div ref={canvas} className="ng-canvas" role="img" aria-label="화살표는 원본에서 참조한 노트를 가리킵니다. 중심 노트 선택으로도 탐색할 수 있습니다."/>
      <div className="ng-tools"><button aria-label="확대" onClick={()=>zoom(1.35)}><ZoomIn size={17}/></button><button aria-label="축소" onClick={()=>zoom(1/1.35)}><ZoomOut size={17}/></button><button aria-label="화면에 맞추기" onClick={()=>graph.current?.fit(undefined,28)}><Maximize size={16}/></button></div></div>
      : <p className="nm-empty">이 상태에 해당하는 노트가 없어요.</p>}
    {selected ? <div className="ng-inspector"><header><div><small>{selected.path.split("/")[0]}</small><h3>{selected.name}</h3></div><button onClick={()=>openNote(selected.path)}><BookOpen size={15}/>노트 열기</button></header>
      {[[outgoing,"이 노트가 가리키는 노트"],[incoming,"이 노트를 가리키는 노트"]].map(([list,label])=><div key={label} className="ng-neighbors"><h4>{label}</h4>
        {list.length ? list.map(n=><button key={n.path} onClick={()=>setFocus(n.path)}>{n.name}</button>) : <span>없음</span>}</div>)}
    </div>:nodeCount>0 && <p className="ng-help">점을 누르면 직접 연결된 노트가 보입니다. 화살표는 링크가 가리키는 방향이에요.</p>}
  </section>;
}
