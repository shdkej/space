const byId = id => document.getElementById(id);
const asset = name => new URL(name, import.meta.url).href;
const cases = await (await fetch(asset('cases.json?v=2'))).json();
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
function showRecipe(c) {
  byId('variant').value = c.id;
  byId('recipe-note').textContent = c.button;
  const props = byId('recipe-props');
  props.replaceChildren();
  const hex = '#' + c.tint.split(',').map(v => Number(v).toString(16).padStart(2, '0')).join('').toUpperCase();
  for (const [key,value] of [['크기','최소 148 × 48px'],['모서리',c.radius],['광원색',hex],['표면 효과',c.effect]]) {
    const term = document.createElement('dt');
    const desc = document.createElement('dd');
    term.textContent = key;
    desc.textContent = value;
    props.append(term,desc);
  }
  const specimens = byId('specimens');
  specimens.replaceChildren();
  for (const [name,state] of [['기본','default'],['호버','hover'],['포커스','focus'],['누름','pressed'],['비활성','disabled']]) {
    const figure = document.createElement('figure');
    const caption = document.createElement('figcaption');
    caption.textContent = name;
    const face = document.createElement('button');
    face.type = 'button';
    face.tabIndex = -1;
    face.setAttribute('aria-hidden','true');
    face.dataset.state = state;
    face.disabled = state === 'disabled';
    buttonVariant(face, c.id, true);
    face.textContent = c.action;
    figure.append(caption,face);
    specimens.append(figure);
  }
  byId('snippet').textContent = '<link rel="stylesheet" href="lighting-buttons.css">\n<button type="button" class="lighting-button" data-light="' + c.id + '" data-lit="true">' + c.action + '</button>';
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
  if (isPaper) { action.classList.remove('lighting-button'); delete action.dataset.light; delete action.dataset.lit; }
  else buttonVariant(action, selected.id, lit);
  paperImage.hidden = !isPaper;
  byId('paper-angle').hidden = !isPaper;
  byId('power').hidden = isPaper;
  byId('power').setAttribute('aria-pressed', String(lit));
  byId('power').textContent = lit ? '조명 켜짐' : '조명 꺼짐';
  if (isPaper) { canvas.hidden = fallback.hidden = true; return; }
  if (!studioPromise) studioPromise = import('./scene.js?v=2').then(m => m.studio(canvas)).catch(() => null);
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
  byId('spatial-sheet').src = theme === 'dark' ? asset('spatial-dark.png') : 'design.png';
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
  byId('lighting-note').hidden = c === paper;
  byId('lighting-note').textContent = c.button || '';
  if (c !== paper) showRecipe(c);
  for (const b of nav.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.case === c.id));
  refreshTimer();
  renderScene();
}
for (const c of examples) {
  const b = c === paper ? nav.firstElementChild : document.createElement('button');
  b.dataset.case = c.id;
  b.textContent = c.label;
  if (c !== paper) nav.append(b);
  b.onclick = () => { select(c); updateURL(); };
}
for (const c of cases) {
  const row = document.querySelector('tbody').insertRow();
  const label = document.createElement('th');
  label.scope = 'row';
  label.textContent = c.name;
  row.append(label);
  for (const state of ['off','on']) {
    const face = document.createElement('span');
    face.className = 'sample ' + state;
    buttonVariant(face, c.id, state === 'on');
    face.textContent = c.action;
    row.insertCell().append(face);
  }
}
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
  const details = {
    paper:['한 장의 종이','반 바퀴 비튼 띠의 양 끝을 이었다.'],
    spot:['작품 정보','흙의 온도 · 사발. 상부광이 안쪽의 곡면과 낮은 굽을 드러냅니다.'],
    window:['서가 목록','빛과 공간 / 재료의 표정 / 집의 단면'],
    rim:['심야의 레코드','33⅓ RPM · 턴테이블과 음반의 홈에 맺히는 윤곽광.']
  };
  const [title,body] = details[selected.id];
  byId('dialog-label').textContent = selected.tag;
  byId('dialog-title').textContent = title;
  byId('dialog-body').textContent = body;
  dialog.showModal();
};
dialog.onclose = () => action.focus({preventScroll:true});
dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
new ResizeObserver(() => { if (studio && !canvas.hidden) studio.resize(); }).observe(stage);
setInterval(refreshTimer, 250);
setAngle();
for (const c of cases) byId('variant').add(new Option(c.name,c.id));
byId('variant').onchange = e => showRecipe(cases.find(c => c.id === e.target.value));
byId('download-demo').onclick = async () => {
  const c = cases.find(c => c.id === byId('variant').value);
  const css = await (await fetch(asset('lighting-buttons.css'))).text();
  const sample = '<button type="button" class="lighting-button" data-light="' + c.id + '" data-lit="true">' + c.action + '</button>';
  const html = '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + c.name + ' 버튼</title><style>' + css + '\nbody{background:'+(theme==='dark'?'#181818':'white')+';font:16px/1.5 system-ui;padding:48px;--focus-ring:'+(theme==='dark'?'white':'black')+'}</style>' + sample + '</html>';
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([html], {type:'text/html;charset=utf-8'}));
  link.download = 'mimo-' + c.id + '-button.html';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
};
action.onpointermove = e => {
  const r = action.getBoundingClientRect();
  action.style.setProperty('--pointer-x', (e.clientX - r.left) * 100 / r.width + '%');
};
function revealSection() {
  if (location.hash === '#spatial') byId('spatial').open = true;
}
window.addEventListener('hashchange', revealSection);
revealSection();
showRecipe(cases[0]);
syncThemeUI();
select(selected);
