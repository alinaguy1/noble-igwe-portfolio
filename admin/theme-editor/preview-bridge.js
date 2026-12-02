const PAGE_URLS = {
  home: '/index.html?theme-editor-preview=1',
  work: '/index.html?theme-editor-preview=1#work',
  experience: '/index.html?theme-editor-preview=1#experience',
  contact: '/index.html?theme-editor-preview=1#contact',
  about: '/about.html?theme-editor-preview=1',
  library: '/resources.html?theme-editor-preview=1',
};

const KEY_STYLE_ID = 'noble-theme-preview-styles';

function rgbToHex(value) {
  const match = value.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (!match) return '#000000';
  return `#${match.slice(1, 4).map((part) => Number(part).toString(16).padStart(2, '0')).join('')}`;
}

function elementName(element) {
  const tag = element.tagName.toLowerCase();
  const classes = Array.from(element.classList || []).slice(0, 2).join('.');
  const label = element.getAttribute('aria-label') || element.getAttribute('title') ||
    element.id || (classes ? `${tag}.${classes}` : tag) || element.dataset.themeKey;
  return String(label).replace(/[-_]/g, ' ').slice(0, 52);
}

function assignThemeKeys(document) {
  let index = 0;
  const assign = (element) => {
    if (['SCRIPT', 'STYLE', 'LINK', 'META'].includes(element.tagName)) return;
    if (!element.dataset.themeKey) {
      const id = element.id ? element.id.toLowerCase().replace(/[^a-z0-9]+/g, '-') : '';
      element.dataset.themeKey = id ? `id-${id}` : `auto-${String(++index).padStart(4, '0')}`;
    }
  };
  document.querySelectorAll('body *').forEach(assign);
  return assign;
}

function colorWithOpacity(color, opacity = 100) {
  if (opacity >= 100) return color;
  const match = /^#([\da-f]{6})$/i.exec(color || '');
  if (!match) return color;
  const value = Number.parseInt(match[1], 16);
  return `rgba(${value >> 16}, ${(value >> 8) & 255}, ${value & 255}, ${opacity / 100})`;
}

export class PreviewBridge {
  constructor(iframe, onSelect) {
    this.iframe = iframe;
    this.onSelect = onSelect;
    this.selected = null;
    this.hovered = null;
    this.mode = 'dark';
    this.tokens = {};
    this.page = 'home';
    iframe.addEventListener('load', () => this.connect());
  }

  navigate(page) {
    this.page = page;
    this.selected?.classList.remove('theme-editor-selected');
    this.selected = null;
    this.onSelect(null);
    this.iframe.src = PAGE_URLS[page] || PAGE_URLS.home;
  }

  connect() {
    const document = this.iframe.contentDocument;
    if (!document) return;
    const assignNewThemeKey = assignThemeKeys(document);
    if (this.mode === 'light') document.documentElement.dataset.theme = 'light';
    else document.documentElement.removeAttribute('data-theme');
    this.injectEditorStyles(document);
    this.apply(this.tokens, this.mode);
    document.addEventListener('pointerover', (event) => {
      const target = event.target.closest('[data-theme-key]');
      if (!target || target === this.selected) return;
      this.hovered = target;
      target.classList.add('theme-editor-hover');
      this.showOutline(target, 'hover', event);
    });
    document.addEventListener('pointerout', (event) => {
      const target = event.target.closest('[data-theme-key]');
      if (!target || target === this.selected) return;
      target.classList.remove('theme-editor-hover');
      this.hideOutline();
    });
    document.addEventListener('click', (event) => {
      const target = event.target.closest('[data-theme-key]');
      if (!target) return;
      event.preventDefault();
      event.stopPropagation();
      this.select(target);
    }, true);
    document.addEventListener('submit', (event) => {
      event.preventDefault();
      event.stopPropagation();
    }, true);
    const observer = new MutationObserver((records) => records.forEach((record) => {
      record.addedNodes.forEach((node) => {
        if (node.nodeType !== Node.ELEMENT_NODE) return;
        assignNewThemeKey(node);
        node.querySelectorAll('*').forEach(assignNewThemeKey);
      });
    }));
    observer.observe(document.body, { childList: true, subtree: true });
  }

  injectEditorStyles(document) {
    if (document.getElementById(KEY_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = KEY_STYLE_ID;
    style.textContent = `
      [data-theme-key] { cursor: crosshair !important; }
      .theme-editor-hover { outline: 1px solid #0097dc !important; outline-offset: 2px !important; }
      .theme-editor-selected { outline: 2px solid #dd052c !important; outline-offset: 2px !important; }
      #theme-editor-hover-label { position:fixed; z-index:2147483647; padding:6px 9px; border:1px solid #0097dc; background:#050505; color:#fff; font:11px/1.2 'DM Mono',monospace; pointer-events:none; max-width:170px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
      #theme-editor-hover-label[hidden] { display:none; }
    `;
    document.head.append(style);
  }

  showOutline(element, state, event) {
    element.dataset.themeEditorState = state;
    const document = this.iframe.contentDocument;
    let label = document.getElementById('theme-editor-hover-label');
    if (!label) {
      label = document.createElement('div');
      label.id = 'theme-editor-hover-label';
      label.setAttribute('aria-hidden', 'true');
      document.body.append(label);
    }
    label.textContent = elementName(element);
    label.style.left = `${Math.max(8, Math.min(event.clientX + 12, document.documentElement.clientWidth - 180))}px`;
    label.style.top = `${Math.max(8, Math.min(event.clientY + 12, document.documentElement.clientHeight - 36))}px`;
    label.hidden = false;
  }

  hideOutline() {
    this.hovered?.removeAttribute('data-theme-editor-state');
    this.hovered?.classList.remove('theme-editor-hover');
    const label = this.iframe.contentDocument?.getElementById('theme-editor-hover-label');
    if (label) label.hidden = true;
    this.hovered = null;
  }

  select(element) {
    this.hideOutline();
    this.selected?.classList.remove('theme-editor-selected');
    this.selected = element;
    element.classList.add('theme-editor-selected');
    this.onSelect({
      key: element.dataset.themeKey,
      name: elementName(element),
      text: rgbToHex(this.iframe.contentWindow.getComputedStyle(element).color),
      background: rgbToHex(this.iframe.contentWindow.getComputedStyle(element).backgroundColor),
      border: rgbToHex(this.iframe.contentWindow.getComputedStyle(element).borderColor),
      isLogo: element.matches('img.logo-img'),
      imageSrc: element.matches('img') ? element.currentSrc || element.src : '',
    });
  }

  apply(tokens, mode) {
    this.tokens = tokens || {};
    this.mode = mode || 'dark';
    const document = this.iframe.contentDocument;
    if (!document?.documentElement) return;
    const root = document.documentElement;
    if (this.mode === 'light') root.dataset.theme = 'light';
    else root.removeAttribute('data-theme');
    Object.entries(this.tokens).forEach(([key, value]) => {
      if (key === 'elements' || key === 'logo_url' || key.endsWith('-opacity') || !value) return;
      root.style.setProperty(`--theme-${key}`, colorWithOpacity(value, this.tokens[`${key}-opacity`] ?? 100));
    });
    const logoUrl = typeof this.tokens.logo_url === 'string' ? this.tokens.logo_url.trim() : '';
    document.querySelectorAll('.logo-img').forEach((image) => {
      const fallback = this.mode === 'light'
        ? (image.dataset.lightThemeSrc || '/assets/images/logo-light.svg')
        : (image.dataset.darkThemeSrc || '/assets/images/logo.svg');
      const target = logoUrl || fallback;
      if (logoUrl) {
        if (this.mode === 'light') image.dataset.lightThemeSrc = logoUrl;
        else image.dataset.darkThemeSrc = logoUrl;
      }
      if (image.getAttribute('src') !== target) image.setAttribute('src', target);
      image.classList.add('is-theme-ready');
    });
    this.applyElementStyles(document);
  }

  applyElementStyles(document) {
    let style = document.getElementById('theme-editor-element-overrides');
    if (!style) {
      style = document.createElement('style');
      style.id = 'theme-editor-element-overrides';
      document.head.append(style);
    }
    const rules = [];
    Object.entries(this.tokens.elements || {}).forEach(([key, colors]) => {
      const themeSelector = this.mode === 'light' ? "html[data-theme='light']" : "html:not([data-theme='light'])";
      const selector = `${themeSelector} body [data-theme-key="${key.replace(/[^a-zA-Z0-9_-]/g, '')}"]`;
      if (colors.text) rules.push(`${selector}{--theme-element-text:${colors.text};color:var(--theme-element-text) !important;-webkit-text-fill-color:var(--theme-element-text) !important;}`);
      if (colors.background) rules.push(`${selector}{--theme-element-background:${colors.background};background-color:var(--theme-element-background) !important;}`);
      if (colors.border) rules.push(`${selector}{--theme-element-border:${colors.border};border-color:var(--theme-element-border) !important;}`);
      if (colors.hover) rules.push(`${selector}{--theme-element-hover:${colors.hover};}${selector}:hover{color:var(--theme-element-hover) !important;border-color:var(--theme-element-hover) !important;}`);
      if (colors.hoverBackground) rules.push(`${selector}{--theme-element-hover-background:${colors.hoverBackground};}${selector}:hover{background-color:var(--theme-element-hover-background) !important;}`);
    });
    style.textContent = rules.join('\n');
  }
}

export const previewPages = Object.keys(PAGE_URLS);
