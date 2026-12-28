const foyer = document.querySelector('.foyer');
const room = document.querySelector('.room');
const furniture = document.querySelector('.furniture');
const overview = document.querySelector('.room-overview');
const roomBack = document.querySelector('.room-back');
const reelView = document.querySelector('.reel-view');
const reelTray = document.querySelector('#reel-drawer');
const collectionWall = document.querySelector('.collection-wall');
const studioMenu = document.querySelector('.studio-menu');
const studioLinks = [...studioMenu.querySelectorAll('a')];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const reelPath = e => '/reels/' + String(e.number).padStart(2, '0') + '.html';
let currentEpisode;
let doorTimer;

document.querySelector('.collection-count').textContent = episodes.length + ' / 100편';
let housing;
let previousBay;
for (const episode of episodes) {
  const bay = Math.floor((episode.number - 1) / 3);
  if (bay !== previousBay) {
    previousBay = bay;
    const module = element('div', 'wall-bay');
    reelTray.append(module);
    housing = element('div', 'metal-cabinet');
    module.append(housing);
  }
  const front = element('button', 'drawer-front');
  front.type = 'button';
  front.dataset.number = episode.number;
  front.setAttribute('aria-haspopup', 'dialog');
  front.setAttribute('aria-label', episode.number + '편 ' + episode.subject + (episode.cards ? ' 카드와 설명 보기' : ' 영상과 설명 보기'));
  const notch = element('span', 'drawer-notch');
  notch.setAttribute('aria-hidden', 'true');
  front.append(notch, element('span', 'drawer-index', String(episode.number).padStart(2, '0')),
    element('strong', 'drawer-name', episode.subject));
  housing.append(front);
  front.onclick = () => { if (!reelView.open) visitScene(reelPath(episode)); };
  let startY;
  notch.onpointerdown = event => {
    if (event.button !== 0) return;
    startY = event.clientY;
    notch.setPointerCapture(event.pointerId);
  };
  notch.onpointermove = event => {
    if (startY === undefined) return;
    const pull = Math.max(0, Math.min(12, event.clientY - startY));
    front.style.setProperty('--pull', pull + 'px');
  };
  notch.onpointerup = event => {
    if (startY !== undefined && event.clientY - startY > 12) front.click();
  };
  notch.onlostpointercapture = () => {
    startY = undefined;
    front.style.removeProperty('--pull');
  };
}

const rail = document.querySelector('.track-wall');
const bays = [...reelTray.children];
const tools = document.querySelector('.wall-tools');
const previousBayButton = tools.querySelector('.bay-prev');
const nextBayButton = tools.querySelector('.bay-next');
tools.hidden = bays.length < 2;
collectionWall.classList.toggle('multi-bay', bays.length > 1);
function updateRailControls() {
  previousBayButton.disabled = rail.scrollLeft <= 2;
  nextBayButton.disabled = rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 2;
}
function stepBay(direction) {
  const positions = bays.map(bay => bay.offsetLeft);
  const target = direction > 0
    ? positions.find(left => left > rail.scrollLeft + 2)
    : positions.reverse().find(left => left < rail.scrollLeft - 2);
  rail.scrollTo({left: target ?? 0, behavior: reduceMotion.matches ? 'instant' : 'smooth'});
}
previousBayButton.onclick = () => stepBay(-1);
nextBayButton.onclick = () => stepBay(1);
rail.addEventListener('scroll', updateRailControls, {passive:true});
new ResizeObserver(updateRailControls).observe(rail);

const jumpInput = tools.querySelector('input');
jumpInput.oninput = () => jumpInput.setCustomValidity('');
tools.querySelector('form').onsubmit = event => {
  event.preventDefault();
  const number = Number(jumpInput.value);
  const front = reelTray.querySelector('[data-number="' + number + '"]');
  if (!front) {
    jumpInput.setCustomValidity('아직 모으지 않은 회차입니다.');
    jumpInput.reportValidity();
    return;
  }
  front.classList.add('indexed');
  front.addEventListener('blur', () => front.classList.remove('indexed'), {once:true});
  front.focus({preventScroll:true});
  front.scrollIntoView({inline:'center', block:'nearest', behavior:reduceMotion.matches ? 'instant' : 'smooth'});
};

function visitScene(path, replace = false) {
  history[replace ? 'replaceState' : 'pushState'](replace ? history.state : {fromRoom: true}, '', path);
  renderScene();
}

let reelLang = 'ko';

// A card episode: an optional moving cover followed by still cards, swiped sideways.
function cardStrip(view, en) {
  const strip = element('div', 'cards');
  strip.tabIndex = 0;
  strip.setAttribute('role', 'group');
  strip.setAttribute('aria-label', view.subject + (en ? ' cards' : ' 카드'));
  const total = view.cards.length + (view.video ? 1 : 0);
  const label = number => view.subject + ' ' + number + ' / ' + total;
  let cover;
  if (view.video) {
    cover = document.createElement('video');
    cover.muted = cover.loop = cover.playsInline = true;
    cover.controls = reduceMotion.matches;
    cover.poster = 'reels/' + view.poster;
    cover.src = 'reels/' + view.video;
    cover.setAttribute('aria-label', label(1));
  }
  const images = view.cards.map((name, index) => {
    const image = document.createElement('img');
    image.loading = index < 2 ? 'eager' : 'lazy';
    image.src = 'reels/' + name;
    image.alt = label(index + 1 + (cover ? 1 : 0));
    image.draggable = false;
    return image;
  });
  for (const item of cover ? [cover, ...images] : images) {
    const cell = element('div', 'card-cell');
    cell.append(item);
    strip.append(cell);
  }
  const back = element('button', 'card-back', '‹');
  const forward = element('button', 'card-forward', '›');
  const count = element('p', 'card-count');
  back.type = forward.type = 'button';
  back.setAttribute('aria-label', en ? 'Previous card' : '이전 카드');
  forward.setAttribute('aria-label', en ? 'Next card' : '다음 카드');
  const current = () => Math.round(strip.scrollLeft / strip.clientWidth) || 0;
  const step = direction => strip.scrollTo({left: (current() + direction) * strip.clientWidth,
    behavior: reduceMotion.matches ? 'instant' : 'smooth'});
  back.onclick = () => step(-1);
  forward.onclick = () => step(1);
  strip.onkeydown = event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    step(event.key === 'ArrowLeft' ? -1 : 1);
  };
  let shown;
  function update() {
    const index = current();
    if (index === shown) return;
    shown = index;
    count.textContent = (index + 1) + ' / ' + total;
    back.disabled = index === 0;
    forward.disabled = index === total - 1;
    if (!cover || reduceMotion.matches) return;
    if (index === 0) cover.play().catch(() => { cover.controls = true; });
    else cover.pause();
  }
  strip.addEventListener('scroll', update, {passive: true});
  return {nodes: [strip, back, forward, count], update};
}

function renderReel(episode) {
  const en = reelLang === 'en' && episode.en;
  const view = en ? {...episode, video: undefined, cards: undefined, ...episode.en} : episode;
  const screen = reelView.querySelector('.screen');
  screen.querySelector('video')?.pause();
  screen.replaceChildren();
  if (view.cards) {
    const strip = cardStrip(view, en);
    screen.append(...strip.nodes);
    strip.update();
  } else if (view.video) {
    const video = document.createElement('video');
    video.controls = video.playsInline = true;
    video.preload = 'none';
    video.poster = 'reels/' + view.poster;
    video.src = 'reels/' + view.video;
    video.setAttribute('aria-label', view.subject + (en ? ' reel' : ' 릴스'));
    screen.append(video);
  }
  const tabs = reelView.querySelector('.reel-lang');
  tabs.hidden = !episode.en;
  for (const tab of tabs.querySelectorAll('[role="tab"]')) {
    const selected = tab.dataset.lang === (en ? 'en' : 'ko');
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    tab.onclick = () => { reelLang = tab.dataset.lang; renderReel(episode); };
    tab.onkeydown = event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      reelLang = tab.dataset.lang === 'ko' ? 'en' : 'ko';
      renderReel(episode);
      tabs.querySelector('[aria-selected="true"]').focus();
    };
  }
  reelView.querySelector('.reel-copy').lang = en ? 'en' : 'ko';
  reelView.querySelector('.reel-meta').textContent = (en ? 'Collecting Minimalism ' : '미니멀 모으기 ') + String(episode.number).padStart(2, '0') + ' / ' + view.category;
  reelView.querySelector('h2').textContent = view.title;
  reelView.querySelector('h3').textContent = view.subject;
  reelView.querySelector('.reel-text').replaceChildren(...view.paragraphs.map(p => element('p', '', p)));
  const footer = reelView.querySelector('footer');
  footer.replaceChildren(element('h4', '', en ? 'Photo, video and audio credits' : '사진·영상·음원 크레디트'));
  for (const credit of episode.credits || []) {
    const line = element('p', '', credit.text);
    for (const [url, label] of [[credit.source, en ? 'Source' : '원본 자료'], [credit.license, credit.label]]) {
      if (!url) continue;
      const link = element('a', '', label);
      link.href = url;
      line.append(' · ', link);
    }
    footer.append(line);
  }
}

function showReel(episode) {
  if (episode === currentEpisode && reelView.open) return;
  currentEpisode = episode;
  renderReel(episode);
  const index = episodes.indexOf(episode);
  for (const [selector, next] of [['.reel-prev', index - 1], ['.reel-next', index + 1]]) {
    const button = reelView.querySelector(selector);
    button.disabled = !episodes[next];
    button.onclick = () => visitScene(reelPath(episodes[next]), true);
  }
  if (!reelView.open) {
    reelView.showModal();
    const card = reelTray.querySelector('[data-number="' + episode.number + '"]').getBoundingClientRect();
    const view = reelView.getBoundingClientRect();
    reelView.querySelector('.reel-spread').style.transformOrigin = (card.left + card.width / 2 - view.left) + 'px ' +
      (card.top + card.height / 2 - view.top) + 'px';
  }
  else if (!reduceMotion.matches) reelView.querySelector('.reel-copy').animate(
    [{opacity: .55}, {opacity: 1}], {duration: 220});
  reelView.querySelector('.reel-copy').scrollTop = 0;
}

function renderScene() {
  clearTimeout(doorTimer);
  const path = location.pathname;
  const inside = !['/', '/index.html'].includes(path);
  const entering = inside && room.hidden;
  const leaving = !inside && !room.hidden;
  foyer.classList.remove('opening');
  foyer.hidden = inside;
  room.hidden = !inside;
  document.body.className = inside ? 'studio' : 'entrance';
  const episode = episodes.find(e => reelPath(e) === path);
  const inOverview = inside && (path === '/workroom.html' || path === '/workroom');
  const collectionActive = inside && (Boolean(episode) || path === '/reels.html' || path === '/reels');
  const drawersActive = inside && !inOverview && !collectionActive;
  const previous = room.dataset.view;
  const view = inOverview ? 'overview' : collectionActive ? 'reels' : drawersActive ? 'drawers' : 'entrance';
  room.dataset.view = view;
  overview.hidden = !inOverview;
  furniture.inert = !inOverview;
  furniture.setAttribute('aria-hidden', String(!inOverview));
  studioMenu.hidden = inOverview;
  collectionWall.hidden = !collectionActive;
  cabinet.hidden = !drawersActive;
  roomBack.href = inOverview ? './' : 'workroom.html';
  roomBack.querySelector('b').textContent = inOverview ? '입구' : '작업실';
  roomBack.setAttribute('aria-label', inOverview ? '입구로 돌아가기' : '작업실로 돌아가기');
  studioLinks.forEach((link, index) => {
    const active = index === 0 ? drawersActive : collectionActive;
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  if (inside && previous !== view) {
    window.scrollTo(0, 0);
    if (inOverview && previous) {
      furniture.querySelector(previous === 'reels' ? '.rail-front' : '.wood-front').focus({preventScroll:true});
    } else if (previous) roomBack.focus({preventScroll:true});
    if (!reduceMotion.matches) {
      if (entering) room.animate([{opacity:0}, {opacity:1}], {duration:420});
      if (!inOverview) (collectionActive ? collectionWall : cabinet).animate(
        [{opacity:0, transform:'translateY(8px)'}, {opacity:1, transform:'none'}],
        {duration:400, delay:previous==='overview' ? 190 : 0, fill:'backwards'});
    }
  }
  if (!drawersActive && viewing.open) viewing.close();
  if (reelView.open && !episode) hideReel(inside && collectionActive);
  reelTray.querySelector('.pulled')?.classList.remove('pulled');
  if (episode) {
    const front = reelTray.querySelector('[data-number="' + episode.number + '"]');
    front.classList.add('pulled');
    front.scrollIntoView({inline:'nearest', block:'nearest', behavior:'instant'});
    showReel(episode);
  }
  if (leaving) {
    window.scrollTo(0, 0);
    foyer.querySelector('.enter').focus({preventScroll:true});
  }
  document.title = episode ? episode.title + ' · Minimal Collector' :
    inOverview ? '작업실 · Minimal Collector' : inside ? (path.startsWith('/reels') ? '미니멀 모으기' : '서랍') + ' · Minimal Collector' : 'Minimal Collector';
}

function dismissOnBackdrop(dialog, dismiss, extraBackground = []) {
  let press;
  function isBackground(target, x, y) {
    if (extraBackground.includes(target) || target?.classList.contains('card-cell')) return true;
    if (target !== dialog) return false;
    const box = dialog.getBoundingClientRect();
    return x < box.left || x >= box.right || y < box.top || y >= box.bottom;
  }
  dialog.addEventListener('pointerdown', event => {
    press = event.isPrimary && event.button === 0 &&
      isBackground(event.target, event.clientX, event.clientY)
      ? {x: event.clientX, y: event.clientY} : null;
  });
  dialog.addEventListener('pointercancel', () => { press = null; });
  dialog.addEventListener('close', () => { press = null; });
  dialog.addEventListener('click', event => {
    const {clientX: x, clientY: y} = event;
    // Touch can keep the starting element as its target after a drag.
    const releaseTarget = document.elementFromPoint(x, y);
    const tapped = press && Math.hypot(x - press.x, y - press.y) <= 12 &&
      isBackground(releaseTarget, x, y);
    press = null;
    if (tapped) dismiss();
  });
}

function hideReel(restoreFocus) {
  reelView.querySelector('video')?.pause();
  reelView.close();
  reelView.querySelector('.screen').replaceChildren();
  if (restoreFocus) reelTray.querySelector('[data-number="' + currentEpisode.number + '"]')?.focus({preventScroll:true});
  currentEpisode = undefined;
}

function closeReel() {
  if (!reelView.open) return;
  hideReel(true);
  if (history.state?.fromRoom) history.back();
  else visitScene('/reels.html', true);
}
dismissOnBackdrop(viewing, () => viewing.close(), [
  viewing.querySelector('.viewer-backdrop'), viewing.querySelector('.mount'), viewing.querySelector('figcaption')
]);
dismissOnBackdrop(reelView, closeReel, [
  reelView.querySelector('.viewer-backdrop'), reelView.querySelector('.screen')
]);
reelView.querySelector('.reel-close').onclick = closeReel;
reelView.addEventListener('cancel', e => { e.preventDefault(); closeReel(); });
for (const link of document.querySelectorAll('.threshold, .enter, .room-header a, .wood-front, .rail-front')) {
  link.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    if (new URL(link.href).pathname === location.pathname) return;
    if (!foyer.hidden && !reduceMotion.matches) {
      if (foyer.classList.contains('opening')) return;
      foyer.classList.add('opening');
      doorTimer = setTimeout(() => visitScene(new URL(link.href).pathname), 1520);
    } else visitScene(new URL(link.href).pathname);
  });
}
window.addEventListener('popstate', renderScene);
renderScene();
