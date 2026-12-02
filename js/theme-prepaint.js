/* Apply the remembered visitor mode and cached theme tokens before CSS paints. */
document.documentElement.classList.add('js');
const root = document.documentElement;
const preferenceKey = 'nobleigwe-theme';
const cacheKey = 'nobleigwe-published-themes';
try {
  const saved = localStorage.getItem(preferenceKey);
  const mode = saved || (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  root.dataset.theme = mode === 'light' ? 'light' : 'dark';
  root.style.colorScheme = mode;
  const themes = new URLSearchParams(window.location.search).has('theme-editor-preview')
    ? {}
    : JSON.parse(localStorage.getItem(cacheKey) || '{}');
  const tokens = themes[mode];
  if (tokens && typeof tokens === 'object') {
    Object.entries(tokens).forEach(([key, value]) => {
      if (key !== 'elements' && key !== 'logo_url' && !key.endsWith('-opacity') && typeof value === 'string') {
        const opacity = Number(tokens[`${key}-opacity`] ?? 100);
        const match = /^#([\da-f]{6})$/i.exec(value);
        let color = value;
        if (match && opacity < 100) {
          const parsed = Number.parseInt(match[1], 16);
          color = `rgba(${parsed >> 16}, ${(parsed >> 8) & 255}, ${parsed & 255}, ${opacity / 100})`;
        }
        root.style.setProperty(`--theme-${key}`, color);
      }
    });
    const safeColor = (value) => /^#[\da-f]{6}$/i.test(value || '') ? value : '';
    const rules = [];
    Object.entries(tokens.elements || {}).forEach(([key, colors]) => {
      const safeKey = key.replace(/[^a-zA-Z0-9_-]/g, '');
      const themeSelector = mode === 'light' ? "html[data-theme='light']" : "html:not([data-theme='light'])";
      const selector = `${themeSelector} body [data-theme-key][data-theme-key="${safeKey}"]`;
      const text = safeColor(colors.text);
      const background = safeColor(colors.background);
      const border = safeColor(colors.border);
      const hover = safeColor(colors.hover);
      if (text) rules.push(`${selector}{--theme-element-text:${text};color:var(--theme-element-text) !important;-webkit-text-fill-color:var(--theme-element-text) !important;}`);
      if (background) rules.push(`${selector}{--theme-element-background:${background};background-color:var(--theme-element-background) !important;}`);
      if (border) rules.push(`${selector}{--theme-element-border:${border};border-color:var(--theme-element-border) !important;}`);
      if (hover) rules.push(`${selector}{--theme-element-hover:${hover};}${selector}:hover{color:var(--theme-element-hover) !important;border-color:var(--theme-element-hover) !important;}`);
      const hoverBackground = safeColor(colors.hoverBackground);
      if (hoverBackground) rules.push(`${selector}{--theme-element-hover-background:${hoverBackground};}${selector}:hover{background-color:var(--theme-element-hover-background) !important;}`);

    });
    if (rules.length) {
      const style = document.createElement('style');
      style.id = 'cached-published-theme';
      style.textContent = rules.join('\n');
      document.head.append(style);
    }
  }
} catch {
  const fallbackMode = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  root.dataset.theme = fallbackMode;
  root.style.colorScheme = fallbackMode;
}
