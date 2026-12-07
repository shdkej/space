const $=id=>document.getElementById(id);
const paths={logo:'<path d="m3 6 6-3 7 3 5-3v15l-5 3-7-3-6 3z" fill="currentColor" stroke="none"/><path d="m9 3 0 15m7-12v15" stroke="#fff" stroke-width="1.2"/>',map:'<path d="m3 5 6-2 6 3 6-3v16l-6 2-6-3-6 3zM9 3v15m6-12v15"/>',bookmark:'<path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z"/>',pin:'<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0z"/><circle cx="12" cy="10" r="2.3"/>',plug:'<path d="m9 15 6-6m-7 4-2 2a3.5 3.5 0 0 0 5 5l3-3m-4-10 3-3a3.5 3.5 0 0 1 5 5l-2 2"/>',plus:'<path d="M12 5v14M5 12h14"/>',folder:'<path d="M3 7V5h7l2 2h9v12H3z"/>',focus:'<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/><circle cx="12" cy="12" r="2.5"/>',sort:'<path d="M4 6h16M4 12h10M4 18h5"/>',compass:'<circle cx="12" cy="12" r="9"/><path d="m15 8-2 6-5 2 2-6z"/>',move:'<path d="M3 12h18M12 3v18m-3-15 3-3 3 3m-9 3-3 3 3 3m12-6 3 3-3 3m-9 3 3 3 3-3"/>'};
paths.clip='<path d="m9 14 6.3-7a2.25 2.25 0 0 1 3.4 3l-8.4 9.3a4.2 4.2 0 0 1-6.3-5.6L13 3.8a3.9 3.9 0 0 1 5.8 5.2l-8.5 9.4"/>';
paths.history='<path d="M4 10a8 8 0 1 1 1.5 7M4 4v6h6m2-3v5l3 2"/>';
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24">'+paths[k]+'</svg>';
document.querySelectorAll('[data-i]').forEach(el=>el.innerHTML=icon(el.dataset.i));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const guideImages={kiyomizu:'https://www.japan-guide.com/g18/3901_top.jpg',nishiki:'https://www.japan-guide.com/g18/3931_top.jpg',yasaka:'https://www.japan-guide.com/g18/3902_top.jpg'};
const cities={'교토':['Kyoto','일본','JAPAN','kyoto',35.001,135.772],'도쿄':['Tokyo','일본','JAPAN','tokyo',35.68,139.76],'서울':['Seoul','대한민국','KOREA','seoul',37.57,126.98],'파리':['Paris','프랑스','FRANCE','paris',48.86,2.35]};
const seed=[
 ['교토','기요미즈데라',34.99486,135.78505,'명소','이른 아침, 본당에서 교토 시내 내려다보기','블로그','kiyomizu'],
 ['교토','% 아라비카 교토 히가시야마',34.99842,135.77896,'카페','야사카의 탑을 보고 내려오는 길에 커피 한 잔','Instagram','coffee'],
 ['교토','니시키 시장',35.005,135.7648,'맛집','시장 골목에서 두부 요리와 꼬치 맛보기','블로그','nishiki'],
 ['교토','기온 하나미코지',35.0028,135.7752,'명소','해 질 무렵 마치야가 늘어선 골목 걷기','블로그','kyoto'],
 ['교토','야사카 신사',35.0036,135.7785,'명소','붉은 서문에서 시작하는 기온 산책','블로그','yasaka'],
 ['교토','가모가와 강변',35.009,135.7715,'산책','산조 대교 아래 강변을 따라 천천히 걷기','Instagram',''],
 ['도쿄','센소지',35.7148,139.7967,'명소','가미나리몬에서 본당까지 걷기','블로그','tokyo'],
 ['도쿄','우에노 공원',35.7154,139.773,'산책','연못을 따라 산책하기','YouTube',''],
 ['서울','북촌 한옥마을',37.5825,126.9836,'명소','북촌 골목과 한옥 지붕 풍경 담기','블로그','seoul'],
 ['서울','경복궁',37.5796,126.977,'명소','광화문을 지나 궁궐 산책하기','Instagram',''],
 ['파리','에펠탑',48.8584,2.2945,'명소','센강에서 바라보는 에펠탑','블로그','paris'],
 ['파리','뤽상부르 공원',48.8462,2.3372,'산책','정원 의자에서 오후 보내기','Instagram','']
].map(([city,name,lat,lng,category,tip,source,img],i)=>({id:'ex'+i,city,country:cities[city][1],name,lat,lng,category,tip,source,img,demo:true,url:({0:'https://www.japan-guide.com/e/e3901.html',2:'https://www.japan-guide.com/e/e3931.html',4:'https://www.japan-guide.com/e/e3902.html'})[i]}));
let saved;try{saved=JSON.parse(localStorage.getItem('tripclip-places-v1')||'[]');if(!Array.isArray(saved))saved=[]}catch{saved=[]}
const key=p=>JSON.stringify([p.city,p.country||'']);
const norm=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
const nearby=(a,b)=>key(a)===key(b)&&norm(a.name)===norm(b.name)&&Math.abs(a.lat-b.lat)<.005&&Math.abs(a.lng-b.lng)<.005;
let demo=false,filter='전체',sort=false,archive=false;
const places=()=>demo?seed:saved;
function personalCity(){
  const last=localStorage.getItem('tripclip-city');
  return saved.some(p=>key(p)===last)?last:(saved.length?key(saved[0]):null);
}
let current=personalCity();
const group=()=>places().filter(p=>key(p)===current);
const map=L.map('map',{zoomControl:false,scrollWheelZoom:false,zoomSnap:.25,maxZoom:19});L.control.zoom({position:'bottomright'}).addTo(map);
L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',{attribution:'Tiles © Esri',maxNativeZoom:19}).addTo(map);
const markers=L.layerGroup().addTo(map);
function fit(){const g=group();if(g.length)map.fitBounds(L.latLngBounds(g.map(p=>[p.lat,p.lng])),{padding:[44,42],maxZoom:15,animate:false})}
function selectCity(k){
  current=k;
  filter='전체';
  if(!demo&&k)localStorage.setItem('tripclip-city',k);
  const rows=places(), empty=!rows.length;
  $('collectionTitle').textContent=demo?'예시 여행 지도':'내가 저장한 장소';
  $('total').textContent=rows.length;
  $('back').hidden=!demo;
  $('welcome').hidden=!empty;
  $('collectionData').hidden=empty;
  $('examples').hidden=demo;
  $('cities').replaceChildren();
  for(const cityKey of new Set(rows.map(key))){
    const [city,country]=JSON.parse(cityKey);
    const tab=document.createElement('button');
    tab.className=cityKey===k?'on':'';
    tab.setAttribute('aria-pressed',String(cityKey===k));
    tab.textContent=[city,country].filter(Boolean).join(' · ');
    tab.onclick=()=>selectCity(cityKey);
    $('cities').append(tab);
  }
  if(empty){markers.clearLayers();return}
  if(!archive){map.invalidateSize();fit()}
  render();
}
function openExample(city){
  demo=true;
  selectCity(key(seed.find(p=>p.city===city)));
  document.querySelector('.collection').scrollIntoView({block:'start'});
}
$('atlasExample').onclick=()=>{
  show('<h2>교토 예시 지도</h2><p>기요미즈데라에서 니시키 시장까지, 한 도시에 모아 둔 장소 6곳을 살펴보세요.</p><button class="choice" id="openKyoto">교토 지도 펼치기</button>');
  $('openKyoto').onclick=()=>{$('modal').close();openExample('교토')};
};
$('back').onclick=()=>{demo=false;selectCity(personalCity())};
for(const [city,meta] of Object.entries(cities)){
  const card=document.createElement('button');
  card.className='sample';
  card.innerHTML='<img alt="" src="assets/'+meta[3]+'.jpg"><span><small>'+esc(meta[1])+'</small><strong>'+esc(city)+'</strong></span><i aria-hidden="true">↗</i>';
  card.setAttribute('aria-label',city+' 예시 지도 보기');
  card.onclick=()=>openExample(city);
  $('samples').append(card);
}
function details(p){let links='';for(const u of new Set([...(p.urls||[]),p.url].filter(Boolean))){if(/^https?:\/\//i.test(u))links+='<a target="_blank" rel="noopener noreferrer" href="'+esc(u)+'">원문 보기 · '+esc(new URL(u).hostname)+'</a>'}show('<h2>'+esc(p.name)+'</h2><small>'+esc([p.country,p.city,p.category].filter(Boolean).join(' · '))+'</small><p>'+esc(p.tip)+'</p>'+links+'<a target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&query='+p.lat+','+p.lng+'">Google 지도에서 열기 ↗</a>' +(p.demo?'<small>장소와 팁을 보여주는 예시 스크랩입니다.</small>':'<button id="removePlace" class="bare">저장한 장소 삭제</button>'));if(!p.demo)$('removePlace').onclick=()=>{if(!confirm('이 장소를 내 스크랩에서 삭제할까요?'))return;const updated=saved.filter(q=>q.id!==p.id);localStorage.setItem('tripclip-places-v1',JSON.stringify(updated));saved=updated;$('modal').close();selectCity(personalCity())}}
function show(html){$('dialogBody').innerHTML=html;$('modal').showModal()}$('close').onclick=()=>$('modal').close();$('modal').onclick=e=>{if(e.target===$('modal'))$('modal').close()};
function render(){const g=group();if(!g.length)return;const cats=['전체',...new Set(g.map(p=>p.category))];$('filters').replaceChildren();cats.forEach(c=>{let b=document.createElement('button');b.textContent=c;b.className=c===filter?'on':'';b.onclick=()=>{filter=c;render()};$('filters').append(b)});markers.clearLayers();const eligible=g.filter(p=>filter==='전체'||filter===p.category);let visible=eligible.filter(p=>archive||map.getBounds().contains([p.lat,p.lng]));if(sort)visible.sort((a,b)=>a.name.localeCompare(b.name,'ko'));$('count').textContent=visible.length;$('cards').replaceChildren();
 for(const p of eligible){const n=g.indexOf(p)+1;const marker=L.marker([p.lat,p.lng],{icon:L.divIcon({className:'',html:'<div class="pin"><b>'+n+'</b></div>',iconSize:[29,29],iconAnchor:[14,32]}),title:p.name}).addTo(markers);marker.bindTooltip(esc(p.name),{permanent:true,direction:n%2?'right':'left',offset:[n%2?13:-13,-16],className:'pinlabel'});marker.on('click',()=>details(p))}
 for(const p of visible){const card=document.createElement('button');card.className='place';const src=p.source||'블로그';card.innerHTML='<div class="thumbnail">'+(p.img?'<img referrerpolicy="no-referrer" src="'+esc(guideImages[p.img]||'assets/'+p.img+'.jpg')+'" alt="">':'<div class="noimage">'+icon('pin')+'</div>')+'<span class="num">'+String(g.indexOf(p)+1).padStart(2,'0')+'</span></div><div class="placeText"><h3>'+esc(p.name)+'</h3><p>'+esc(p.tip||p.city)+'</p><div class="tags"><span class="tag '+({명소:'sight',맛집:'food',카페:'cafe'}[p.category]||'')+'">'+esc(p.category)+'</span><span class="source" style="--source:'+(/youtube/i.test(src)?'#cb5248':/instagram/i.test(src)?'#b76c93':'#669569')+'">'+esc(src)+'</span></div></div><span class="rowmark">'+icon('bookmark')+'</span>';card.onclick=()=>details(p);$('cards').append(card)}
 if(!visible.length){const e=document.createElement('div');e.className='empty';e.textContent='이 지도 범위에 저장된 장소가 없습니다.';$('cards').append(e)}}
function mode(all){archive=all;document.querySelector('.workspace').classList.toggle('archives',all);$('mapTab').classList.toggle('active',!all);$('allTab').classList.toggle('active',all);$('listtitle').textContent=all?'지역 전체 스크랩':'지도 안의 장소';if(!all){map.invalidateSize();fit()}render()}
$('allTab').onclick=()=>mode(true);$('mapTab').onclick=()=>mode(false);$('fit').onclick=fit;$('sort').onclick=()=>{sort=!sort;$('sort').querySelector('span').textContent=sort?'이름순':'기본순';render()};$('integrate').onclick=()=>{show('<h2>기록 가져오기</h2><p>내보낸 파일에서 여행 관련 링크를 찾아 장소로 저장하세요.</p><details><summary>Chrome 방문 기록 연결</summary><p>확장 파일을 풀고 Chrome 확장 프로그램 관리에서 개발자 모드를 켠 뒤 폴더를 로드하세요. 이 페이지를 새로고침하고 확장 버튼에서 기간을 선택할 수 있습니다.</p><a download href="tripclip-chrome.zip">Chrome 확장 다운로드</a></details><button class="choice" data-mode="history">방문 기록 파일 가져오기</button><button class="choice" data-mode="instagram">인스타그램 좋아요 · DM 가져오기</button>');document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{$('modal').close();window.openImport(b.dataset.mode)})};
const cityAliases={'Kyoto':'교토','京都市':'교토','京都':'교토','Tokyo':'도쿄','Tokyo Metropolis':'도쿄','Seoul':'서울','Paris':'파리'};
window.savePlace=p=>{p={...p};p.city=cityAliases[p.city]||p.city||'미분류';p.country=cities[p.city]?.[1]||p.country||'';p.category=p.category||'명소';p.lat=Number(p.lat);p.lng=Number(p.lng);if(!p.name||!Number.isFinite(p.lat)||!Number.isFinite(p.lng))throw Error('장소 좌표를 확인해 주세요.');const existing=saved.find(q=>nearby(p,q));if(existing&&[existing.url,...(existing.urls||[])].includes(p.url)&&(!p.tip||existing.tip?.includes(p.tip)))return false;const next=existing?{...existing,urls:[...new Set([...(existing.urls||[]),...(p.urls||[]),existing.url,p.url].filter(Boolean))],tip:[...new Set([existing.tip,p.tip].filter(Boolean))].join('\n') }:{...p,id:crypto.randomUUID()};const updated=[next,...saved.filter(q=>q!==existing)];localStorage.setItem('tripclip-places-v1',JSON.stringify(updated));saved=updated;demo=false;selectCity(key(next))};
selectCity(current);map.on('moveend',render);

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
  demo=false;
  selectCity(personalCity());
  mode(false);
  document.querySelector('.collection').scrollIntoView({block:'start'});
});
