// Sidebar panel /freezekeeper (HA custom panel). Hosts freezekeeper-panel.html in an iframe like HA's own
// iframe panel (same toolbar, same sandbox), but keeps the iframe hidden until the page has loaded:
// a new iframe starts as a blank white page, which flashed on every click in the sidebar.
const MENU = 'M3,6H21V8H3V6M3,11H21V13H3V11M3,16H21V18H3V16Z';

class FreezeKeeperPanel extends HTMLElement {
  set hass(h) { this._hass = h; }
  set narrow(n) { this._narrow = n; this._update(); }
  set panel(p) { this._panel = p; this._update(); }
  connectedCallback() { this._update(); }

  _update() {
    if (!this._panel || !this.isConnected) return;
    if (!this.shadowRoot) {
      const root = this.attachShadow({ mode: 'open' });
      root.innerHTML = `<style>
        :host{display:flex;flex-direction:column;height:100vh;height:100dvh;background:var(--primary-background-color)}
        header{display:flex;align-items:center;gap:8px;flex-shrink:0;height:var(--header-height,56px);padding:0 12px;
          box-sizing:border-box;background:var(--app-header-background-color,var(--primary-color));
          color:var(--app-header-text-color,#fff);border-bottom:var(--app-header-border-bottom,none);font-size:20px}
        button{display:none;width:40px;height:40px;margin-left:-8px;border:0;border-radius:50%;background:none;color:inherit;cursor:pointer}
        button:hover{background:#ffffff1f}
        :host([narrow]) button{display:flex;align-items:center;justify-content:center}
        svg{width:24px;height:24px;fill:currentColor}
        iframe{flex:1;width:100%;border:0;display:block;background:var(--primary-background-color);visibility:hidden}
        iframe.ready{visibility:visible}
      </style>
      <header><button aria-label="Seitenleiste"><svg viewBox="0 0 24 24"><path d="${MENU}"/></svg></button><span></span></header>
      <iframe sandbox="allow-forms allow-popups allow-pointer-lock allow-same-origin allow-scripts allow-modals allow-downloads" allow="fullscreen"></iframe>`;
      root.querySelector('button').onclick = () => this.dispatchEvent(new Event('hass-toggle-menu', { bubbles: true, composed: true }));
      const frame = root.querySelector('iframe');
      frame.onload = () => frame.classList.add('ready');
    }
    const root = this.shadowRoot, frame = root.querySelector('iframe');
    this.toggleAttribute('narrow', !!this._narrow);
    root.querySelector('span').textContent = this._panel.title || 'FreezeKeeper';
    frame.title = this._panel.title || 'FreezeKeeper';
    const url = this._panel.config?.url;
    if (url && frame.getAttribute('src') !== url) {
      frame.setAttribute('src', url);
      setTimeout(() => frame.classList.add('ready'), 3000); // show it anyway if load never fires
    }
  }
}

if (!customElements.get('freezekeeper-panel')) customElements.define('freezekeeper-panel', FreezeKeeperPanel);
