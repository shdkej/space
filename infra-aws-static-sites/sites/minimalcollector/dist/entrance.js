const foyer = document.querySelector('.foyer');
const room = document.querySelector('.room');
const reelView = document.querySelector('.reel-view');
const reelTray = document.querySelector('#reel-drawer');
const reelRow = reelTray.closest('.row');
const reelHandle = reelRow.querySelector('.handle');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const reelPath = e => '/reels/' + String(e.number).padStart(2, '0') + '.html';
let currentEpisode;
let doorTimer;
let closeTimer;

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
    reelView.style.transformOrigin = (card.left + card.width / 2 - view.left) + 'px ' +
      (card.top + card.height / 2 - view.top) + 'px';
  }
  else if (!reduceMotion.matches) reelView.querySelector('.reel-spread').animate(
    [{opacity: .55, transform: 'translateX(8px)'}, {opacity: 1, transform: 'none'}], {duration: 220});
  reelView.scrollTop = 0;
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
    room.querySelector('h1').focus({preventScroll:true});
  }
  const episode = episodes.find(e => reelPath(e) === path);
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
  if (episode || path === '/reels.html' || path === '/reels') {
    const card = episode && reelTray.querySelector('[data-number="' + episode.number + '"]').closest('.card');
    if (!closing) {
      reelRow.scrollLeft = reelRow.clientWidth - reelHandle.offsetWidth + (card ? card.offsetLeft - reelTray.offsetLeft : 0);
      reelRow.scrollIntoView({block:'nearest', behavior:'instant'});
    }
    if (episode) showReel(episode);
  }
  if (leaving) {
    window.scrollTo(0, 0);
    foyer.querySelector('.enter').focus({preventScroll:true});
  }
  document.title = episode ? episode.title + ' · Minimal Collector' :
    inside ? (path.startsWith('/reels') ? '미니멀 모으기' : '서랍') + ' · Minimal Collector' : 'Minimal Collector';
}

function closeReel() {
  if (history.state?.fromRoom) history.back();
  else visitScene('/reels.html', true);
}
reelView.querySelector('.reel-close').onclick = closeReel;
reelView.addEventListener('cancel', e => { e.preventDefault(); closeReel(); });
for (const link of document.querySelectorAll('.threshold, .enter, .room-header a')) {
  link.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    if (!foyer.hidden && !reduceMotion.matches) {
      if (foyer.classList.contains('opening')) return;
      foyer.classList.add('opening');
      doorTimer = setTimeout(() => visitScene('/studio.html'), 1520);
    } else visitScene(new URL(link.href).pathname);
  });
}
window.addEventListener('popstate', renderScene);
renderScene();
