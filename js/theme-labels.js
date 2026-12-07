const themeMenu = document.getElementById('theme-menu');
if (themeMenu) {
  themeMenu.setAttribute('aria-label', 'Darstellung');
  themeMenu.querySelector('span').textContent = 'Darstellung';
  for (const [mode, label] of Object.entries({ auto: 'System', light: 'Hell', dark: 'Dunkel' })) {
    themeMenu.parentElement.querySelector(`[data-bs-theme-value="${mode}"] span`).textContent = label;
  }
}
