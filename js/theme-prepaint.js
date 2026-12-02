/* Apply the remembered visitor mode and cached theme tokens before CSS paints. */
document.documentElement.classList.add('js');
const root = document.documentElement;
const preferenceKey = 'nobleigwe-theme';
const cacheKey = 'nobleigwe-published-themes';
try {
  const saved = localStorage.getItem(preferenceKey);
  const mode = saved || (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  root.dataset.theme = mode;
  const themes = JSON.parse(localStorage.getItem(cacheKey) || '{}');
  const tokens = themes[mode];
  if (tokens && typeof tokens === 'object') {
    Object.entries(tokens).forEach(([key, value]) => {
      if (key !== 'elements' && typeof value === 'string') root.style.setProperty(`--theme-${key}`, value);
    });
  }
} catch {
  root.dataset.theme = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}
