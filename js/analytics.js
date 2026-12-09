
import { db } from './lib/firebase.js';
import {
  addDoc,
  collection,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

// Exclude theme editor previews
if (!new URLSearchParams(location.search).has('theme-editor-preview')) {
  // ANALYTICS SESSION
  function session() {
    let id = sessionStorage.getItem('ni-session');

    if (!id) {
      id = crypto.randomUUID();
      sessionStorage.setItem('ni-session', id);
    }

    return id;
  }

  const sid = session();

  // DEVICE INFORMATION
  const ua = navigator.userAgent;

  const device = /ipad|tablet/i.test(ua)
    ? 'tablet'
    : /mobile|android|iphone/i.test(ua)
      ? 'mobile'
      : 'desktop';

  // REFERRER
  const host = (() => {
    try {
      return document.referrer
        ? new URL(document.referrer).hostname
        : '';
    } catch {
      return '';
    }
  })();

  const base = {
    path: location.pathname,
    session_id: sid,
    device,
    referrer_host: host,
  };

  // SAVE ANALYTICS EVENT TO FIRESTORE
  async function send(eventName, label = '') {
    try {
      await addDoc(collection(db, 'analyticsEvents'), {
        ...base,
        event_name: eventName,
        label: String(label || '').slice(0, 200),
        created_at: serverTimestamp(),
      });
    } catch (error) {
      console.error('Analytics event could not be saved:', error);
    }
  }

  // GLOBAL TRACKING FUNCTION
  window.nobleTrack = send;

  // PAGE VIEW
  send('page_view', document.title);

  // EVENTS DISPATCHED BY OTHER WEBSITE SCRIPTS
  window.addEventListener('portfolio:analytics', (event) => {
    const detail = event.detail || {};

    if (!detail.event_name) return;

    send(detail.event_name, detail.label || '');
  });

  // LINK TRACKING
  document.addEventListener('click', (event) => {
    const anchor = event.target.closest('a');

    if (!anchor) return;

    const url = new URL(anchor.href, location.href);

    if (url.origin !== location.origin) {
      send('external_click', url.hostname);
    }

    if (
      /download/i.test(anchor.textContent || '') ||
      anchor.hasAttribute('download')
    ) {
      send(
        'resource_download',
        anchor.dataset.analyticsLabel ||
          anchor.textContent.trim().slice(0, 120),
      );
    }
  });

  // BACK TO TOP BUTTON
  const backTop = document.createElement('button');

  backTop.type = 'button';
  backTop.className = 'platform-back-top';
  backTop.textContent = '↑';
  backTop.setAttribute('aria-label', 'Back to top');

  document.body.append(backTop);

  const updateTop = () => {
    backTop.classList.toggle('visible', window.scrollY > 500);
  };

  window.addEventListener('scroll', updateTop, { passive: true });

  updateTop();

  backTop.addEventListener('click', () => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  });
}
