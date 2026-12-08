export const THEME_MODES = ['dark', 'light'];

export const TOKEN_GROUPS = [
  { label: 'Page', tokens: ['page-bg', 'surface', 'surface-raised', 'text-primary', 'text-muted', 'border'] },
  { label: 'Brand', tokens: ['brand-blue', 'brand-red'] },
  { label: 'Navigation', tokens: ['nav-bg', 'nav-text', 'nav-hover'] },
  { label: 'Hero', tokens: ['hero-bg', 'hero-title', 'hero-copy'] },
  { label: 'Work', tokens: ['work-bg', 'work-card'] },
  { label: 'Experience', tokens: ['experience-bg', 'experience-card'] },
  { label: 'Contact', tokens: ['contact-bg', 'contact-copy'] },
  { label: 'About', tokens: ['about-bg', 'about-copy'] },
  { label: 'Resources', tokens: ['library-bg', 'library-card'] },
  { label: 'Cards', tokens: ['card-bg', 'card-border'] },
  { label: 'Buttons', tokens: ['button-bg', 'button-text', 'button-hover'] },
  { label: 'Typography', tokens: ['heading-text', 'body-text', 'muted-text'] },
  { label: 'Links', tokens: ['link', 'link-hover'] },
  { label: 'Forms', tokens: ['form-bg', 'form-text', 'form-border'] },
  { label: 'Footer', tokens: ['footer-bg', 'footer-text'] },
  { label: 'Borders', tokens: ['border-subtle', 'border-strong'] },
];

export const TOKEN_LABELS = {
  'page-bg': 'Page background', surface: 'Surface', 'surface-raised': 'Raised surface',
  'brand-blue': 'Brand blue', 'brand-red': 'Brand red',
  'text-primary': 'Primary text', 'text-muted': 'Muted text', border: 'Border',
  'nav-bg': 'Navigation background', 'nav-text': 'Navigation text', 'nav-hover': 'Navigation hover',
  'hero-bg': 'Hero background', 'hero-title': 'Hero title', 'hero-copy': 'Hero copy',
  'work-bg': 'Work background', 'work-card': 'Work card',
  'experience-bg': 'Experience background', 'experience-card': 'Experience card',
  'contact-bg': 'Contact background', 'contact-copy': 'Contact copy',
  'about-bg': 'About background', 'about-copy': 'About copy',
  'library-bg': 'Resources background', 'library-card': 'Resources card',
  'card-bg': 'Card background', 'card-border': 'Card border',
  'button-bg': 'Button background', 'button-text': 'Button text', 'button-hover': 'Button hover',
  'heading-text': 'Heading text', 'body-text': 'Body text', 'muted-text': 'Muted text',
  link: 'Link', 'link-hover': 'Link hover',
  'form-bg': 'Form background', 'form-text': 'Form text', 'form-border': 'Form border',
  'footer-bg': 'Footer background', 'footer-text': 'Footer text',
  'border-subtle': 'Subtle border', 'border-strong': 'Strong border',
};

const palette = {
  dark: {
    'brand-blue': '#0097dc', 'brand-red': '#dd052c',
    'page-bg': '#000000', surface: '#0b0b0b', 'surface-raised': '#111111',
    'text-primary': '#ffffff', 'text-muted': '#a3a3a3', border: '#262626',
    'nav-bg': '#000000', 'nav-text': '#d0d0d0', 'nav-hover': '#0097dc',
    'hero-bg': '#000000', 'hero-title': '#ffffff', 'hero-copy': '#a3a3a3',
    'work-bg': '#000000', 'work-card': '#000000',
    'experience-bg': '#0b0b0b', 'experience-card': '#0b0b0b',
    'contact-bg': '#000000', 'contact-copy': '#a3a3a3',
    'about-bg': '#000000', 'about-copy': '#a3a3a3',
    'library-bg': '#000000', 'library-card': '#000000',
    'card-bg': '#0b0b0b', 'card-border': '#262626',
    'button-bg': '#dd052c', 'button-text': '#ffffff', 'button-hover': '#f00a33',
    'heading-text': '#ffffff', 'body-text': '#ffffff', 'muted-text': '#a3a3a3',
    link: '#0097dc', 'link-hover': '#0097dc',
    'form-bg': '#0b0b0b', 'form-text': '#ffffff', 'form-border': '#262626',
    'footer-bg': '#000000', 'footer-text': '#a3a3a3',
    'border-subtle': '#262626', 'border-strong': '#0097dc',
  },
  light: {
    'brand-blue': '#0097dc', 'brand-red': '#dd052c',
    'page-bg': '#f7f7f5', surface: '#f0f0ed', 'surface-raised': '#e9e9e6',
    'text-primary': '#171717', 'text-muted': '#626262', border: '#d7d7d2',
    'nav-bg': '#f7f7f5', 'nav-text': '#171717', 'nav-hover': '#0097dc',
    'hero-bg': '#f7f7f5', 'hero-title': '#171717', 'hero-copy': '#626262',
    'work-bg': '#f7f7f5', 'work-card': '#ffffff',
    'experience-bg': '#f7f7f5', 'experience-card': '#f7f7f5',
    'contact-bg': '#f7f7f5', 'contact-copy': '#626262',
    'about-bg': '#f7f7f5', 'about-copy': '#626262',
    'library-bg': '#f7f7f5', 'library-card': '#ffffff',
    'card-bg': '#ffffff', 'card-border': '#dededb',
    'button-bg': '#dd052c', 'button-text': '#ffffff', 'button-hover': '#f00a33',
    'heading-text': '#171717', 'body-text': '#171717', 'muted-text': '#626262',
    link: '#0097dc', 'link-hover': '#0097dc',
    'form-bg': '#ffffff', 'form-text': '#171717', 'form-border': '#c8c8c4',
    'footer-bg': '#f7f7f5', 'footer-text': '#626262',
    'border-subtle': '#d7d7d2', 'border-strong': '#007bb8',
  },
};

export function createDefaultThemes() {
  return Object.fromEntries(THEME_MODES.map((mode) => {
    const tokens = {
      ...palette[mode],
      ...Object.fromEntries(Object.keys(palette[mode]).map((key) => [`${key}-opacity`, 100])),
      elements: {},
    };
    tokens['nav-bg-opacity'] = mode === 'dark' ? 88 : 97;
    return [mode, tokens];
  }));
}
