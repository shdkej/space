const foyer = document.querySelector('.foyer');
const room = document.querySelector('.room');
const reelView = document.querySelector('.reel-view');
const reelTray = document.querySelector('#reel-drawer');
const collectionWall = document.querySelector('.collection-wall');
const studioMenu = document.querySelector('.studio-menu');
const studioLinks = [...studioMenu.querySelectorAll('a')];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const reelPath = e => '/reels/' + String(e.number).padStart(2, '0') + '.html';
let currentEpisode;
let doorTimer;
let closeTimer;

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
  front.setAttribute('aria-label', episode.number + '편 ' + episode.subject + ' 영상과 설명 보기');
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

function showReel(episode) {
  if (episode === currentEpisode && reelView.open) return;
  currentEpisode = episode;
  const screen = reelView.querySelector('.screen');
  screen.querySelector('video')?.pause();
  screen.replaceChildren();
  if (episode.video) {
    const video = document.createElement('video');
    video.controls = video.playsInline = true;
    video.preload = 'none';
    video.poster = 'reels/' + episode.poster;
    video.src = 'reels/' + episode.video;
    video.setAttribute('aria-label', episode.subject + ' 릴스');
    screen.append(video);
  }
  reelView.querySelector('.reel-meta').textContent = '미니멀 모으기 ' + String(episode.number).padStart(2, '0') + ' / ' + episode.category;
  reelView.querySelector('h2').textContent = episode.title;
  reelView.querySelector('h3').textContent = episode.subject;
  reelView.querySelector('.reel-text').replaceChildren(...episode.paragraphs.map(p => element('p', '', p)));
  const footer = reelView.querySelector('footer');
  footer.replaceChildren();
  for (const credit of episode.credits || []) {
    const source = element('a', '', '사진 원본');
    const license = element('a', '', credit.label);
    source.href = credit.source;
    license.href = credit.license;
    const line = element('p', '', credit.text + ' ');
    line.append(source, ' · ', license);
    footer.append(line);
  }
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
  clearTimeout(closeTimer);
  const path = location.pathname;
  const inside = !['/', '/index.html'].includes(path);
  const entering = inside && room.hidden;
  const leaving = !inside && !room.hidden;
  foyer.classList.remove('opening');
  foyer.hidden = inside;
  room.hidden = !inside;
  document.body.className = inside ? 'studio' : 'entrance';
  if (entering) {
    if (!reduceMotion.matches) room.animate([{opacity:0}, {opacity:1}], {duration:420});
    studioLinks[0].focus({preventScroll:true});
  }
  const episode = episodes.find(e => reelPath(e) === path);
  const collectionActive = inside && (Boolean(episode) || path === '/reels.html' || path === '/reels');
  const switched = inside && collectionWall.hidden === collectionActive;
  collectionWall.hidden = !collectionActive;
  cabinet.hidden = collectionActive;
  studioLinks.forEach((link, index) => {
    if ((index === 1) === collectionActive) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  if (switched) {
    window.scrollTo(0, 0);
    const surface = collectionActive ? collectionWall : cabinet;
    if (!reduceMotion.matches) surface.animate(
      [{opacity: .1, transform: 'translateY(12px)'}, {opacity: 1, transform: 'none'}], {duration: 300});
  }
  if ((!inside || collectionActive) && viewing.open) viewing.close();
  const closing = reelView.open && !episode;
  reelView.classList.remove('closing');
  if (closing) {
    reelView.querySelector('video')?.pause();
    const finish = () => {
      reelView.close();
      reelView.querySelector('.screen').replaceChildren();
      if (inside) reelTray.querySelector('[data-number="' + currentEpisode.number + '"]')?.focus({preventScroll:true});
      currentEpisode = undefined;
    };
    if (inside && !reduceMotion.matches) {
      reelView.classList.add('closing');
      closeTimer = setTimeout(finish, 180);
    } else finish();
  }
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
    inside ? (path.startsWith('/reels') ? '미니멀 모으기' : '서랍') + ' · Minimal Collector' : 'Minimal Collector';
}

function dismissOnBackdrop(dialog, dismiss, extraBackground = []) {
  let press;
  function isBackground(target, x, y) {
    if (extraBackground.includes(target)) return true;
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

function closeReel() {
  if (reelView.classList.contains('closing')) return;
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
for (const link of document.querySelectorAll('.threshold, .enter, .room-header a')) {
  link.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    if (new URL(link.href).pathname === location.pathname) return;
    if (!foyer.hidden && !reduceMotion.matches) {
      if (foyer.classList.contains('opening')) return;
      foyer.classList.add('opening');
      doorTimer = setTimeout(() => visitScene('/studio.html'), 1520);
    } else visitScene(new URL(link.href).pathname);
  });
}
window.addEventListener('popstate', renderScene);
renderScene();
