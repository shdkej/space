const byId = id => document.getElementById(id);
const asset = name => new URL(name, import.meta.url).href;
const cases = await (await fetch(asset('cases.json?v=3'))).json();
const paper = {
  id: 'paper', label: '한 장의 종이', title: '한 장의 종이', brand: 'Sam Samuel',
  meta: 'Spatial Type', tag: '형태 연구 / 종이', action: '작품 보기',
  desc: '하나의 면이 비틀리며 안쪽과 바깥쪽을 잇는다.'
};
const examples = [paper, ...cases];
const stage = byId('stage');
const canvas = stage.querySelector('canvas');
const paperImage = stage.querySelector('.paper');
const angleInput = byId('paper-angle').querySelector('input');
const action = byId('action');
const dialog = document.querySelector('dialog');
const nav = document.querySelector('.examples');
const fallback = new Image();
fallback.className = 'still';
fallback.alt = '';
fallback.hidden = true;
stage.prepend(fallback);
const url = new URL(location.href);
let savedTheme;
try { savedTheme = localStorage.getItem('mc-guide-theme'); } catch {}
let theme = (url.searchParams.get('theme') || savedTheme) === 'dark' ? 'dark' : 'light';
let selected = examples.find(c => c.id === url.searchParams.get('case')) || paper;
let lit = true;
let studioPromise;
let studio;
let spin = false;
let spinAngle = 0;
let animation;
let remaining = 1500;
let deadline = 0;
let timerStarted = false;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

function updateURL() {
  url.searchParams.set('theme', theme);
  url.searchParams.set('case', selected.id);
  history.replaceState(null, '', url);
}
function buttonVariant(element, id, enabled) {
  element.classList.add('lighting-button');
  element.dataset.light = id;
  element.dataset.lit = String(enabled);
}
function setAngle() {
  const frame = Number(angleInput.value);
  paperImage.style.backgroundPosition = (frame % 6 * 20) + '% ' + (Math.floor(frame / 6) * 20) + '%';
  angleInput.setAttribute('aria-valuetext', Math.round(-22 + 60 * frame / 35) + '도');
}
function refreshTimer() {
  if (deadline && deadline <= Date.now()) { remaining = 0; deadline = 0; }
  if (selected.id !== 'base') return;
  const secs = deadline ? Math.ceil((deadline - Date.now()) / 1000) : remaining;
  byId('scene-title').textContent = String(Math.floor(secs / 60)).padStart(2,'0') + ':' + String(secs % 60).padStart(2,'0');
  action.textContent = deadline ? '잠시 멈춤' : !timerStarted ? '집중 시작' : remaining ? '이어서 시작' : '다시 시작';
}
function spinRecord() {
  cancelAnimationFrame(animation);
  if (!spin || selected.id !== 'rim' || !studio) return;
  let last = performance.now();
  function tick(now) {
    if (!spin || selected.id !== 'rim') return;
    spinAngle -= (now - last) * .0018;
    last = now;
    studio.turn(spinAngle);
    animation = requestAnimationFrame(tick);
  }
  animation = requestAnimationFrame(tick);
}
async function renderScene() {
  const isPaper = selected.id === 'paper';
  buttonVariant(action, isPaper ? 'spot' : selected.id, isPaper || lit);
  paperImage.hidden = !isPaper;
  byId('paper-angle').hidden = !isPaper;
  byId('power').hidden = isPaper;
  byId('power').setAttribute('aria-pressed', String(lit));
  byId('power').textContent = lit ? '조명 켜짐' : '조명 꺼짐';
  if (isPaper) { canvas.hidden = fallback.hidden = true; return; }
  if (!studioPromise) studioPromise = import('./scene.js?v=6').then(m => m.studio(canvas)).catch(() => null);
  studio = await studioPromise;
  if (selected.id === 'paper') return;
  canvas.hidden = !studio;
  fallback.hidden = Boolean(studio);
  if (studio) {
    studio.build(selected.id, lit, theme);
    if (selected.id === 'rim') studio.turn(spinAngle);
  } else {
    fallback.src = asset((theme === 'light' ? 'light-' : '') + selected.id + (lit ? '' : '-off') + '.jpg');
    if (selected.id === 'rim') action.textContent = '음반 정보 보기';
  }
  stage.dataset.renderer = studio ? 'three' : 'still';
}
function syncThemeUI() {
  byId('spatial-sheet').src = theme === 'dark' ? asset('spatial-dark.png?v=6') : 'design.png?v=4';
  document.documentElement.dataset.theme = theme;
  byId('theme').checked = theme === 'dark';
}
function select(c) {
  if (selected.id !== c.id) { spin = false; cancelAnimationFrame(animation); }
  selected = c;
  stage.dataset.case = c.id;
  for (const [id,value] of Object.entries({brand:c.brand,meta:c.meta,tag:c.tag,'scene-title':c.title,description:c.desc})) {
    byId(id).textContent = value;
  }
  action.textContent = c.action;
  for (const b of nav.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.case === c.id));
  refreshTimer();
  return renderScene();
}
for (const c of examples) {
  const b = c === paper ? nav.firstElementChild : document.createElement('button');
  b.dataset.case = c.id;
  b.textContent = c.label;
  if (c !== paper) nav.append(b);
  b.onclick = () => { select(c); updateURL(); };
}
// These coordinates are relative to the 1440 × 2140 Figma artboard.
const sheet = byId('sheet');
const variants = [
  ['primary', '기본', 799], ['secondary', '보조', 882],
  ['focus', '포커스', 965], ['disabled', '비활성', 1048]
];
for (const [variant, label, y] of variants) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'sheet-action';
  button.dataset.variant = variant;
  button.style.top = (y / 2140 * 100) + '%';
  button.textContent = '작품 보기';
  button.setAttribute('aria-label', label + ' · 작품 보기');
  button.disabled = variant === 'disabled';
  if (variant === 'primary') button.id = 'button-states';
  button.onclick = () => showDetail(paper, button);
  sheet.append(button);
}
new ResizeObserver(([entry]) => {
  sheet.style.setProperty('--sheet-scale', entry.contentRect.width / 1440);
}).observe(sheet);
byId('theme').onchange = e => {
  theme = e.target.checked ? 'dark' : 'light';
  try { localStorage.setItem('mc-guide-theme', theme); } catch {}
  syncThemeUI();
  renderScene();
  updateURL();
};
byId('power').onclick = () => { lit = !lit; renderScene(); };
angleInput.oninput = setAngle;
action.onclick = () => {
  if (selected.id === 'base') {
    if (deadline) { remaining = Math.max(0,Math.ceil((deadline-Date.now())/1000)); deadline = 0; }
    else { deadline = Date.now() + (remaining || 1500) * 1000; timerStarted = true; }
    refreshTimer();
    return;
  }
  if (selected.id === 'rim' && studio) {
    if (reduced.matches) { spinAngle -= Math.PI / 4; studio.turn(spinAngle); action.textContent = '다른 각도 보기'; }
    else { spin = !spin; action.textContent = spin ? '회전 멈추기' : selected.action; spinRecord(); }
    return;
  }
  showDetail(selected, action);
};
let dialogOpener;
function showDetail(example, opener) {
  const details = {
    paper:['한 장의 종이','반 바퀴 비튼 띠의 양 끝을 이었다.'],
    spot:['작품 정보','흙의 온도 · 사발. 상부광이 안쪽의 곡면과 낮은 굽을 드러냅니다.'],
    window:['서가 목록','빛과 공간 / 재료의 표정 / 집의 단면'],
    rim:['심야의 레코드','33⅓ RPM · 턴테이블과 음반의 홈에 맺히는 윤곽광.']
  };
  const [title,body] = details[example.id];
  byId('dialog-label').textContent = example.tag;
  byId('dialog-title').textContent = title;
  byId('dialog-body').textContent = body;
  dialogOpener = opener;
  dialog.showModal();
}
dialog.onclose = () => dialogOpener?.focus({preventScroll:true});
dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
new ResizeObserver(() => { if (studio && !canvas.hidden) studio.resize(); }).observe(stage);
setInterval(refreshTimer, 250);
setAngle();
action.onpointermove = e => {
  const r = action.getBoundingClientRect();
  action.style.setProperty('--pointer-x', (e.clientX - r.left) * 100 / r.width + '%');
};
function revealSection() {
  if (location.hash === '#spatial' || location.hash === '#button-states') byId('spatial').open = true;
  if (location.hash === '#button-states') byId('button-states').scrollIntoView({block:'center'});
}
window.addEventListener('hashchange', revealSection);
revealSection();
syncThemeUI();
select(selected);
