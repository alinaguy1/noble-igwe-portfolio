export function renderInspector(container, selection, colors, onChange) {
  container.replaceChildren();
  if (!selection) {
    const empty = document.createElement('p');
    empty.className = 'theme-editor-empty';
    empty.textContent = 'Select an element in the preview to inspect its colors.';
    container.append(empty);
    return;
  }

  const heading = document.createElement('h3');
  heading.textContent = selection.name;
  const detail = document.createElement('p');
  detail.className = 'theme-editor-key';
  detail.textContent = selection.key;
  container.append(heading, detail);

  [
    ['text', 'Text color'],
    ['background', 'Background'],
    ['border', 'Border'],
    ['hover', 'Hover text / border'],
    ['hoverBackground', 'Hover background'],
  ].forEach(([property, label]) => {
    const row = document.createElement('label');
    row.className = 'theme-inspector-control';
    const caption = document.createElement('span');
    caption.textContent = label;
    const picker = document.createElement('input');
    picker.type = 'color';
    picker.value = colors[property] || '#ffffff';
    picker.addEventListener('input', () => {
      hex.value = picker.value;
      onChange(property, picker.value);
    });
    const hex = document.createElement('input');
    hex.type = 'text';
    hex.value = colors[property] || '';
    hex.maxLength = 7;
    hex.placeholder = '#RRGGBB';
    hex.addEventListener('change', () => {
      if (/^#[\da-f]{6}$/i.test(hex.value)) {
        picker.value = hex.value;
        onChange(property, hex.value);
      }
    });
    row.append(caption, picker, hex);
    container.append(row);
  });
}
