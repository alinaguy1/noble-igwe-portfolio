import { getClient } from './supabase-client.js';

if (!new URLSearchParams(location.search).has('theme-editor-preview')) {
  const db = await getClient();
  let sid = sessionStorage.getItem('ni-session');
  if (!sid) {
    sid = crypto.randomUUID();
    sessionStorage.setItem('ni-session', sid);
  }
  const ua = navigator.userAgent;
  const device = /ipad|tablet/i.test(ua)
    ? 'tablet'
    : /mobile|android|iphone/i.test(ua)
      ? 'mobile'
      : 'desktop';
  const host = (() => {
    try {
      return document.referrer ? new URL(document.referrer).hostname : '';
    } catch {
      return '';
    }
  })();
  const base = { path: location.pathname, session_id: sid, device, referrer_host: host };
  const send = (event_name, label = '') =>
    db
      .from('analytics_events')
      .insert({ ...base, event_name, label })
      .then(() => {});
  send('page_view', document.title);
  window.nobleTrack = send;
  document.addEventListener('click', (event) => {
    const anchor = event.target.closest('a');
    if (!anchor) return;
    const url = new URL(anchor.href, location.href);
    if (url.origin !== location.origin) send('external_click', url.hostname);
    if (/download/i.test(anchor.textContent) || anchor.hasAttribute('download')) {
      send(
        'resource_download',
        anchor.dataset.analyticsLabel || anchor.textContent.trim().slice(0, 120),
      );
    }
  });

  const backTop = document.createElement('button');
  backTop.type = 'button';
  backTop.className = 'platform-back-top';
  backTop.textContent = '↑';
  backTop.setAttribute('aria-label', 'Back to top');
  document.body.append(backTop);
  const updateTop = () => backTop.classList.toggle('visible', window.scrollY > 500);
  window.addEventListener('scroll', updateTop, { passive: true });
  updateTop();
  backTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
}
