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
      if (key !== 'elements' && !key.endsWith('-opacity') && typeof value === 'string') {
        const opacity = Number(tokens[`${key}-opacity`] ?? 100);
        const match = /^#([\\da-f]{6})$/i.exec(value);
        let color = value;
        if (match && opacity < 100) {
          const parsed = Number.parseInt(match[1], 16);
          color = `rgba(${parsed >> 16}, ${(parsed >> 8) & 255}, ${parsed & 255}, ${opacity / 100})`;
        }
        root.style.setProperty(`--theme-${key}`, color);
      }
    });
  }
} catch {
  root.dataset.theme = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}
