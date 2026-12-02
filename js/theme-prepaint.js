/* Set theme and enhancement state before styles render to avoid a theme flash. */
document.documentElement.classList.add('js');

try {
  if (localStorage.getItem('nobleigwe-theme') === 'light') {
    document.documentElement.dataset.theme = 'light';
    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.content = '#f7f7f5';
  }
} catch {
  // Storage can be unavailable in private browsing; retain the CSS default.
}
