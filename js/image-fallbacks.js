const FALLBACK_HANDLERS = {
  hide(image) {
    image.hidden = true;
  },
  wordmark(image) {
    image.hidden = true;
    const fallback = image.previousElementSibling;
    if (fallback) fallback.hidden = false;
  },
  signature(image) {
    image.hidden = false;
    const fallback = image.previousElementSibling;
    if (fallback) fallback.hidden = true;
  }
};

function applyImageFallback(event) {
  const image = event.target;
  if (!(image instanceof HTMLImageElement)) return;

  const handler = FALLBACK_HANDLERS[image.dataset.imageFallback];
  if (handler) handler(image);
}

document.addEventListener('error', applyImageFallback, true);
document.addEventListener('load', applyImageFallback, true);
