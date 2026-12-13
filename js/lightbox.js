// Click a screenshot to show it large and centred over a dimmed backdrop; click or Esc closes it.
document.addEventListener('click', (e) => {
  const img = e.target.closest('[role="main"] p img');
  if (!img || img.closest('a')) return;
  const box = document.createElement('div');
  box.className = 'lightbox';
  box.innerHTML = `<img src="${img.currentSrc || img.src}" alt="">`;
  box.querySelector('img').alt = img.alt;
  const close = () => { box.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (k) => { if (k.key === 'Escape') close(); };
  box.addEventListener('click', close);
  document.addEventListener('keydown', onKey);
  document.body.append(box);
});
