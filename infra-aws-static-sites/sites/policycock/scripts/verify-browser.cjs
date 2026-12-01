const {chromium}=require('playwright-core');
const {spawn}=require('node:child_process');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const port=4187, base=`http://127.0.0.1:${port}`;
const server=spawn('python3',['-m','http.server',String(port),'--directory',path.join(root,'dist'),'--bind','127.0.0.1'],{stdio:'ignore'});
const results=[];
const pass=label=>{results.push(label);console.log('PASS',label)};
(async()=>{
  let browser;
  try{
    for(let i=0;i<50;i++){
      try{if((await fetch(base)).ok)break;}catch{}
      await new Promise(r=>setTimeout(r,100));
    }
    browser=process.env.BROWSER_CDP
      ? await chromium.connectOverCDP(process.env.BROWSER_CDP)
      : await chromium.launch({executablePath:process.env.CHROME_PATH||'/opt/google/chrome/chrome',headless:true,args:['--no-sandbox']});
    const context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true});
    // Isolate HTML/storage regressions from GPU setup; verify-scene covers the integrated scene.
    await context.route('**/policy-scene.js',route=>route.abort());
    const page=await context.newPage();
    const errors=[], external=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(!r.url().startsWith(base))external.push(r.url())});
    await page.goto(base);await page.evaluate(()=>document.fonts.ready);
    assert.equal(await page.locator('.person').count(),10);
    const sheet=page.locator('#state-map .state-sheet');
    const nodes=sheet.locator('.state-node[data-state]');
    const stateDialog=page.locator('#state-policy-dialog');
    assert.equal(await sheet.count(),1);
    const stateIds=await nodes.evaluateAll(items=>items.map(n=>n.dataset.state));
    assert.ok(stateIds.length>=9);
    assert.equal(new Set(stateIds).size,stateIds.length,'unique state nodes');
    const stateNames=await nodes.locator('strong').allInnerTexts();
    assert.ok(stateNames.every(name=>name.trim()));
    const stateCases=[];
    for(let i=0;i<stateIds.length;i++){
      const node=nodes.nth(i);
      if(i===0){
        await node.focus();await page.keyboard.press('Enter');
      }else{
        await node.click();
      }
      await stateDialog.waitFor({state:'visible'});
      const cases=stateDialog.locator('.state-policy-case:visible');
      const count=await cases.count();
      assert.ok(count>=2 && count<=3,stateIds[i]+' policy case count: '+count);
      const caseTitles=await cases.locator('h4').allInnerTexts();
      assert.equal(caseTitles.length,count);
      assert.ok(caseTitles.every(title=>title.trim().length>0));
      stateCases.push(caseTitles);
      await page.keyboard.press('Escape');
      await stateDialog.waitFor({state:'hidden'});
      assert.ok(await node.evaluate(n=>n===document.activeElement),'restore focus '+stateIds[i]);
    }
    for(const area of ['.site-header nav','.galaxy-links']){
      assert.equal(await page.locator(area+' a[href="#state-map"]').isVisible(),true);
    }
    await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
    pass('국가 지도 기관별 정책 사례 2~3개·키보드 열기·Escape·포커스 복귀');
    await page.emulateMedia({media:'print'});
    assert.equal(await sheet.isVisible(),true);
    assert.equal(await sheet.locator('.state-node:visible').count(),stateIds.length);
    const pdf=await page.pdf({preferCSSPageSize:true,printBackground:true});
    const printable=pdf.toString('latin1');
    assert.equal((printable.match(/\/Type\s*\/Page\b/g)||[]).length,1,'state map must print on one sheet');
    const mediaBox=/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)/.exec(printable);
    assert.ok(mediaBox,'printed page dimensions');
    const [printWidth,printHeight]=mediaBox.slice(1).map(Number);
    assert.ok(Math.abs(printWidth-841.89)<2&&Math.abs(printHeight-595.28)<2,'one A4 landscape sheet');
    await page.emulateMedia({media:'screen'});
    pass('국가 지도 A4 가로 한 장 인쇄');

    const sceneFallback=page.locator('#atlas[data-renderer="fallback"]');
    await sceneFallback.waitFor();
    assert.equal(await sceneFallback.locator('a[href="#policies"]').isVisible(),true);
    pass('3D 모듈 실패 시 정책 목록 진입');

    const policies=await page.evaluate(()=>POLICY_DATA.map(p=>({id:p.id,title:p.policy,source:p.source,sourceLabel:p.sourceLabel||'',sourcePhrase:p.sourcePhrase||'',observedAtKst:p.observedAtKst||''})));
    for(const selector of ['.person-name img','.orbit-label img']){
      const images=page.locator(selector);
      assert.equal(await images.count(),10);
      await images.evaluateAll(nodes=>Promise.all(nodes.map(n=>n.decode())));
    }
    assert.deepEqual(await page.locator('.filters button').allTextContents(),['전체','진보','보수']);
    for(const policy of policies){
      await page.locator(`[data-policy="${policy.id}"]`).click();
      assert.equal(await page.locator('#detail-title').textContent(),policy.title);
      assert.equal(await page.locator('#detail-links a').count(),3,'a safe source URL remains accessible without observation metadata');
      const sourceLink=page.locator('#detail-links a').filter({hasText:policy.sourceLabel||'원문 주소 열기'}).first();
      assert.equal(await sourceLink.getAttribute('href'),policy.source);
      assert.equal(await sourceLink.getAttribute('target'),'_blank');
      assert.match(await sourceLink.getAttribute('rel'),/noopener/);
      const sourceNote=await page.locator('#source-note').textContent();
      assert.match(sourceNote,/최신성·현재 효력·신청 가능성은 확인되지 않았습니다/);
      if(policy.sourcePhrase){
        assert.ok(sourceNote.includes(policy.sourcePhrase),'verified source title is shown verbatim');
        assert.ok(sourceNote.includes(policy.observedAtKst),'source observation time is separate from historical policy date');
      }else assert.match(sourceNote,/미기록\/확인 불가: 원문 문구·관측 시각/,'missing source metadata remains explicit without hiding the link');
      const timeline=page.locator('#timeline-events');
      const cards=timeline.locator('li');
      assert.ok(await cards.count()>=3,policy.id+' timeline history');
      const dots=page.locator('[data-policy="'+policy.id+'"] .case-dot');
      assert.equal(await dots.count(),await cards.count());
      assert.equal(await page.locator('[data-policy="'+policy.id+'"] .case-card-count').textContent(),'추적 '+await cards.count()+'건');
      assert.ok((await page.locator('#detail-person img').getAttribute('src')).endsWith('/'+policy.id+'.jpg'));
      const events=await page.evaluate(id=>POLICY_TIMELINES[id],policy.id);
      const latest=events.findLastIndex(event=>!event.scheduled);
      const summaries=[events[0].summary,events[latest].summary];
      assert.ok(summaries.every(Boolean));
      assert.deepEqual(await page.locator('#change-overview dd').allTextContents(),summaries);
      assert.equal(await page.locator('#change-overview').isVisible(),true);
      const difference=events[latest].changeSinceFirst;
      assert.ok(difference && !summaries.includes(difference));
      const stars=timeline.getByRole('button');
      assert.equal(await stars.nth(latest).getAttribute('aria-pressed'),'true');
      assert.equal(await page.locator('#timeline-next').isDisabled(),latest===events.length-1);
      await page.locator('#timeline-prev').click();
      assert.equal(await stars.nth(latest-1).getAttribute('aria-pressed'),'true');
      await page.locator('#timeline-next').click();
      if(policy.id==='moon'){
        assert.equal(await page.locator('#event-date').innerText(),'2026.04');
        assert.equal(await page.locator('#event-kind').innerText(),'마지막 자료 기록');
        await page.locator('#timeline-next').click();
        assert.equal(await stars.last().locator('.timeline-date').innerText(),'2027 · 자료 표기: 예정');
        assert.equal(await page.locator('#event-kind').innerText(),'자료 표기: 예정');
        assert.match(await page.locator('#event-label').innerText(),/만 10세 미만/);
      }
      for(const [index,event] of events.entries()){
        await stars.nth(index).click();
        assert.equal(await stars.nth(index).getAttribute('aria-pressed'),'true');
        assert.equal(await page.locator('#event-date').textContent(),event.date.replaceAll('-','.'));
        assert.equal(await page.locator('#event-label').textContent(),event.label);
        assert.equal(await stars.nth(index).locator('.timeline-title').textContent(),event.title);
        assert.equal(await page.locator('#change-difference').innerText(),difference);
        assert.equal(await page.locator('#event-source').isHidden(),true,'retired event link remains hidden');
        const sourceLinks=page.locator('.event-source-link');
        assert.equal(await sourceLinks.count(),event.url?1:0,'safe URL access is independent from missing metadata');
        if(event.url){
          assert.equal(await sourceLinks.first().getAttribute('href'),event.url);
          assert.match(await sourceLinks.first().getAttribute('rel'),/noopener/);
        }
        assert.match(await page.locator('#event-source-rows').textContent(),/미기록\/확인 불가: 출처명 · 원문 문구 · 관측 시각 · 근거 상태/);
        assert.equal(await page.locator('.source-record-unknown').count(),1,'missing legacy metadata is consolidated into one concise line');
        assert.equal(await page.locator('#event-provenance-empty').isVisible(),true,'legacy source metadata remains incomplete even when its URL opens');
        assert.equal(await page.locator('#timeline-prev').isDisabled(),index===0);
        assert.deepEqual(await page.locator('#change-overview dd').allTextContents(),summaries);
      }
      await page.keyboard.press('Escape');
    }
    await page.evaluate(()=>{const p=POLICY_DATA.find(item=>item.id==='lee');window.__safeSource=p.source;p.source='javascript:alert(1)';});
    await page.locator('[data-policy="lee"]').click();
    assert.equal(await page.locator('#detail-links a').count(),2,'unsafe policy source URL is suppressed');
    assert.match(await page.locator('#source-note').textContent(),/원문 링크가 없거나 안전하지 않아 열 수 없습니다/);
    await page.keyboard.press('Escape');
    await page.evaluate(()=>{POLICY_DATA.find(item=>item.id==='lee').source=window.__safeSource;delete window.__safeSource;});
    await page.evaluate(()=>{const p=POLICY_DATA.find(item=>item.id==='lee');window.__sourceLabel=p.sourceLabel;p.sourceLabel='';});
    await page.locator('[data-policy="lee"]').click();
    assert.equal(await page.locator('#detail-links a').count(),3,'valid policy source URL is not hidden when its label is missing');
    assert.equal(await page.locator('#detail-links a').first().textContent(),'원문 주소 열기 ↗');
    assert.match(await page.locator('#source-note').textContent(),/미기록\/확인 불가: 출처명/);
    await page.keyboard.press('Escape');
    await page.evaluate(()=>{POLICY_DATA.find(item=>item.id==='lee').sourceLabel=window.__sourceLabel;delete window.__sourceLabel;});
    // Exercise source-row content separately from production history data. These are recorded-text fixtures, not live eligibility signals.
    const completeRows=[
      {label:'K-Startup 상세(포털)',role:'포털 상세',url:'https://www.k-startup.go.kr/web/contents/bizpbanc-ongoing.do?pbancClssCd=PBC010&schStr=%EC%98%88%EB%B9%84%EC%B0%BD%EC%97%85&schM=view&pbancSn=178445',phrase:'상시 (사업예산 소진 시 접수 마감)',observedAtKst:'2026-11-30 13:49:38.355 KST',evidenceStatus:'reported_unverified'},
      {label:'국가녹색기술연구소 원문',role:'기관 원문',url:'https://nigt.re.kr/gtck/jungbomadang.do?mode=view&articleNo=4542&article.offset=0&articleLimit=10&srSearchVal=%EA%B2%BD%EC%98%81',phrase:'예산 소진 시까지 상시접수',observedAtKst:'2026-11-30 13:50:26.986 KST',evidenceStatus:'reported_unverified'}
    ];
    await page.evaluate(rows=>{POLICY_TIMELINES.lee[0].sources=rows;},completeRows);
    await page.locator('[data-policy="lee"]').click();
    await page.locator('#timeline-events button').first().click();
    assert.equal(await page.locator('.source-record').count(),2);
    assert.equal(await page.locator('.event-source-link').count(),2);
    assert.match(await page.locator('#event-provenance-difference').textContent(),/우열이나 현재 적용 여부를 판단하지 않습니다/);
    assert.equal(await page.locator('#event-provenance-difference').isVisible(),true);
    assert.deepEqual(await page.locator('.source-record-phrase').allTextContents(),completeRows.map(r=>'기록된 표기: '+r.phrase));
    assert.deepEqual(await page.locator('.source-record-time').allTextContents(),completeRows.map(r=>'관측 보고 시각: '+r.observedAtKst));
    assert.ok((await page.locator('.source-record-status').allTextContents()).every(t=>t==='근거 상태: 보고된 관찰 · 미검증'));
    const matchingRows=completeRows.map(row=>({...row,phrase:'상시 접수'}));
    await page.evaluate(rows=>{POLICY_TIMELINES.lee[0].sources=rows;},matchingRows);
    await page.locator('#timeline-events button').first().click();
    assert.equal(await page.locator('.source-record').count(),2,'matching source rows stay separate');
    assert.equal(await page.locator('#event-provenance-difference').isHidden(),true,'matching wording does not show a difference notice');
    const complete=completeRows[0];
    for(const [field,expectedText] of [['observedAtKst','미기록/확인 불가: 관측 시각'],['phrase','미기록/확인 불가: 원문 문구'],['label','미기록/확인 불가: 출처명']]){
      const incomplete={...complete,[field]:''};
      await page.evaluate(row=>{POLICY_TIMELINES.lee[0].sources=[row];},incomplete);
      await page.locator('#timeline-events button').first().click();
      assert.equal(await page.locator('.event-source-link').count(),1,'valid URL remains accessible when '+field+' is missing');
      assert.match(await page.locator('#event-source-rows').textContent(),new RegExp(expectedText));
      assert.equal(await page.locator('#event-provenance-empty').isVisible(),true,'partial provenance stays unverified');
    }
    for(const url of ['', 'javascript:alert(1)', 'ftp://example.test/source', 'https://user:pass@example.test/source']){
      const invalid={...complete,url};
      await page.evaluate(row=>{POLICY_TIMELINES.lee[0].sources=[row];},invalid);
      await page.locator('#timeline-events button').first().click();
      assert.equal(await page.locator('.event-source-link').count(),0,'missing or unsafe URL suppresses the source link');
      assert.match(await page.locator('.source-record-fallback').textContent(),/없거나 안전하지 않아/);
      assert.equal(await page.locator('#event-provenance-empty').isVisible(),true);
    }
    await page.evaluate(()=>{POLICY_TIMELINES.lee[0].sources=[];});
    await page.locator('#timeline-events button').first().click();
    assert.equal(await page.locator('#event-provenance-empty').isVisible(),true);
    assert.equal(await page.locator('.event-source-link').count(),0);
    await page.evaluate(()=>{const p=POLICY_DATA.find(x=>x.id==='lee');p.year='';p.stage='';POLICY_TIMELINES.lee[0].date='';POLICY_TIMELINES.lee[0].scheduled=true;POLICY_TIMELINES.lee[0].scheduleKind='';});
    await page.keyboard.press('Escape');
    await page.locator('[data-policy="lee"]').click();
    await page.locator('#timeline-events button').first().click();
    assert.match(await page.locator('#detail-meta').textContent(),/자료 기준 연도: 미기록 · 당시 단계\(자료 표기\): 미기록/);
    assert.equal(await page.locator('#event-date').textContent(),'자료 기준일 미기록');
    assert.equal(await page.locator('#event-kind').textContent(),'일정 시점 미기록');
    assert.equal(await page.locator('#timeline-events .timeline-date').first().textContent(),'일정 시점 미기록','missing schedule date must not be labeled upcoming');
    assert.match(await page.locator('#event-provenance-empty').textContent(),/현재 적용 여부는 확인되지 않았습니다/);
    await page.evaluate(()=>{const p=POLICY_DATA.find(x=>x.id==='lee');p.year='2019';p.stage='시행 사례';POLICY_TIMELINES.lee[0].date='2018-12-04';POLICY_TIMELINES.lee[0].scheduled=false;POLICY_TIMELINES.lee[0].scheduleKind='';delete POLICY_TIMELINES.lee[0].sources;});
    await page.keyboard.press('Escape');
    pass('정책 상세의 안전한 원문 URL 독립 열람·출처/시점 메타 fallback·복수 출처 검증');
    await page.setViewportSize({width:375,height:812});
    await page.locator('[data-policy="lee"]').click();
    await page.locator('#timeline-events button').first().click();
    await page.screenshot({path:path.join(root,'qa','policy-detail-source-provenance-375.png'),fullPage:false});
    await page.locator('#event-provenance-empty').scrollIntoViewIfNeeded();
    await page.waitForTimeout(100);
    assert.equal(await page.locator('#event-provenance-empty').isVisible(),true,'actual legacy timeline entry shows unknown/insufficient evidence');
    await page.screenshot({path:path.join(root,'qa','policy-detail-source-fallback-375.png'),fullPage:false});
    await page.keyboard.press('Escape');
    pass('375px 상세 화면 및 실제 legacy 출처 fallback 브라우저 캡처');

    await page.locator('[data-policy="lee"]').click();
    await page.locator('#source-note').scrollIntoViewIfNeeded();
    const primarySource=page.locator('#detail-links a').first();
    assert.equal(await primarySource.getAttribute('href'),'https://gnews.gg.go.kr/news/news_detail.do?number=201812041024027055C059&s_code=C059');
    assert.ok((await page.locator('#source-note').textContent()).includes('복지의 새로운 패러다임, ‘이재명표 복지’ 본격 시동'));
    assert.ok((await page.locator('#source-note').textContent()).includes('2026-12-01 06:21:33.024 KST'));
    await page.screenshot({path:path.join(root,'qa','policy-detail-source-link-375.png'),fullPage:false});
    await page.keyboard.press('Escape');
    pass('375px 상세의 실제 원문 링크와 별도 관측시각 안내');

    await page.locator('[data-policy="lee"]').click();
    await page.locator('#save-policy').click();
    assert.equal(await page.locator('#saved-count').textContent(),'1');
    await page.locator('#policy-dialog').evaluate(dialog=>dialog.close());
    await page.waitForFunction(()=>document.activeElement?.matches('.person[data-policy="lee"]'),null,{timeout:2000});
    assert.equal(await page.locator('[data-policy="lee"]').evaluate(e=>e===document.activeElement),true);
    await page.locator('#note-lee').fill('<img src=x onerror=alert(1)>');
    await page.reload();
    await page.locator('#policy-dialog').evaluate(dialog=>{if(dialog.open)dialog.close();});
    assert.equal(await page.locator('#note-lee').inputValue(),'<img src=x onerror=alert(1)>');
    assert.equal(await page.locator('#saved-policies img').count(),0);
    await page.evaluate(()=>{const original=URL.createObjectURL.bind(URL);URL.createObjectURL=blob=>{window.__lastExportBlob=blob;return original(blob)};});
    await page.locator('#export-map').click();
    const exported=await page.evaluate(async()=>JSON.parse(await window.__lastExportBlob.text()));
    assert.equal(exported.policies[0].id,'lee');
    const expectedSourceMetadata=await page.evaluate(()=>{const p=POLICY_DATA.find(item=>item.id==='lee');return{source:p.source,sourceLabel:p.sourceLabel,observedAtKst:p.observedAtKst,evidenceStatus:p.evidenceStatus};});
    assert.equal(exported.policies[0].source,expectedSourceMetadata.source);
    assert.equal(exported.policies[0].sourceLabel,expectedSourceMetadata.sourceLabel);
    assert.equal(exported.policies[0].observedAtKst,expectedSourceMetadata.observedAtKst);
    assert.equal(exported.policies[0].evidenceStatus,expectedSourceMetadata.evidenceStatus);
    assert.deepEqual(Object.keys(exported.policies[0]).sort(),['id','name','policy','year','source','sourceLabel','observedAtKst','evidenceStatus','note'].sort());
    await page.locator('[data-policy="kim-dongyeon"]').click();
    await page.locator('#save-policy').click();
    assert.equal(await page.locator('#saved-count').textContent(),'2');
    await page.locator('#policy-dialog').evaluate(dialog=>dialog.close());
    await page.evaluate(()=>{const p=POLICY_DATA.find(item=>item.id==='kim-dongyeon');window.__savedExportMetadata={sourceLabel:p.sourceLabel,observedAtKst:p.observedAtKst,evidenceStatus:p.evidenceStatus};delete p.sourceLabel;delete p.observedAtKst;delete p.evidenceStatus;});
    await page.locator('#export-map').click();
    const multipleExport=await page.evaluate(async()=>JSON.parse(await window.__lastExportBlob.text()));
    assert.equal(multipleExport.policies.length,2);
    const incomplete=multipleExport.policies.find(item=>item.id==='kim-dongyeon');
    assert.ok(incomplete);
    assert.equal(Object.hasOwn(incomplete,'sourceLabel'),false);
    assert.equal(Object.hasOwn(incomplete,'observedAtKst'),false);
    assert.equal(Object.hasOwn(incomplete,'evidenceStatus'),false);
    await page.evaluate(()=>{const p=POLICY_DATA.find(item=>item.id==='kim-dongyeon');Object.assign(p,window.__savedExportMetadata);delete window.__savedExportMetadata;});
    await page.locator('.remove-btn').last().click();
    await page.reload();
    assert.equal(await page.locator('#saved-count').textContent(),'1');
    await page.locator('.remove-btn').click();
    await page.reload();
    assert.equal(await page.locator('#saved-count').textContent(),'0');
    assert.equal(await page.locator('#export-map').isDisabled(),true);
    pass('관심 저장·포커스 복귀·메모 XSS 방어·1/2개 JSON 내보내기·메타데이터 누락·빈 목록 비활성·삭제');
    await page.locator('[data-filter="democratic"]').click();
    assert.equal(await page.locator('.person.is-dimmed').count(),5);
    assert.equal(await page.locator('[data-filter="democratic"]').getAttribute('aria-pressed'),'true');
    await page.locator('[data-filter="all"]').click();
    await page.locator('[data-policy="lee"]').click();
    for(let i=0;i<8;i++){
      await page.keyboard.press(i%2?'Shift+Tab':'Tab');
      assert.equal(await page.evaluate(()=>!!document.activeElement?.closest('#policy-dialog')),true);
    }
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('[data-policy="lee"]').evaluate(n=>n===document.activeElement),true);
    pass('정책 필터와 대화상자 키보드 초점 경계');

    await page.evaluate(()=>localStorage.setItem('modu-policy-map-v1','{broken'));
    await page.reload();
    assert.equal(await page.locator('.person').count(),10);
    assert.match(await page.locator('#storage-note').textContent(),/읽거나 저장하지 못/);
    await page.locator('[data-policy="lee"]').click();await page.locator('#save-policy').click();
    assert.equal(await page.locator('#saved-count').textContent(),'1');await page.keyboard.press('Escape');
    await page.evaluate(()=>localStorage.setItem('modu-policy-map-v1',JSON.stringify({unknown:{note:'x'},lee:{note:123},oh:{note:'유효'}})));
    await page.reload();
    assert.equal(await page.locator('#saved-count').textContent(),'2');
    assert.equal(await page.locator('#note-lee').inputValue(),'');
    pass('손상·미확인 저장 데이터에서 탐색 유지 및 복구');

    await page.evaluate(()=>localStorage.clear());await page.reload();
    const secondTab=await context.newPage();await secondTab.goto(base);
    await page.locator('[data-policy=lee]').click();await page.locator('#save-policy').click();await page.keyboard.press('Escape');
    await page.locator('#note-lee').fill('다른 탭에서도 유지');
    await secondTab.locator('[data-policy=oh]').click();await secondTab.locator('#save-policy').click();
    await page.reload();
    assert.equal(await page.locator('#saved-count').textContent(),'2');
    assert.equal(await page.locator('#note-lee').inputValue(),'다른 탭에서도 유지');
    assert.equal(await secondTab.locator('#saved-count').textContent(),'2');
    await secondTab.close();await page.evaluate(()=>localStorage.clear());await page.reload();
    pass('두 탭 관심 정책 병합·메모 보존·화면 동기화');

    const nojsContext=await browser.newContext({javaScriptEnabled:false});
    const nojs=await nojsContext.newPage();await nojs.goto(base);
    assert.equal(await nojs.locator('a.person').count(),10);
    const staticSheet=nojs.locator('#state-map .state-sheet');
    assert.equal(await staticSheet.isVisible(),true);
    const staticNodes=staticSheet.locator('.state-node[data-state]');
    assert.deepEqual(await staticNodes.locator('strong').allInnerTexts(),stateNames);
    for(let i=0;i<stateIds.length;i++){
      await staticNodes.nth(i).click();
      const visibleGroup=nojs.locator('#state-map .state-case-group:target');
      assert.equal(await visibleGroup.isVisible(),true,'no-JS state '+stateIds[i]);
      assert.deepEqual(await visibleGroup.locator('.state-policy-case:visible h4').allInnerTexts(),stateCases[i]);
    }

    assert.equal(await nojs.locator('#atlas a[data-galaxy-policy][href]').count(),10);
    assert.equal(await nojs.locator('.galaxy-links a[href="#policies"]').isVisible(),true);
    assert.deepEqual((await nojs.locator('a.person').evaluateAll(a=>a.map(n=>n.href))).sort(),policies.map(p=>p.source).sort());
    await nojsContext.close();
    pass('JS 비활성 상태에서도 정책 10건 원문과 전체 국가 지도 접근');

    const sources=await context.newPage();await sources.goto(base+'/sources.html');
    assert.equal(await sources.locator('.source-item').count(),10);
    assert.match(await sources.locator('#state-sources').textContent(),/대한민국 국가 지도/);
    assert.ok(await sources.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await sources.close();
    pass('출처 페이지 10건 및 새 디자인 설명 일치');

    for(const width of [320,375,390,620,768,950,1024,1280,1440]){
      await page.setViewportSize({width,height:900});await page.evaluate(()=>scrollTo(0,0));
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${width}px horizontal overflow`);
      assert.equal(await page.locator('.person').count(),10);
      assert.equal(await sheet.locator('.state-node[data-state]:visible').count(),stateIds.length);
      const measured=await sheet.evaluate(el=>{
        const map=el.getBoundingClientRect();
        const items=[...el.querySelectorAll('.state-node[data-state]')].map(n=>n.getBoundingClientRect());
        return {width:map.width,height:map.height,viewport:innerHeight,
          inside:items.every(r=>r.width>0 && r.height>0 && r.left>=map.left-1 && r.right<=map.right+1 &&
            r.top>=map.top-1 && r.bottom<=map.bottom+1)};
      });
      assert.ok(measured.inside,width+'px state nodes within map');
      if(width===320){
        assert.ok(measured.width<=321 && measured.height<=measured.viewport+1,'320px entire map fits one viewport');
      }
      if(width<=620){
        const shortcut=page.locator('.site-header nav a[href="#state-map"]');
        assert.equal(await shortcut.isVisible(),true,width+'px 국가 지도 바로가기');
        await shortcut.click();
        assert.equal(await page.evaluate(()=>location.hash),'#state-map');
        await page.waitForFunction(()=>scrollY>0,null,{timeout:2500});
        await page.evaluate(()=>{history.replaceState(null,'',location.pathname);scrollTo({top:0,behavior:'instant'})});
      }
      const overlaps=await page.evaluate(()=>{
        const list=[...document.querySelectorAll('.person')].map(n=>n.getBoundingClientRect());
        return list.some((a,i)=>list.slice(i+1).some(b=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>3&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>3));
      });
      assert.equal(overlaps,false,`${width}px policy cards overlap`);
      if([375,1440].includes(width))await page.screenshot({path:path.join(root,'qa',`atlas-fallback-${width}.png`),fullPage:false});
    }
    pass('320–1440px 아홉 너비에서 수평 오버플로·정책 카드 겹침 없음');
    for(const [width,height] of [[320,568],[375,667]]){
      await page.setViewportSize({width,height});
      await page.locator('[data-policy=lee]').click();
      assert.ok(await page.locator('#policy-dialog .dialog-close').evaluate(n=>{const r=n.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight}));
      await page.locator('#save-policy').scrollIntoViewIfNeeded();
      assert.ok(await page.locator('#save-policy').evaluate(n=>{const r=n.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight}));
      await page.keyboard.press('Escape');
      const last=nodes.last();
      await last.scrollIntoViewIfNeeded();
      assert.ok(await last.evaluate(n=>{
        const r=n.getBoundingClientRect();
        return r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth;
      }),width+'px 마지막 기관에 접근');
    }
    pass('320×568·375×667 정책 모달과 마지막 기관 접근');
    await page.setViewportSize({width:375,height:667});
    await page.locator('[data-policy="lee"]').click();
    assert.ok(await page.locator('#policy-dialog .dialog-close').isVisible());
    await page.keyboard.press('Escape');
    pass('작은 화면에서 정책 모달 진입·닫기');

    const fallback=await browser.newContext();
    const missing=await fallback.newPage();
    await missing.route('**/app.js',route=>route.abort());await missing.goto(base);
    assert.equal(await missing.locator('a.person').count(),10);
    assert.equal(await missing.locator('#state-map .state-node[data-state]').count(),stateIds.length);
    await fallback.close();
    pass('앱 스크립트 오류에도 정적 링크 보존');
    const failed=await browser.newContext(),failure=await failed.newPage();
    await failure.route('**/data.js',route=>route.abort());await failure.goto(base);
    assert.equal(await failure.locator('a.person').count(),10);
    assert.equal(await failure.locator('#state-map .state-node[data-state]').count(),stateIds.length);
    await failed.close();
    pass('정책 데이터 스크립트 실패에도 정적 정책 링크와 국가 지도 보존');
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    pass('브라우저 스크립트 오류·자동 외부 요청 없음');
    fs.writeFileSync(path.join(root,'qa','verification.json'),JSON.stringify({verifiedAt:new Date().toISOString(),status:'passed',checks:results,limits:['현행 정책 효력과 외부 원문 응답은 검증하지 않음','실제 사용자 조사 및 운영 배포는 별도 승인·검증 대상']},null,2)+'\n');
    await context.close();
  }finally{if(browser)await browser.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
