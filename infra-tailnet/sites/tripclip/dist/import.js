(() => {
  'use strict';
  const titles = {link:'링크에서 장소 저장',history:'방문 기록 가져오기',instagram:'인스타그램 기록 가져오기'};
  const el = (tag, text) => Object.assign(document.createElement(tag), text == null ? {} : {textContent:text});
  const button = (text, fn, primary=false) => {
    const b=el('button',text); b.type='button'; b.onclick=fn;
    if(primary) b.className='ri-primary';
    return b;
  };
  const field = (text, value='', type='text', hint='') => {
    const label=el('label',text), input=el(type==='textarea'?'textarea':'input');
    if(type!=='textarea') input.type=type;
    input.value=value; input.placeholder=hint; label.append(input);
    return {label,input};
  };
  function publicURL(raw){
    try {
      const u=new URL(raw);
      if(!/^https?:$/.test(u.protocol)||u.username||u.password||!u.hostname.includes('.')||/^(?:\d+\.){3}\d+$/.test(u.hostname)||/\.(?:local|localhost|internal)$/.test(u.hostname)) return '';
      return u.href;
    }catch{return '';}
  }
  function sourceOf(url){
    const host=new URL(url).hostname;
    if(/(^|\.)instagram\.com$/.test(host)) return 'Instagram';
    if(/(^|\.)(youtube\.com|youtu\.be)$/.test(host)) return 'YouTube';
    if(/(^|\.)google\.[a-z.]+$/.test(host)&&url.includes('/maps')||host==='maps.app.goo.gl')return 'Google Maps';
    return '블로그';
  }
  function coordinates(lat,lng) {
    if(lat==null||lng==null||String(lat).trim()===''||String(lng).trim()==='')return null;
    lat=Number(lat); lng=Number(lng);
    return Number.isFinite(lat)&&Math.abs(lat)<=90&&Number.isFinite(lng)&&Math.abs(lng)<=180?{lat,lng}:null;
  }
  function mapPlace(raw) {
    if(!publicURL(raw)||sourceOf(raw)!=='Google Maps')return null;
    const u=new URL(raw);
    let path;
    try{path=decodeURIComponent(u.pathname);}catch{path=u.pathname;}
    const name=path.match(/\/place\/([^/]+)/)?.[1]?.replace(/\+/g,' ')||u.searchParams.get('query')||u.searchParams.get('q')||'';
    const exact=path.match(/!3d(-?[\d.]+)!4d(-?[\d.]+)/)||name.match(/^(-?[\d.]+)\s*,\s*(-?[\d.]+)$/);
    const point=exact&&coordinates(exact[1],exact[2]);
    return name||point?{name:exact&&exact[0]===name?'':name,...point}:null;
  }
  // Common multilingual spellings provide exact local matches even when a geocoder is unavailable.
  const gazetteer=[
    ['교토','일본','기요미즈데라',34.99486,135.78505,'청수사|키요미즈데라|清水寺|Kiyomizu-dera|Kiyomizu Temple'],
    ['교토','일본','야사카 신사',35.00315,135.77814,'八坂神社|Yasaka-jinja|Yasaka Shrine'],
    ['교토','일본','니시키 시장',35.00502,135.76473,'니시키시장|錦市場|Nishiki Market'],
    ['교토','일본','후시미 이나리 타이샤',34.96714,135.77267,'후시미이나리|후시미 이나리 신사|伏見稲荷大社|Fushimi Inari'],
    ['교토','일본','긴카쿠지',35.02702,135.79821,'은각사|銀閣寺|Ginkaku-ji'],
    ['교토','일본','킨카쿠지',35.03937,135.72924,'금각사|긴카쿠지 금각사|金閣寺|Kinkaku-ji'],
    ['교토','일본','산주산겐도',34.98781,135.77175,'三十三間堂|Sanjusangen-do'],
    ['교토','일본','교토국립박물관',34.99071,135.77301,'교토 국립박물관|京都国立博物館|Kyoto National Museum'],
    ['교토','일본','지온인',35.00556,135.78209,'知恩院|Chion-in Temple'],
    ['교토','일본','고다이지',35.00080,135.78165,'高台寺|Kodai-ji Temple'],
    ['도쿄','일본','센소지',35.71485,139.79667,'센소지 절|浅草寺|Senso-ji'],
    // OpenStreetMap ways 173154849, 573271561 and 859751371.
    ['도쿄','일본','가미나리몬',35.71113,139.79637,'카미나리몬|雷門|Kaminarimon Gate'],
    ['도쿄','일본','호조몬',35.71393,139.79666,'호조우몬|호조몬|宝蔵門|Hozomon Gate'],
    ['도쿄','일본','나카미세 상점가',35.71239,139.79650,'나카미세|仲見世商店街|Nakamise Shopping Street'],
    ['도쿄','일본','도쿄 타워',35.65858,139.74543,'도쿄타워|東京タワー|Tokyo Tower'],
    ['도쿄','일본','도쿄 스카이트리',35.71006,139.81071,'東京スカイツリー|Tokyo Skytree'],
    ['오사카','일본','오사카성',34.68732,135.52616,'오사카 성|大阪城|Osaka Castle'],
    ['서울','대한민국','경복궁',37.57962,126.97704,'景福宮|Gyeongbokgung'],
    ['서울','대한민국','창덕궁',37.57941,126.99104,'昌德宮|Changdeokgung'],
    ['부산','대한민국','해운대해수욕장',35.15862,129.16034,'해운대 해수욕장|Haeundae Beach'],
    ['파리','프랑스','에펠탑',48.85837,2.29448,'에펠 탑|Eiffel Tower|Tour Eiffel'],
    ['파리','프랑스','루브르 박물관',48.86062,2.33764,'루브르박물관|Louvre Museum|Musée du Louvre'],
    ['런던','영국','타워 브리지',51.50546,-0.07537,'타워브리지|Tower Bridge'],
    ['로마','이탈리아','콜로세움',41.89021,12.49223,'Colosseum|Colosseo'],
    ['뉴욕','미국','자유의 여신상',40.68925,-74.04452,'Statue of Liberty']
  ];
  const normalized=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  const indexed=gazetteer.map(([city,country,name,lat,lng,aliases])=>({city,country,name,lat,lng,aliases:[name,...aliases.split('|')].map(normalized)}));
  function isTravel(url,title=''){
    const u=new URL(url);
    if(sourceOf(url)==='Google Maps'||/(^|\.)(?:tripadvisor\.[a-z.]+|lonelyplanet\.com|wikivoyage\.org|visitkorea\.or\.kr|insidekyoto\.com|japan-guide\.com|klook\.com|visitjeju\.net)$/.test(u.hostname))return true;
    let text=title+' '+u.pathname+' '+u.searchParams.toString();try{text=decodeURIComponent(text.replace(/\+/g,' '));}catch{}
    if(/여행|가볼만한|가볼 만한|맛집|관광|투어|명소|미술관|박물관|현지인 추천|여행코스|숙소|도보 코스|\b(?:itinerary|travel|sightseeing|attractions|temples?|shrines?|restaurants?|museum|things.to.do|trip.to|city.guide|vlog.in)\b/i.test(text))return true;
    const norm=normalized(text);return indexed.some(p=>p.aliases.some(n=>norm.includes(n)));
  }
  function readText(text) {
    const raw=text.includes('Markdown Content:')?text.split('Markdown Content:').slice(1).join(''):text;
    const footer=/^(?:(?:Kyoto )?Vacation Checklist|Questions\?\**\s*Ask in our|Budget:\s*$|Related (?:articles|posts|videos)|You (?:might|may) also like|Recommended (?:posts|articles|videos)|More (?:posts|stories)|관련 (?:글|게시물|영상)|이 블로그의 인기글|이 카테고리의 다른 글|이전글|다음글|함께 보면 좋은 글|추천 동영상|댓글(?:\s|$)|Copyright ©|All rights reserved)/i;
    const lines=[];
    for(const line of raw.split(/\r?\n/)){
      const label=line.trim().replace(/^[#*_►»\s]+/,'').replace(/^\[([^\]]+)\].*/,'$1');
      if(footer.test(label))break;
      if(/^(?:메뉴|전체 메뉴|홈|메뉴 열기|category|menu|navigation|skip to content|home)\s*(?:$|[>|:·])/i.test(label))continue;
      if((line.match(/\]\(https?:/g)||[]).length>2&&line.replace(/\[[^\]]*\]\([^)]*\)/g,'').replace(/[\s|·•>»–-]/g,'').length<12)continue;
      lines.push(line);
    }
    const main=lines.join('\n'), candidates=new Map();
    function add(item){
      if(!item.name)return;
      const key=normalized(item.name), old=candidates.get(key);
      if(!old||(!old.tip&&item.tip)||(!old.lat&&item.lat))candidates.set(key,{...old,...item});
    }
    function nextTip(i){
      return lines.slice(i+1,i+4).map(x=>x.trim()).find(x=>x&&!/^(?:#|!|https?:|\[|[*-]|\d+[.)])/.test(x))?.slice(0,280)||'';
    }
    for(let i=0;i<lines.length;i++){
      const line=lines[i].trim();
      if(/^#{1,5}\s+(?:(?:Kyoto )?Vacation Checklist|Related Articles|관련 게시물|이 블로그의 인기글|추천 동영상)/i.test(line))break;
      if(/\*\*Questions\?\*\*\s+Ask in our|bstatic\.com\/xdata\/images\/hotel/i.test(line))break;
      if(!line||line.length>2500||/^!\[|^URL Source:/.test(line))continue;
      const plain=line.replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/https?:\/\/\S+/g,'').replace(/[*_]/g,'').trim();
      if(/마치|비슷한 느낌|듯한 느낌|제외하고|빼고|can be reached from|nearest (?:train |subway )?station|closest station|하차 (?:후|해서)|역에서 도보/.test(plain))continue;
      const norm=normalized(plain);
      const known=indexed.filter(p=>p.aliases.some(a=>norm.includes(a)));
      for(const place of known){
        const {aliases,...item}=place;
        const tip=known.length===1&&plain.length>50?plain.slice(0,280):nextTip(i);
        add({...item,tip,verified:true});
      }
      const englishPlaces=/(?<![\p{L}])(?:[A-Z][\p{L}'’.-]+\s+){1,4}(?:National Park|Art Museum|Museum|Temple|Shrine|Castle|Park|Botanical Garden|Gardens|Palace|Market|Cathedral|Beach|Bridge|Station|Theatre|Gallery)\b/gu;
      const koreanPlaces=/([가-힣A-Za-z0-9]{2,20}\s*(?:국립박물관|미술관|박물관|수목원|해수욕장|대성당|전통시장|공원|성당|광장|궁전|전망대|폭포|신사|사원|식물원|시장))(?=[은는이가을를으로에서와과에의도쪽만,.)!\s]|$)/gu;
      for(const match of [...plain.matchAll(englishPlaces),...plain.matchAll(koreanPlaces)]){
        const name=match[0].replace(/^(?:We|At|Visit|Next|From|The)\s+/,'').trim(),n=normalized(name);
        if(!/literally ["“][^”"]*$/i.test(plain.slice(0,match.index))&&!known.some(p=>p.aliases.some(a=>n.includes(a)))&&!/^(?:근처|아름다운|여기|여기는|지나|다음|유명한|있는|멋진)\s/.test(name))add({name,tip:plain.slice(0,280)});
      }
      if(known.length)continue;
      const koreanName=plain.match(/(?:장소명|상호명|가게 이름|방문한 곳|다녀온 곳|첫 번째 장소|두 번째 장소)\s*[:：]\s*([^,.!·|\n]{2,42})/);
      if(koreanName)add({name:koreanName[1].trim(),tip:nextTip(i)});
      const entry=line.match(/^(?:#{2,5}\s+|📍\s*|(?:장소|방문지|위치)\s*[:：]\s*|\d{1,2}[.)]\s+|(?:[-*]\s+)?\d{1,2}:\d\d\s*[-–]?\s*|[-*]\s+(?=\[))(.{2,280})$/u);
      if(!entry)continue;
      const name=entry[1].replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/[*_#]/g,'').trim();
      if(!name||name.length>72||/^(?:to|until|–|~|부터)\s*\d/i.test(name)||/^(?:Hours|Closed|Admission|Typical Visit Duration|Opening Hours|Tickets|영업시간|입장료|운영 시간|주소|전화번호|지도)$/i.test(name)||/^(추천|관련 글|목차|댓글|더보기|Introduction|Contents|Related|Things to Do|Where to|How to|Access|Resources|Places to Eat|Shopping in |Best (?:Luxury|Budget|Mid-Range|Ryokan)|Getting to |Nightlife in |About |Getting made up)|Highlights$|Description$|추천 코스$|^Day\s*\d/i.test(name))continue;
      add({name,tip:nextTip(i)});
    }
    for(const match of main.matchAll(/https?:\/\/[^\s<>"')]+/g)){
      const found=mapPlace(match[0]); if(found)add(found);
    }
    return [...candidates.values()].map(item=>({...item,context:normalized(main.slice(0,12000))}));
  }
  const geoCache=new Map();let nextLookup=0,cooldownUntil=0;
  async function geo(query,active=()=>true){
    const key=normalized(query);if(geoCache.has(key))return geoCache.get(key);
    if(Date.now()<cooldownUntil)throw Error('geocoding paused');
    const now=Date.now(),at=Math.max(nextLookup,now);nextLookup=at+1150;
    if(at>now)await new Promise(resolve=>setTimeout(resolve,at-now));if(!active())throw Error('cancelled');
    const res=await fetch('https://photon.komoot.io/api/?limit=5&q='+encodeURIComponent(query),{signal:AbortSignal.timeout(5500),credentials:'omit'});
    if(!res.ok){const wait=Number(res.headers.get('Retry-After'))||60;cooldownUntil=Date.now()+Math.max(wait,10)*1000;throw Error('geocoding');}
    const features=(await res.json()).features||[];geoCache.set(key,features);return features;
  }
  function verifiedFeature(item,features){
    const name=normalized(item.name);
    const matches=features.filter(f=>{
      const p=f.properties,c=f.geometry?.coordinates||[];
      return p&&coordinates(c[1],c[0])&&normalized(p.name)===name&&(p.city||p.town||p.district)&&p.country&&p.osm_value!=='city'&&p.osm_value!=='country';
    });
    if(!matches.length)return null;
    const first=matches[0], [lng,lat]=first.geometry.coordinates,p=first.properties;
    if(matches.some(f=>Math.abs(f.geometry.coordinates[1]-lat)>.001||Math.abs(f.geometry.coordinates[0]-lng)>.001))return null;
    const knownCities={Kyoto:'교토','京都市':'교토',Tokyo:'도쿄','東京都':'도쿄',Osaka:'오사카','大阪市':'오사카',Seoul:'서울',Paris:'파리',London:'런던'};
    const city=p.city||p.town||p.district;
    const canonical=knownCities[city]||city;
    const aliases=[city,canonical,...Object.keys(knownCities).filter(k=>knownCities[k]===canonical)];
    if(!aliases.some(a=>item.context?.includes(normalized(a))))return null;
    return {...item,name:p.name,city:canonical,country:p.country,lat,lng,verified:true};
  }
  function readerURL(raw){
    const url=new URL(raw);
    if(url.hostname==='blog.naver.com')url.hostname='m.blog.naver.com';
    if(url.hostname==='youtu.be')return 'https://www.youtube.com/watch?v='+encodeURIComponent(url.pathname.slice(1));
    return url.href;
  }
  function naverPost(raw) {
    const u=new URL(raw);
    if(!['blog.naver.com','m.blog.naver.com'].includes(u.hostname))return null;
    const post=u.pathname.match(/^\/([\w.-]+)\/(\d+)\/?$/);
    const author=post?.[1]||u.searchParams.get('blogId'), id=post?.[2]||u.searchParams.get('logNo');
    return /^[\w.-]+$/.test(author||'')&&/^\d+$/.test(id||'')?{author,url:'https://m.blog.naver.com/'+author+'/'+id}:null;
  }
  const cleanText=s=>String(s||'').replace(/[\u200b-\u200d\ufeff]/g,'').replace(/\s+/g,' ').trim();
  const paraText=element=>Array.from(element?.querySelectorAll('.se-text-paragraph')||[],p=>cleanText(p.textContent)).filter(Boolean);
  function addressRegion(address,title){
    const cities=[
      ['도쿄','일본',/Tokyo|東京都|도쿄/i],['오사카','일본',/Osaka|大阪市|오사카/i],['교토','일본',/Kyoto|京都市|교토/i],['후쿠오카','일본',/Fukuoka|福岡市|후쿠오카/i],['삿포로','일본',/Sapporo|札幌市|삿포로/i],
      ['서울','대한민국',/Seoul|서울/i],['부산','대한민국',/Busan|부산/i],['제주','대한민국',/Jeju|제주/i],['파리','프랑스',/Paris|파리/i],['런던','영국',/London|런던/i]
    ];
    const match=cities.find(([, ,pattern])=>pattern.test(address));
    if(match)return {city:match[0],country:match[1]};
    const bracket=title.match(/\[([가-힣A-Za-z ]{2,18})\s*[/·]\s*([가-힣A-Za-z ]{2,24})\]/);
    if(bracket&&address.includes(bracket[1].trim()))return {city:bracket[2].trim(),country:bracket[1].trim()};
    const domestic=address.match(/^(?:대한민국\s*)?([가-힣]{2,8})(?:특별자치시|광역시|특별시|시)\s/);
    if(domestic)return {city:domestic[1],country:'대한민국'};
    return {city:'',country:''};
  }
  function naverDocument(html) {
    // A detached template keeps embedded image, iframe and script elements inert.
    const template=document.createElement('template'); template.innerHTML=html;
    const root=template.content.querySelector('.se-main-container');
    if(!root)return null;
    const title=cleanText(template.content.querySelector('meta[property="og:title"]')?.content||template.content.querySelector('title')?.textContent);
    const components=[...root.querySelectorAll('.se-component')], maps=[],cards=[];
    const paras=[];
    for(let i=0;i<components.length;i++){
      const component=components[i];
      if(component.classList.contains('se-text')||component.classList.contains('se-quotation'))paras.push(...paraText(component));
      for(const anchor of component.querySelectorAll('[data-linktype="map"][data-linkdata]')){
        try {
          const d=JSON.parse(anchor.dataset.linkdata),point=coordinates(d.latitude,d.longitude);
          if(!point||!d.name)continue;
          const region=addressRegion(String(d.address||''),title);
          maps.push({name:cleanText(d.name),...point,...region,verified:!!region.city,context:normalized(d.address||title)});
        } catch{}
      }
      const card=component.querySelector('a.se-oglink-info');
      if(!card)continue;
      const url=publicURL(card.getAttribute('href')),post=url&&naverPost(url);
      if(!post)continue;
      const label=paras.at(-1)||'',cardTitle=cleanText(card.querySelector('.se-oglink-title')?.textContent);
      if(label.length<2||label.length>45||!normalized(cardTitle).includes(normalized(label)))continue;
      const following=paraText(components[i+1]);
      const tip=following.slice(0,4).filter(l=>l.length>5&&/[.,!?요다]$/.test(l)).slice(0,3).join(' ').slice(0,220);
      const cat=/카페|커피|스콘/.test(cardTitle)?'카페':/맛집|식당|스시|이자카야|야키니쿠/.test(cardTitle)?'맛집':'명소';
      cards.push({post,label,tip,category:cat});
    }
    const tips=[];
    for(let i=0;i<paras.length;i++){
      if(!/^(?:[＊*]\s*)?(?:입장료|관람료|휴무일|운영시간|영업시간)\s*[:：]/.test(paras[i]))continue;
      tips.push(paras[i]);if(/^\d+(?:~|월|시)/.test(paras[i+1]||''))tips.push(paras[i+1]);
    }
    const summaryIndex=paras.findIndex(line=>line==='요약');
    if(summaryIndex>=0)tips.push(...paras.slice(summaryIndex+1,summaryIndex+10).filter(s=>/가능|무료|추천/.test(s)).slice(0,2));
    return {maps,cards,text:paras.join('\n'),tip:tips.join(' · ').slice(0,280),title};
  }
  async function loadNaver(post) {
    const res=await fetch('https://r.jina.ai/'+post.url,{headers:{'X-Respond-With':'html'},credentials:'omit',signal:AbortSignal.timeout(22000)});
    if(!res.ok)throw Error('공개 본문을 읽을 수 없어요.');
    return naverDocument(await res.text());
  }
  async function naverPlaces(post,active){
    const page=await loadNaver(post);if(!page)return [];
    const result=page.maps.map(m=>({...m,tip:page.tip})), captured=new Set(result.map(p=>normalized(p.name)));
    for(const card of page.cards){
      if(!active())return [];
      if(post.author!==card.post.author||post.url===card.post.url)continue;
      let maps;
      try{maps=(await loadNaver(card.post))?.maps||[];}catch{maps=[];}
      const matching=maps.filter(p=>normalized(p.name)===normalized(card.label));
      const match=matching.length===1?matching[0]:maps.length===1?maps[0]:null;
      result.push({...match,name:card.label,category:card.category,tip:card.tip,detailURL:card.post.url,context:normalized(page.title)});
      captured.add(normalized(card.label));
    }
    const prose=page.text.split('\n').filter(l=>!/^#|^(?:\d+[.)]\s*)?(?:good fortune|bad fortune)|마치|비유|비슷한 느낌|제외하고|빼고|듯한 느낌|안 갔|가지 않/.test(l)).join('\n');
    const extras=readText(prose);
    for(const item of extras){
      if(captured.has(normalized(item.name)))continue;
      if(item.verified&&page.maps.length&&page.maps.every(m=>m.city&&m.city!==item.city)&&!page.title.includes(item.city))continue;
      if(item.verified||(!result.length&&item.name.length<45)){
        const tip=item.tip&&!/^[\d:%.x/\s]+$|^전체 챕터|^\d+초$/.test(item.tip)?item.tip:'';
        result.push({...item,tip});
      }
    }
    return result;
  }
  async function extract(url,pasted='',active=()=>true){
    const post=naverPost(url);
    if(post&&!pasted){
      try{const items=await naverPlaces(post,active);if(items.length||!active())return items;}catch{}
    }
    const direct=mapPlace(url);
    if(direct){
      const known=indexed.find(p=>direct.name&&p.aliases.includes(normalized(direct.name)));
      if(known&&(!direct.lat||(Math.abs(direct.lat-known.lat)<.01&&Math.abs(direct.lng-known.lng)<.01)))return [{...known,verified:true}];
      return [direct];
    }
    let text=pasted;
    if(!text){
      try{
      const res=await fetch('https://r.jina.ai/'+readerURL(url),{signal:AbortSignal.timeout(14000),credentials:'omit'});
      if(!res.ok)throw Error('reader'); text=(await res.text()).slice(0,1000000);
      if(/Warning: Target URL returned error (401|403|404)/.test(text))text='';
      }catch(error){if(sourceOf(url)!=='YouTube')throw error;}
    }
    const result=readText(text);
    if(!result.length&&!pasted&&sourceOf(url)==='YouTube'){
      // oEmbed can still identify titled places when the video description is inaccessible.
      const res=await fetch('https://www.youtube.com/oembed?format=json&url='+encodeURIComponent(readerURL(url)),{signal:AbortSignal.timeout(5000),credentials:'omit'});
      if(res.ok)return readText((await res.json()).title||'');
    }
    return result;
  }
  function exportLinks(raw){
    const records=new Map(), add=(url,title='')=>{
      const safe=publicURL(url);
      if(safe&&!records.has(safe))records.set(safe,String(title||new URL(safe).hostname).slice(0,150));
    };
    try{
      const stack=[JSON.parse(raw)];
      while(stack.length){
        const node=stack.pop();
        if(node&&typeof node==='object'){
          for(const [key,value] of Object.entries(node)){
            if(typeof value==='object'&&value)stack.push(value);
            if(typeof value==='string')for(const m of value.matchAll(/https?:\/\/[^\s<>"']+/g))add(m[0],node.title||node.name||'');
          }
        }
      }
    }catch{
      const decode=s=>s.replace(/&(?:amp|quot|apos|lt|gt|#(x[\da-f]+|\d+));/gi,(entity,n)=>{
        if(n){const code=n[0].toLowerCase()==='x'?parseInt(n.slice(1),16):Number(n);return code<=0x10ffff?String.fromCodePoint(code):'';}
        return {'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'"}[entity.toLowerCase()]||entity;
      });
      for(const anchor of raw.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)){
        const href=anchor[1].match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
        if(href)add(decode(href[1]||href[2]||href[3]||''),decode(anchor[2].replace(/<[^>]*>/g,'')).trim());
      }
      if(records.size)return [...records.entries()];
      for(const match of raw.matchAll(/https?:\/\/[^\s<>"']+/g))add(match[0].replaceAll('&amp;','&'));
    }
    return [...records.entries()];
  }
  const style=el('style');
  style.textContent=`
  #roam-import{box-sizing:border-box;padding:0;width:min(510px,calc(100vw - 28px));max-height:88dvh;border:1px solid #deded5;border-radius:18px;background:#fffefa;color:#282b27;box-shadow:0 25px 95px #17201740;font:14px/1.55 system-ui,sans-serif;z-index:9999}
  #roam-import::backdrop{background:#141a1b65;backdrop-filter:blur(3px)}
  #roam-import .ri-wrap{padding:24px}#roam-import header{position:static;background:none;height:auto;padding:0;margin:0 0 14px;display:flex;align-items:center;justify-content:space-between;border:0;box-shadow:none}
  #roam-import h2{font:700 23px/1.4 system-ui,sans-serif;letter-spacing:-.07em;margin:0;color:#292d29}
  #roam-import p{margin:8px 0 14px;color:#60655e;font-size:13px}
  #roam-import label{display:block;font-size:13px;font-weight:650;margin:12px 0;color:#42483e}
  #roam-import input:not([type=checkbox]),#roam-import textarea,#roam-import select{box-sizing:border-box;width:100%;border:1px solid #d2d5cc;border-radius:8px;padding:10px;background:white;color:#242823;font:inherit;margin:5px 0 0}
  #roam-import textarea{resize:vertical;min-height:64px}#roam-import button{border:1px solid #d1d5cb;border-radius:8px;font:600 13px system-ui;padding:9px 13px;margin:4px 5px 3px 0;background:white;color:#343c36;cursor:pointer}
  #roam-import button.ri-primary{background:#254d40;color:white;border-color:transparent}
  #roam-import button:disabled{opacity:.55;cursor:wait}#roam-import header button{font-size:20px;line-height:1;border:0;background:transparent}
  #roam-import .ri-result{border-top:1px solid #dedfd6;margin-top:16px;padding-top:7px}
  #roam-import .ri-coords{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  #roam-import .ri-list{max-height:31vh;overflow:auto;padding:5px 0}#roam-import .ri-list button{display:block;width:98%;text-align:left;white-space:normal;overflow-wrap:anywhere}
  #roam-import details{margin:11px 0}#roam-import summary{cursor:pointer;color:#53665b}#roam-import .ri-status{min-height:1em;color:#804b30}`;
  document.head.append(style);
  window.openImport=function(mode='link', initialURL=''){
    document.querySelector('#roam-import')?.close();
    const dialog=el('dialog'); dialog.id='roam-import';
    const wrap=el('div'), head=el('header'), title=el('h2'), body=el('div'), status=el('p');
    wrap.className='ri-wrap';status.className='ri-status';status.setAttribute('role','status');
    title.id='ri-title';dialog.setAttribute('aria-labelledby',title.id);
    const close=button('×',()=>dialog.close()); close.setAttribute('aria-label','닫기');
    head.append(title,close);wrap.append(head,body,status);dialog.append(wrap);document.body.append(dialog);
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
    function view(name){body.replaceChildren();status.textContent='';title.textContent=name;}
    function archive(){
      view(titles[mode]);
      const instagram=mode==='instagram';
      body.append(el('p',instagram?'인스타그램에서 내보낸 좋아요·메시지 JSON 또는 HTML 파일을 선택하세요. 파일 속 링크는 이 기기에서 읽습니다.':'Google Takeout에서 내보낸 Chrome 방문 기록 JSON이나 북마크 HTML 파일을 선택하세요. 파일 속 링크는 이 기기에서 읽습니다.'));
      const upload=field('기록 파일','','file');upload.input.multiple=true;upload.input.accept='.json,.html,.htm,.txt';
      const list=el('div'); list.className='ri-list';body.append(upload.label,list);
      upload.input.onchange=async()=>{
        try{
          const found=new Map();
          for(const file of upload.input.files)for(const [url,title] of exportLinks(await file.text()))found.set(url,title);
          const all=[...found],rows=instagram?all:all.filter(([url,title])=>isTravel(url,title));
          list.replaceChildren();
          if(!rows.length){status.textContent=instagram?'파일에서 웹 링크를 찾지 못했어요.':'장소 이름이나 여행 단서가 있는 방문 기록을 찾지 못했어요.';return;}
          const selected=new Set();let count=0;
          const selectAll=button('전체 선택',()=>{const all=selected.size!==rows.length;selected.clear();if(all)rows.forEach(([url])=>selected.add(url));for(const box of list.querySelectorAll('input'))box.checked=all;selectAll.textContent=all?'전체 선택 해제':'전체 선택';status.textContent=selected.size+'개 선택';});
          const run=button('선택한 링크에서 장소 저장',async()=>{
            if(!selected.size){status.textContent='가져올 링크를 먼저 선택하세요.';return;}
            const queue=[...selected];const pending=[];let saved=0,alreadySaved=0;const failed=[];
            view('여행 기록에서 장소 찾기');body.append(button('가져오기 중단',()=>dialog.close()));
            for(let i=0;i<queue.length&&dialog.open;i++){
              const url=queue[i];status.textContent=(i+1)+' / '+queue.length+' 링크를 확인하고 있어요…';
              try{
                const items=await extract(url,'',()=>dialog.open);if(!items.length){failed.push(url);continue;}
                const result=await resolveAndSave(url,items);
                saved+=result.saved;alreadySaved+=result.alreadySaved;for(const item of result.pending)pending.push({...item,url});
              }catch{failed.push(url);}
            }
            if(dialog.open)summary(saved,pending,failed,alreadySaved);
          },true);
          const caption=el('p','선택한 공개 링크만 Jina Reader에서 읽습니다. 링크를 하나씩 확인하며 창을 닫으면 처리가 중단됩니다.');
          list.before(caption,selectAll,run);
          function more(){const batch=rows.slice(count,count+40);count+=batch.length;
            for(const [url,title] of batch){
              const label=el('label'),box=el('input');box.type='checkbox';
              box.checked=selected.has(url);
              box.onchange=()=>{if(box.checked)selected.add(url);else selected.delete(url);selectAll.textContent=selected.size===rows.length?'전체 선택 해제':'전체 선택';status.textContent=selected.size+'개 선택';};
              label.append(box,document.createTextNode(' '+title+' · '+url.slice(0,60)));label.style.overflowWrap='anywhere';list.append(label);
            }
            if(count<rows.length){const next=button('더 보기',()=>{next.remove();more()});list.append(next);}
          }more();upload.input.disabled=true;status.textContent=instagram?rows.length+'개 링크를 찾았어요.':'전체 '+all.length+'개 중 여행 관련 링크 '+rows.length+'개를 찾았어요.';
        }catch{status.textContent='파일을 읽을 수 없어요. JSON 또는 HTML 파일을 확인해 주세요.';}
      };
    }
    function link(start='',autoRead=false){
      view(titles.link);
      const url=field('원본 링크',start,'url','블로그, 유튜브, 인스타그램 또는 Google 지도 주소');
      const extractField=field('본문 또는 영상 설명','','textarea','장소와 방문 팁이 있는 부분을 붙여넣으세요.');
      const paste=el('details'), pasteTitle=el('summary','본문 함께 입력');paste.append(pasteTitle,extractField.label);
      const info=el('p','공개 링크는 Jina Reader로 읽습니다. 직접 입력하면 링크를 원문 읽기 서비스로 보내지 않습니다.');
      const manual=button('장소 직접 입력',()=>{
        const safe=publicURL(url.input.value.trim());
        if(!safe){status.textContent='유효한 웹 주소를 입력해 주세요.';return;}
        review(safe,[mapPlace(safe)||{}]);
      });
      const analyze=button('장소 찾아 저장',async()=>{
        const safe=publicURL(url.input.value.trim());if(!safe){status.textContent='유효한 웹 주소를 입력해 주세요.';url.input.focus();return;}
        analyze.disabled=true;status.textContent='링크에서 장소를 찾고 있어요…';
        try{
          const arr=await extract(safe,extractField.input.value.trim(),()=>dialog.open);
          if(!analyze.isConnected||!dialog.open)return;
          if(!arr.length)throw Error('empty');
          const result=await resolveAndSave(safe,arr);
          if(dialog.open&&analyze.isConnected)summary(result.saved,result.pending.map(item=>({...item,url:safe})),[],result.alreadySaved);
        }catch{
          if(!analyze.isConnected)return;
          analyze.disabled=false;paste.open=true;status.textContent='장소를 찾지 못했어요. 본문을 붙여넣거나 장소를 직접 입력해 주세요.';
        }
      },true);
      body.append(url.label,paste,info,analyze,manual);
      url.input.addEventListener('keydown',event=>{if(event.key==='Enter'&&!analyze.disabled){event.preventDefault();analyze.click();}});
      if(autoRead&&publicURL(start))queueMicrotask(()=>{if(dialog.open)analyze.click();});
      if(mode!=='link')body.append(button('기록으로 돌아가기',archive));
    }
    async function resolveAndSave(url,items){
      const pending=[],stored=new Set();let saved=0,alreadySaved=0,lookupAvailable=true,step=0;
      for(const item of [...items].sort((a,b)=>Number(!!b.verified)-Number(!!a.verified))){
        if(!dialog.open)break;
        let resolved=item.verified?item:null;
        step++;status.textContent='장소 확인 '+step+' / '+items.length+' · '+item.name;
        if(!resolved&&lookupAvailable&&item.name){
          try{resolved=verifiedFeature(item,await geo(item.name,()=>dialog.open));}catch{lookupAvailable=false;}
        }
        if(!dialog.open)break;
        if(!resolved){pending.push(item);continue;}
        const key=normalized(resolved.name)+'|'+resolved.lat.toFixed(3)+'|'+resolved.lng.toFixed(3);
        if(stored.has(key))continue;
        try{
          const result=await window.savePlace({name:resolved.name,city:resolved.city,country:resolved.country,lat:resolved.lat,lng:resolved.lng,tip:resolved.tip||'',url,urls:resolved.detailURL?[url,resolved.detailURL]:[url],category:resolved.category||'명소',source:sourceOf(url)});
          stored.add(key);if(result===false)alreadySaved++;else saved++;
        }catch{pending.push(resolved);}
      }
      return {saved,pending,alreadySaved};
    }
    function showPlaces(){
      dialog.close();
      document.dispatchEvent(new Event('tripclip-show-places'));
    }
    function summary(saved,pending,failed,alreadySaved=0){
      view('가져오기 결과');
      body.append(el('p','지도에 저장한 장소 '+saved+'개 · 위치 확인이 필요한 후보 '+pending.length+'개'));
      if(alreadySaved)body.append(el('p','이미 저장한 장소 '+alreadySaved+'곳은 한 번만 표시합니다.'));
      if(pending.length)body.append(button('후보 위치 확인',()=>review(pending[0].url,pending),true));
      if(failed.length){
        body.append(el('p','본문에서 장소를 찾기 어려운 링크 '+failed.length+'개'));
        for(const url of failed)body.append(button(new URL(url).hostname+' · 본문 입력',()=>link(url)));
      }
      body.append(button('지도에서 보기',showPlaces,!pending.length));
      if(mode!=='link')body.append(button('다른 기록 선택',archive));
    }
    function review(url,items){
      view('저장할 장소 확인');
      let index=0, saved=0;
      function edit(){
        body.replaceChildren();status.textContent='';const item=items[index];url=item.url||url;
        body.append(el('p',(index+1)+' / '+items.length+'번째 장소 · '+sourceOf(url)));
        const name=field('장소 이름',item.name||''),city=field('도시',item.city||'','','예: 교토');
        const tip=field('방문 팁',item.tip||'','textarea');
        const category=el('select');
        for(const c of ['명소','맛집','카페','쇼핑','숙소'])category.append(el('option',c));
        const catLabel=el('label','분류');catLabel.append(category);
        const lat=field('위도',item.lat??'','number'), lng=field('경도',item.lng??'','number');lat.input.step=lng.input.step='any';
        const details=el('details'), pair=el('div');pair.className='ri-coords';pair.append(lat.label,lng.label);details.append(el('summary','좌표 확인·입력'),pair);
        const matches=el('div');matches.className='ri-list';
        const search=button('지도에서 위치 찾기',async()=>{
          const query=[name.input.value,city.input.value].filter(Boolean).join(' ').trim();
          if(!query){name.input.focus();return;}
          search.disabled=true;status.textContent='위치를 검색하고 있어요…';matches.replaceChildren();
          try{
            const resp=await fetch('https://photon.komoot.io/api/?limit=5&q='+encodeURIComponent(query),{signal:AbortSignal.timeout(9000),credentials:'omit'});
            if(!resp.ok)throw Error();const {features}=await resp.json();if(!search.isConnected)return;
            for(const f of features||[]){const p=f.properties, coord=f.geometry?.coordinates;
              if(!coord||!coordinates(coord[1],coord[0]))continue;
              matches.append(button([p.name,p.city,p.country].filter(Boolean).join(' · '),()=>{
                lat.input.value=coord[1];lng.input.value=coord[0];if(!city.input.value)city.input.value=p.city||p.town||p.district||p.state||'';
                matches.replaceChildren();status.textContent='선택한 위치를 반영했어요.';
              }));
            }
            status.textContent=matches.children.length?'저장할 위치를 선택하세요.':'검색 결과가 없어요. 다른 이름을 검색하거나 좌표를 입력하세요.';
          }catch{if(search.isConnected)status.textContent='위치 검색에 연결할 수 없어요. 좌표를 직접 입력할 수 있어요.';}finally{search.disabled=false;}
        });
        const advance=()=>{index++;if(index<items.length)edit();else{
          view(saved?'장소를 저장했어요':'확인을 마쳤어요');
          body.append(el('p',saved+'개 장소를 지도에 저장했어요.'),button('지도에서 보기',showPlaces,true));
          if(mode!=='link')body.append(button('다른 기록 선택',archive));
        }};
        const save=button('지도에 저장',async()=>{
          const point=coordinates(lat.input.value,lng.input.value);
          if(!name.input.value.trim()||!city.input.value.trim()||!point){status.textContent='장소 이름과 도시를 입력하고 위치를 선택해 주세요.';if(!point)details.open=true;return;}
          save.disabled=true;try{
            const result=await window.savePlace({name:name.input.value.trim(),city:city.input.value.trim(),country:item.country||'',...point,tip:tip.input.value.trim(),url,category:category.value,source:sourceOf(url)});
            if(result!==false)saved++;advance();
          }catch{status.textContent='저장할 수 없어요. 브라우저 저장 공간을 확인해 주세요.';save.disabled=false;}
        },true);
        body.append(name.label,city.label,search,matches,details,catLabel,tip.label,save);
        if(items.length>1)body.append(button('건너뛰기',advance));
        body.append(button('링크로 돌아가기',()=>link(url)));
      }edit();
    }
    if(mode==='history'||mode==='instagram')archive();else link(typeof initialURL==='string'?initialURL:'',true);
    dialog.showModal();
  };
})();
