/* Load Clarity only after an affirmative site-specific choice. */
(() => {
  const key = 'minimalcollector-clarity-choice';
  const panel = document.querySelector('#analytics-choice');
  const settings = document.querySelector('#analytics-settings');
  let choice;
  try { choice = localStorage.getItem(key); } catch (_) { choice = null; }

  function startClarity() {
    // Never send an inbound URL with unreviewed query parameters to a replay service.
    if (location.search || window.clarity) return;
    window.clarity = function () {
      (window.clarity.q = window.clarity.q || []).push(arguments);
    };
    clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' });
    const tag = document.createElement('script');
    tag.async = true;
    tag.src = 'https://www.clarity.ms/tag/zn5se996f0';
    document.head.append(tag);
  }

  if (choice === 'yes') startClarity();
  panel.hidden = choice === 'yes' || choice === 'no';
  if (location.hash === '#analytics-settings') panel.hidden = false;
  settings.addEventListener('click', () => {
    panel.hidden = false;
    panel.querySelector('button').focus();
  });
  panel.addEventListener('click', event => {
    const button = event.target.closest('button[data-analytics]');
    if (!button) return;
    const next = button.dataset.analytics;
    try { localStorage.setItem(key, next); }
    catch (_) { if (next === 'yes') return; }
    panel.hidden = true;
    const returnTarget = document.body.classList.contains('entrance')
      ? settings : document.querySelector('.room-back');
    returnTarget?.focus();
    if (next === 'yes') startClarity();
    else if (choice === 'yes') {
      clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: 'denied' });
      location.reload();
    }
    choice = next;
  });
  window.addEventListener('storage', event => {
    if (event.key === key && event.newValue !== choice) location.reload();
  });
})();
