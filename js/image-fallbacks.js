const FALLBACK_HANDLERS = {
  hide(image) {
    image.hidden = true;
  },
  wordmark(image) {
    image.hidden = true;
    const fallback = image.previousElementSibling;
    if (fallback) fallback.hidden = false;
  },
  signature(image, eventType) {
    const fallback = image.previousElementSibling;
    const loaded = eventType === 'load';
    image.hidden = !loaded;
    if (fallback) fallback.hidden = loaded;
  },
};

function applyImageFallback(event) {
  const image = event.target;
  if (!(image instanceof HTMLImageElement)) return;

  const fallbackName = image.dataset.imageFallback;
  if (Object.hasOwn(FALLBACK_HANDLERS, fallbackName)) {
    FALLBACK_HANDLERS[fallbackName](image, event.type);
  }
}

document.addEventListener('error', applyImageFallback, true);
document.addEventListener('load', applyImageFallback, true);
