export class TokenStore {
  constructor(initialThemes, onChange) {
    this.themes = structuredClone(initialThemes);
    this.mode = 'dark';
    this.history = [];
    this.future = [];
    this.onChange = onChange;
    this.record();
  }

  get current() {
    return this.themes[this.mode];
  }

  setMode(mode) {
    this.mode = mode;
    this.onChange(this.current, this.mode);
  }

  updateToken(key, value) {
    this.commit((tokens) => {
      tokens[key] = value;
    });
  }

  updateElement(key, property, value) {
    this.commit((tokens) => {
      tokens.elements ||= {};
      tokens.elements[key] ||= {};
      tokens.elements[key][property] = value;
    });
  }

  replaceMode(mode, tokens) {
    this.mode = mode;
    this.commit((_current, themes) => {
      themes[mode] = structuredClone(tokens);
    });
  }

  duplicate(from, to) {
    // Colours only: a logo is artwork for one background, so it must never be copied across modes.
    this.commit((_current, themes) => {
      const copy = structuredClone(themes[from]);
      delete copy.logo_url;
      if (themes[to]?.logo_url) copy.logo_url = themes[to].logo_url;
      themes[to] = copy;
    });
  }

  resetMode(defaults) {
    this.commit((_current, themes) => {
      themes[this.mode] = structuredClone(defaults);
    });
  }

  resetToken(key, value, opacity = 100) {
    this.commit((tokens) => {
      tokens[key] = value;
      tokens[`${key}-opacity`] = opacity;
    });
  }

  undo() {
    if (this.history.length < 2) return;
    this.future.push(this.history.pop());
    this.themes = structuredClone(this.history[this.history.length - 1]);
    this.onChange(this.current, this.mode);
  }

  redo() {
    if (!this.future.length) return;
    const next = this.future.pop();
    this.history.push(structuredClone(next));
    this.themes = structuredClone(next);
    this.onChange(this.current, this.mode);
  }

  commit(change) {
    const next = structuredClone(this.themes);
    change(next[this.mode], next);
    this.themes = next;
    this.record();
    this.onChange(this.current, this.mode);
  }

  record() {
    this.history.push(structuredClone(this.themes));
    if (this.history.length > 60) this.history.shift();
    this.future = [];
  }
}
