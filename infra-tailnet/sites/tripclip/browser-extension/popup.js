const statusText=document.getElementById('status');
function travelRecord(record){
  let url;
  try{url=new URL(record.url)}catch{return false}
  if(!['https:','http:'].includes(url.protocol)||url.password||url.username)return false;
  if(/^(?:docs|drive|calendar|mail|accounts)\.google\.|(^|\.)(?:slack\.com|notion\.so|outlook\.com)$/.test(url.hostname)||/\/(?:account|login|messages|inbox|checkout|payment|search)(?:\/|$)/i.test(url.pathname)||[...url.searchParams.keys()].some(k=>/token|signature|password|auth|session/i.test(k)))return false;
  let evidence=record.title+' '+url.pathname;try{evidence=decodeURIComponent(evidence)}catch{}
  return /여행|맛집|명소|관광|숙소|호텔|박물관|미술관|가볼\s?만한|온천|카페\s?투어|교토|에펠탑|경복궁|itinerary|city.guide|things.to.do|travel.guide|temple|museum|sightseeing|restaurant/i.test(evidence)||/(^|\.)(?:japan-guide\.com|insidekyoto\.com|tripadvisor\.com|wikivoyage\.org)$/.test(url.hostname)||(/(^|\.)google\.[a-z.]+$/.test(url.hostname)&&url.pathname.startsWith('/maps/place/'));
}
document.getElementById('read').onclick=async function(){
  this.disabled=true;
  try{
    if(!await chrome.permissions.request({permissions:['history']})){statusText.textContent='방문 기록 읽기 권한이 필요합니다.';return}
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    try{await chrome.tabs.sendMessage(tab.id,{type:'tripclip-ready'})}catch{statusText.textContent='Tripclip 탭을 열거나 새로고침한 뒤 다시 실행하세요.';return}
    const startTime=Date.now()-Number(document.getElementById('days').value)*86400000;
    let endTime=Date.now();const links=new Map();
    while(endTime>=startTime){
      const rows=await chrome.history.search({text:'',startTime,endTime,maxResults:1000});
      for(const row of rows)if(travelRecord(row))links.set(row.url,{title:row.title||'',url:row.url});
      if(rows.length<1000)break;
      const next=Math.min(...rows.map(r=>r.lastVisitTime))-1;
      if(!Number.isFinite(next)||next>=endTime)break;
      endTime=next;
    }
    if(!links.size){statusText.textContent='이 기간에 여행 관련 방문 기록이 없습니다.';return}
    await chrome.tabs.sendMessage(tab.id,{type:'tripclip-records',records:[...links.values()]});
    statusText.textContent=links.size+'개의 여행 링크를 찾았습니다. Tripclip에서 확인하세요.';
  }catch{statusText.textContent='방문 기록을 읽지 못했습니다. 권한과 활성 탭을 확인하세요.'}finally{this.disabled=false}
};
