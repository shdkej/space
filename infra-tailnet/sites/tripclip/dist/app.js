const $=id=>document.getElementById(id);
const paths={logo:'<path d="m3 6 6-3 7 3 5-3v15l-5 3-7-3-6 3z" fill="currentColor" stroke="none"/><path d="m9 3 0 15m7-12v15" stroke="#fff" stroke-width="1.2"/>',map:'<path d="m3 5 6-2 6 3 6-3v16l-6 2-6-3-6 3zM9 3v15m6-12v15"/>',bookmark:'<path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z"/>',pin:'<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0z"/><circle cx="12" cy="10" r="2.3"/>',plug:'<path d="m9 15 6-6m-7 4-2 2a3.5 3.5 0 0 0 5 5l3-3m-4-10 3-3a3.5 3.5 0 0 1 5 5l-2 2"/>',plus:'<path d="M12 5v14M5 12h14"/>',folder:'<path d="M3 7V5h7l2 2h9v12H3z"/>',focus:'<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/><circle cx="12" cy="12" r="2.5"/>',sort:'<path d="M4 6h16M4 12h10M4 18h5"/>',compass:'<circle cx="12" cy="12" r="9"/><path d="m15 8-2 6-5 2 2-6z"/>',move:'<path d="M3 12h18M12 3v18m-3-15 3-3 3 3m-9 3-3 3 3 3m12-6 3 3-3 3m-9 3 3 3 3-3"/>'};
paths.clip='<path d="m9 14 6.3-7a2.25 2.25 0 0 1 3.4 3l-8.4 9.3a4.2 4.2 0 0 1-6.3-5.6L13 3.8a3.9 3.9 0 0 1 5.8 5.2l-8.5 9.4"/>';
paths.history='<path d="M4 10a8 8 0 1 1 1.5 7M4 4v6h6m2-3v5l3 2"/>';
paths.chevron='<path d="m6 9 6 6 6-6"/>';
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24">'+paths[k]+'</svg>';
document.querySelectorAll('[data-i]').forEach(el=>el.innerHTML=icon(el.dataset.i));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const countries={'교토':'일본','도쿄':'일본','서울':'대한민국','파리':'프랑스'};
const seed=[
 ['교토','기요미즈데라',34.99486,135.78505,'명소','이른 아침, 본당에서 교토 시내 내려다보기','블로그'],
 ['교토','% 아라비카 교토 히가시야마',34.99842,135.77896,'카페','야사카의 탑을 보고 내려오는 길에 커피 한 잔','Instagram'],
 ['교토','니시키 시장',35.005,135.7648,'맛집','시장 골목에서 두부 요리와 꼬치 맛보기','블로그'],
 ['교토','기온 하나미코지',35.0028,135.7752,'명소','해 질 무렵 마치야가 늘어선 골목 걷기','블로그'],
 ['교토','야사카 신사',35.0036,135.7785,'명소','붉은 서문에서 시작하는 기온 산책','블로그'],
 ['교토','가모가와 강변',35.009,135.7715,'산책','산조 대교 아래 강변을 따라 천천히 걷기','Instagram'],
 ['도쿄','센소지',35.7148,139.7967,'명소','가미나리몬에서 본당까지 걷기','블로그'],
 ['도쿄','우에노 공원',35.7154,139.773,'산책','연못을 따라 산책하기','YouTube'],
 ['서울','북촌 한옥마을',37.5825,126.9836,'명소','북촌 골목과 한옥 지붕 풍경 담기','블로그'],
 ['서울','경복궁',37.5796,126.977,'명소','광화문을 지나 궁궐 산책하기','Instagram'],
 ['파리','에펠탑',48.8584,2.2945,'명소','센강에서 바라보는 에펠탑','블로그'],
 ['파리','뤽상부르 공원',48.8462,2.3372,'산책','정원 의자에서 오후 보내기','Instagram']
].map(([city,name,lat,lng,category,tip,source],i)=>({id:'ex'+i,city,country:countries[city],name,lat,lng,category,tip,source,demo:true,url:({0:'https://www.japan-guide.com/e/e3901.html',2:'https://www.japan-guide.com/e/e3931.html',4:'https://www.japan-guide.com/e/e3902.html'})[i]}));
let saved;try{saved=JSON.parse(localStorage.getItem('tripclip-places-v1')||'[]');if(!Array.isArray(saved))saved=[]}catch{saved=[]}
const key=p=>JSON.stringify([p.city,p.country||'']);
const norm=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
const nearby=(a,b)=>key(a)===key(b)&&norm(a.name)===norm(b.name)&&Math.abs(a.lat-b.lat)<.005&&Math.abs(a.lng-b.lng)<.005;
let demo=!saved.length;
let filter='전체', sort=false;
function personalCity(){
  const last=localStorage.getItem('tripclip-city');
  return saved.some(p=>key(p)===last)?last:(saved.length?key(saved[0]):null);
}
let current=demo?key(seed[0]):personalCity();
const places=()=>demo?seed:saved;
const group=()=>places().filter(p=>key(p)===current);
const tones={명소:'#466e57',맛집:'#a45b36',카페:'#876441',산책:'#427482',쇼핑:'#836283'};
let pins=[], tick=0;
function scheduleLayout(){
  if(!tick)tick=requestAnimationFrame(()=>{tick=0;layout()});
}
const atlas=createAtlas(scheduleLayout,(hasTilt,tilted)=>{
  $('tilt').hidden=!hasTilt;
  $('tilt').setAttribute('aria-pressed',String(tilted));
});

function closePanels(){
  $('regions').hidden=true;
  $('listPanel').hidden=true;
  $('chooseCity').setAttribute('aria-expanded','false');
  $('listToggle').setAttribute('aria-expanded','false');
  scheduleLayout();
}
function togglePanel(id,button){
  const wasHidden=$(id).hidden;
  closePanels();
  if(wasHidden){
    $(id).hidden=false;
    button.setAttribute('aria-expanded','true');
    $(id).querySelector('.closepanel').focus({preventScroll:true});
  }
  scheduleLayout();
}
$('chooseCity').onclick=()=>togglePanel('regions',$('chooseCity'));
$('listToggle').onclick=()=>togglePanel('listPanel',$('listToggle'));
document.querySelectorAll('.closepanel').forEach(button=>button.onclick=()=>{
  const trigger=button.closest('#regions')?$('chooseCity'):$('listToggle');
  closePanels();trigger.focus({preventScroll:true});
});
document.addEventListener('atlas-background-click',closePanels);
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!document.querySelector('dialog[open]')){
    if(!$('regions').hidden)$('chooseCity').focus();
    if(!$('listPanel').hidden)$('listToggle').focus();
    closePanels();
  }
});

function selectCity(k){
  current=k;filter='전체';
  if(!demo&&k)localStorage.setItem('tripclip-city',k);
  const rows=places(), cityRow=group()[0];
  $('sourceMode').textContent=demo?'예시 지도':'내 여행 지도';
  $('country').textContent=cityRow?.country||'저장한 장소 없음';
  $('cityTitle').textContent=cityRow?.city||'내 지도';
  $('switchMode').textContent=demo?'내 지도로 돌아가기':'예시 지도 둘러보기';
  $('cities').replaceChildren();
  for(const id of new Set(rows.map(key))){
    const [city,country]=JSON.parse(id);
    const tab=document.createElement('button');
    tab.className=id===k?'on':'';
    tab.setAttribute('aria-pressed',String(id===k));
    tab.textContent=[city,country].filter(Boolean).join(' · ');
    tab.onclick=()=>{closePanels();selectCity(id)};
    $('cities').append(tab);
  }
  const categories=['전체',...new Set(group().map(p=>p.category))];
  $('filters').replaceChildren();
  for(const category of categories){
    const b=document.createElement('button');b.textContent=category;
    b.onclick=()=>{filter=category;rebuildPins()};
    $('filters').append(b);
  }
  rebuildPins();
  if(cityRow)atlas.fit(group());
}
$('switchMode').onclick=()=>{
  demo=!demo;closePanels();selectCity(demo?key(seed[0]):personalCity());
};
$('fit').onclick=()=>atlas.fit(group());
$('zoomIn').onclick=()=>atlas.zoom(1);
$('zoomOut').onclick=()=>atlas.zoom(-1);
$('tilt').onclick=()=>atlas.tilt();
$('sort').onclick=()=>{sort=!sort;$('sort').textContent=sort?'이름순':'기본순';lastList='';scheduleLayout()};

function show(html,detail=false){
  const modal=$('modal');modal.classList.toggle('place-detail',detail);
  const opener=document.activeElement;
  const body=$('dialogBody');body.innerHTML=html;
  const title=body.querySelector('h2');title.id='modalTitle';title.tabIndex=-1;
  $('close').setAttribute('aria-label',title.textContent+' 닫기');
  modal.addEventListener('close',()=>{
    if(!document.querySelector('dialog[open]')){
      const target=opener?.isConnected&&opener.getClientRects().length?opener:$('chooseCity');
      target.focus({preventScroll:true});
    }
  },{once:true});
  modal.showModal();title.focus({preventScroll:true});
}
$('close').onclick=()=>$('modal').close();
$('modal').onclick=event=>{if(event.target===$('modal'))$('modal').close()};
function details(p){
  const urls=[...new Set([p.url,...(p.urls||[])].filter(Boolean))];
  const links=urls.flatMap((u,i)=>{
    try{const parsed=new URL(u);if(!['http:','https:'].includes(parsed.protocol))return [];}
    catch{return []}
    return '<a target="_blank" rel="noopener noreferrer" href="'+esc(u)+'">'+(i?'연결된 상세 글 보기':'원문 보기')+'</a>';
  }).join('');
  show('<small>'+esc([p.country,p.city,p.category].filter(Boolean).join(' · '))+'</small><h2>'+esc(p.name)+'</h2><p>'+esc(p.tip||'')+'</p>'+links+
    '<a target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&query='+p.lat+','+p.lng+'">Google 지도에서 열기 ↗</a>'+
    (p.demo?'<small>예시 지도에 담긴 장소입니다.</small>':'<button id="removePlace" class="bare">저장한 장소 삭제</button>'),true);
  if(!p.demo)$('removePlace').onclick=()=>{
    if(!confirm('이 장소를 내 스크랩에서 삭제할까요?'))return;
    const updated=saved.filter(q=>q.id!==p.id);
    localStorage.setItem('tripclip-places-v1',JSON.stringify(updated));saved=updated;
    $('modal').close();selectCity(personalCity());
  };
}

let lastList='';
function rebuildPins(){
  $('labels').replaceChildren();lastList='';
  Array.from($('filters').children).forEach(b=>{b.className=b.textContent===filter?'on':''});
  pins=group().filter(p=>filter==='전체'||p.category===filter).map(p=>{
    const anchor=document.createElement('div');anchor.className='anchor';
    anchor.style.setProperty('--tone',tones[p.category]||'#4e685d');
    anchor.innerHTML='<span class="stem"></span><span class="anchor-dot"></span><button class="nameplate" aria-label="'+esc(p.name)+'"><span class="legend-dot"></span><span>'+esc(p.name)+'</span></button>';
    const plate=anchor.querySelector('button');plate.onclick=()=>details(p);
    $('labels').append(anchor);
    return {p,anchor,plate,stem:anchor.firstChild};
  });
  scheduleLayout();
}
function overlaps(a,b){
  return Math.max(0,Math.min(a.r,b.r)-Math.max(a.l,b.l))*Math.max(0,Math.min(a.b,b.b)-Math.max(a.t,b.t));
}
function layout(){
  const width=$('scene').clientWidth,height=$('scene').clientHeight;
  const boxes=[...document.querySelectorAll('#toolbar>*,#dock,.maptools,.sheet:not([hidden])')].map(el=>{
    const r=el.getBoundingClientRect();return {l:r.left-5,t:r.top-5,r:r.right+5,b:r.bottom+5};
  });
  const visible=[];
  for(const {p,anchor,plate,stem} of pins){
    const {x,y}=atlas.project(p);
    const inside=x>=0&&x<=width&&y>=0&&y<=height;
    anchor.hidden=!inside;if(!inside)continue;
    visible.push(p);
    anchor.style.transform='translate('+x+'px,'+y+'px)';
    const w=plate.offsetWidth,h=plate.offsetHeight;
    const options=[[-w/2,-h-16],[12,-h-8],[-w-12,-h-8],[10,10],[-w-10,10],[-w/2,-h-50],[-w/2,45],[22,-h-69],[-w-22,-h-69]];
    let best,score=Infinity;
    for(const [dx,dy] of options){
      const l=Math.min(width-w-6,Math.max(6,x+dx)),t=Math.min(height-h-18,Math.max(6,y+dy));
      const box={l:l-3,t:t-3,r:l+w+3,b:t+h+3};
      const penalty=boxes.reduce((n,v)=>n+overlaps(box,v),0)+Math.abs(x+dx-l)+Math.abs(y+dy-t);
      if(penalty<score){best={l,t,box};score=penalty}
      if(!penalty)break;
    }
    boxes.push(best.box);
    const dx=best.l-x,dy=best.t-y;
    plate.style.left=dx+'px';plate.style.top=dy+'px';
    const ex=Math.max(dx+5,Math.min(0,dx+w-5)),ey=Math.max(dy,Math.min(0,dy+h));
    stem.style.width=Math.hypot(ex,ey)+'px';stem.style.transform='rotate('+Math.atan2(ey,ex)+'rad)';
  }
  $('count').textContent=visible.length;
  $('listCount').textContent=visible.length+'곳';
  if(!$('listPanel').hidden)renderList(visible);
}
function renderList(items){
  const ordered=sort?[...items].sort((a,b)=>a.name.localeCompare(b.name,'ko')):items;
  const signature=JSON.stringify([current,demo,sort,ordered.map(p=>p.id)]);
  if(signature===lastList)return;
  lastList=signature;$('cards').replaceChildren();
  for(const p of ordered){
    const b=document.createElement('button');b.className='place';b.onclick=()=>details(p);
    b.innerHTML='<h3>'+esc(p.name)+'</h3><p>'+esc(p.tip||p.city)+'</p><small>'+esc(p.category)+' · '+esc(p.source||'블로그')+'</small>';
    $('cards').append(b);
  }
  if(!ordered.length){
    const text=document.createElement('p');text.className='empty';
    text.textContent=saved.length||demo?'이 범위에 장소가 없습니다. 전체 보기로 돌아가세요.':'여행 링크를 넣으면 내 장소가 여기에 모입니다.';
    $('cards').append(text);
  }
}
$('integrate').onclick=()=>{show('<h2>기록 가져오기</h2><p>내보낸 파일에서 여행 관련 링크를 찾아 장소로 저장하세요.</p><details><summary>Chrome 방문 기록 연결</summary><p>확장 파일을 풀고 Chrome 확장 프로그램 관리에서 개발자 모드를 켠 뒤 폴더를 로드하세요. 이 페이지를 새로고침하고 확장 버튼에서 기간을 선택할 수 있습니다.</p><a download href="tripclip-chrome.zip">Chrome 확장 다운로드</a></details><button class="choice" data-mode="history">방문 기록 파일 가져오기</button><button class="choice" data-mode="instagram">인스타그램 좋아요 · DM 가져오기</button>');document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{$('modal').close();window.openImport(b.dataset.mode)})};
const cityAliases={'Kyoto':'교토','京都市':'교토','京都':'교토','Tokyo':'도쿄','Tokyo Metropolis':'도쿄','Seoul':'서울','Paris':'파리'};
window.savePlace=p=>{p={...p};p.city=cityAliases[p.city]||p.city||'미분류';p.country=countries[p.city]||p.country||'';p.category=p.category||'명소';p.lat=Number(p.lat);p.lng=Number(p.lng);if(!p.name||!Number.isFinite(p.lat)||!Number.isFinite(p.lng))throw Error('장소 좌표를 확인해 주세요.');const existing=saved.find(q=>nearby(p,q));if(existing&&[existing.url,...(existing.urls||[])].includes(p.url)&&(!p.tip||existing.tip?.includes(p.tip)))return false;const next=existing?{...existing,urls:[...new Set([...(existing.urls||[]),...(p.urls||[]),existing.url,p.url].filter(Boolean))],tip:[...new Set([existing.tip,p.tip].filter(Boolean))].join('\n') }:{...p,id:crypto.randomUUID()};const updated=[next,...saved.filter(q=>q!==existing)];localStorage.setItem('tripclip-places-v1',JSON.stringify(updated));saved=updated;demo=false;selectCity(key(next))};
$('quick').onsubmit=e=>{e.preventDefault();window.openImport('link',$('quick').elements.url.value.trim())};
document.addEventListener('tripclip-history-import',e=>{
  if(typeof e.detail!=='string')return;
  if($('modal').open)$('modal').close();
  window.openImport('history');
  const input=document.querySelector('#roam-import input[type=file]');
  if(!input)return;
  const transfer=new DataTransfer();
  transfer.items.add(new File([e.detail],'여행-방문-기록.json',{type:'application/json'}));
  input.files=transfer.files;
  input.dispatchEvent(new Event('change'));
});

document.addEventListener('tripclip-show-places',()=>{
  demo=false;closePanels();selectCity(personalCity());
});
selectCity(current);
window.addEventListener('resize',scheduleLayout);
