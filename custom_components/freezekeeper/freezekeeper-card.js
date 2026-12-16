// FreezeKeeper Lovelace-Karte (Gerätekarte)
//   type: custom:freezekeeper-device-card
//   location: gefrierschrank                  → Gerät (Lagerort ohne parent_id), Pflicht
//   temperature: sensor.gefrierschrank_temp   → optional; ohne: keine Temperatur-Kachel
//   icon: mdi:fridge-outline                  → optional
//   show: 5                                   → Zeilen bei „Bald fällig“ (mindestens 5, nach Fälligkeit); „Alle“ zeigt den ganzen Bestand
//   show_chips / show_next / show_drawers: false → Teil anfangs ausblenden; das „⋯“-Menü ändert es je Browser

// Own label: QR with …?id=N or ?code=N, Code 128 or typed code with up to 7 digits; EAN has 8 to 14.
function _labelId(v) {
  const m = /[?&](?:id|code)=(\d+)/.exec(v) || /^(\d{1,7})$/.exec(v);
  return m ? Number(m[1]) : 0;
}

function _code6(n) { return String(n).padStart(6, '0'); }

function _esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function _date(iso) {
  const [y, m, d] = String(iso || '').split('-');
  return d ? `${d}.${m}.${y}` : '';
}

const RANK = { red: 2, orange: 1, green: 0 };
const _locks = { n: 0, prev: '' }; // page scroll lock shared by all cards' dialogs

class FreezekeeperDeviceCard extends HTMLElement {
  setConfig(config) {
    if (!config.location) throw new Error('location fehlt (z. B. location: gefrierschrank)');
    this._cfg = { icon: 'mdi:fridge-outline', ...config, show: Math.max(5, +config.show || 0) };
    this._stateKey = `fk_card_${config.location}`;
    const st = JSON.parse(sessionStorage.getItem(this._stateKey) || '{}');
    this._open = st.open ?? null;  // drawer that filters the list
    this._all = !!st.all;          // list: false = next `show` entries, true = all
    // Visible parts: card options as default, the "⋯" menu overrides them per browser (localStorage).
    this._viewKey = `fk_card_view_${config.location}`;
    this._view = { chips: config.show_chips !== false, next: config.show_next !== false, drawers: config.show_drawers !== false,
      ...JSON.parse(localStorage.getItem(this._viewKey) || '{}') };
    this._menu = false;
    this._sel = new Set();  // selected entry ids
    this._exp = new Set();  // expanded package groups
    this._dlg = null;       // open dialog: 'scan', 'info' or entry ids
    this._unlocks = new Set();
  }

  set hass(hass) {
    this._hass = hass;
    // Refetch when any FreezeKeeper sensor changes, at the latest every 10 min.
    // shortcut: a move between compartments of one device changes no sensor, so it shows after the next other change or 10 min.
    const key = Object.values(hass.states)
      .filter(s => s.entity_id.startsWith('sensor.') && (s.attributes.location_id || Array.isArray(s.attributes.next)))
      .map(s => s.last_updated).join() + Math.floor(Date.now() / 6e5);
    if (key !== this._key) { this._key = key; this._load(); }
    // Render only when something shown changed, so selection, scroll and the dialog stay put.
    const t = this._cfg?.temperature && hass.states[this._cfg.temperature]?.state;
    if (!this._dlg && (!this._drawn || t !== this._temp)) { this._temp = t; this._render(); }
  }

  getCardSize() { return 6; }
  static getStubConfig() { return { location: '' }; }

  _call(service, data = {}) {
    return this._hass.connection.sendMessagePromise({
      type: 'call_service', domain: 'freezekeeper', service, service_data: data, return_response: true,
    }).then(r => r?.response ?? r);
  }

  async _load() {
    try {
      const [e, c] = await Promise.all([this._call('get_entries'), this._call('get_config')]);
      this._data = { entries: e.entries || [], today: e.today, units: c.freezer_units || [], cats: c.categories || [], output: c.label_output };
      this._err = '';
      const live = new Set(this._data.entries.map(x => x.id));
      this._sel = new Set([...this._sel].filter(id => live.has(id)));
    } catch (err) { this._err = err?.message || String(err); }
    if (!this._dlg) this._render();
  }

  _render() {
    if (!this._hass || !this._cfg) return;
    this._cleanup();
    this._dlg = null;
    this._drawn = true;
    sessionStorage.setItem(this._stateKey, JSON.stringify({ all: this._all, open: this._open }));
    const loc = this._cfg.location;
    const d = this._data;
    const units = d?.units || [];
    const dev = units.find(u => u.id === loc);
    const drawers = units.filter(u => u.parent_id === loc);
    const ids = new Set([loc, ...drawers.map(u => u.id)]);
    const entries = (d?.entries || []).filter(e => ids.has(e.freezer_unit))
      .sort((a, b) => a.mhd_max.localeCompare(b.mhd_max) || a.id - b.id);
    this._entries = entries;
    const n = k => entries.filter(e => e.traffic_light === k).length;
    const today = d?.today || new Date().toISOString().slice(0, 10);
    const days = iso => Math.round((Date.parse(iso) - Date.parse(today)) / 864e5);
    const when = iso => { const x = days(iso); return x < 0 ? `seit ${-x} ${-x === 1 ? 'Tag' : 'Tagen'}` : x === 0 ? 'heute' : `in ${x} ${x === 1 ? 'Tag' : 'Tagen'}`; };
    const unitName = id => units.find(u => u.id === id)?.name || id;

    const slots = drawers.map(u => ({ id: u.id, name: u.name, items: entries.filter(e => e.freezer_unit === u.id) }));
    const loose = entries.filter(e => e.freezer_unit === loc);
    if (loose.length || !slots.length) slots.push({ id: loc, name: slots.length ? 'Ohne Fach' : 'Gerät', items: loose });
    const max = Math.max(1, ...slots.map(s => s.items.length));
    const worst = items => items.reduce((w, e) => RANK[e.traffic_light] > RANK[w] ? e.traffic_light : w, 'green');

    const temp = this._cfg.temperature && this._hass.states[this._cfg.temperature];
    const next = entries[0];
    const open = slots.find(s => s.id === this._open);
    const area = dev?.area_name || '';

    // Packages of one batch form a group, as in the FreezeKeeper list (key = id - package_index).
    const shown = open ? open.items : this._all ? entries : entries.slice(0, this._cfg.show);
    const groups = new Map();
    for (const e of shown) { const k = e.id - e.package_index; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); }
    const cb = (on, attrs) => `<input type="checkbox" class="cb" ${attrs}${on ? ' checked' : ''} aria-label="auswählen">`;
    const row = (e, sub) => `<div class="row${sub ? ' sub' : ''}">
        ${cb(this._sel.has(e.id), `data-sel="${e.id}"`)}
        <button class="rb" data-a="edit" data-id="${e.id}" title="Code ${e.id}">
          <span class="dot ${_esc(e.traffic_light)}"></span>
          <span class="rt"><span class="rd">${_esc(sub ? `Paket ${e.package_index}/${e.package_total}` : e.description)}</span><span class="rp">${_esc(unitName(e.freezer_unit))}</span></span>
          <span class="rw ${_esc(e.traffic_light)}">${_esc(_date(e.mhd_max))}<br><small>${when(e.mhd_max)}</small></span>
        </button>
      </div>`;
    const list = [...groups].map(([k, g]) => {
      if (g.length === 1) return row(g[0]);
      const lead = g[0], exp = this._exp.has(k), all = g.every(e => this._sel.has(e.id));
      const places = [...new Set(g.map(e => unitName(e.freezer_unit)))];
      return `<div class="row grp">
          ${cb(all, `data-grp="${k}"`)}
          <button class="rb" data-a="grp" data-k="${k}" aria-expanded="${exp}">
            <span class="chev${exp ? ' on' : ''}">›</span>
            <span class="rt"><span class="rd">${_esc(lead.description)}</span><span class="rp">${g.length} Pakete · ${_esc(places.length === 1 ? places[0] : `${places.length} Fächer`)}</span></span>
            <span class="rw ${_esc(lead.traffic_light)}">${_esc(_date(lead.mhd_max))}<br><small>${when(lead.mhd_max)}</small></span>
          </button>
        </div>${exp ? g.map(e => row(e, true)).join('') : ''}`;
    }).join('');

    const st = this.querySelector('.rows')?.scrollTop || 0;
    this.innerHTML = _DCSS + `<ha-card><div class="dc">
      <div class="head">
        <span class="ic"><ha-icon icon="${_esc(this._cfg.icon)}"></ha-icon></span>
        <span class="hn"><b>${_esc(this._cfg.name || dev?.name || loc)}</b>${area ? `<small>${_esc(area)}</small>` : ''}</span>
        <button class="more" data-a="menu" aria-label="Anzeige" aria-expanded="${this._menu}">⋯</button>
        ${this._menu ? `<div class="menu" role="menu">${[['chips', 'Zähler'], ['next', 'Nächstes fällig'], ['drawers', 'Schubladen']]
          .map(([k, l]) => `<label><input type="checkbox" data-view="${k}"${this._view[k] ? ' checked' : ''}>${l}</label>`).join('')}</div>` : ''}
      </div>
      ${this._err ? `<div class="err">${_esc(this._err)}</div>` : d && !dev ? `<div class="err">Gerät <code>${_esc(loc)}</code> nicht gefunden.</div>` : ''}
      ${this._view.chips ? `<div class="chips">
        <button class="chip" data-a="inv" data-f="all"><b>${entries.length}</b> eingelagert</button>
        <button class="chip orange" data-a="inv" data-f="orange"><b>${n('orange')}</b> bald fällig</button>
        <button class="chip red" data-a="inv" data-f="red"><b>${n('red')}</b> überfällig</button>
      </div>` : ''}
      ${temp || this._view.next ? `<div class="tiles">
        ${temp ? `<div class="tile"><small>Temperatur</small><b>${_esc(temp.state)}&nbsp;${_esc(temp.attributes.unit_of_measurement || '')}</b></div>` : ''}
        ${this._view.next ? `<div class="tile"><small>Nächstes fällig</small>${next
          ? `<b class="${_esc(next.traffic_light)}">${when(next.mhd_max)}</b><span>${_esc(next.description)}</span>`
          : '<b>–</b>'}</div>` : ''}
      </div>` : ''}
      ${this._view.drawers ? `<div class="grid">${slots.map(s => `<button class="drawer${s.id === this._open ? ' on' : ''}" data-a="drawer" data-id="${_esc(s.id)}">
          <span class="dn">${_esc(s.name)}</span><b>${s.items.length}</b>
          <span class="bar"><i class="${s.items.length ? worst(s.items) : ''}" style="width:${s.items.length / max * 100}%"></i></span>
        </button>`).join('')}</div>` : ''}
      ${entries.length ? `<div class="list">
        <div class="lh">
          <span class="seg"><button class="${this._all ? '' : 'on'}" data-a="mode" data-all="">Bald fällig</button><button class="${this._all ? 'on' : ''}" data-a="mode" data-all="1">Alle (${entries.length})</button></span>
          ${open ? `<button class="flt" data-a="drawer" data-id="${_esc(open.id)}">${_esc(open.name)} ✕</button>` : ''}
        </div>
        ${this._sel.size ? `<div class="selbar"><span>${this._sel.size} ausgewählt</span>
          <button data-a="sel-edit">Bearbeiten</button><button class="bad" data-a="sel-withdraw">Entnehmen</button><button data-a="sel-sheet" title="Etiketten auf einem Bogen drucken">Bogen</button><button data-a="sel-clear" title="Auswahl aufheben">✕</button></div>` : ''}
        <div class="rows">${list || '<div class="empty">Leer</div>'}</div>
      </div>` : ''}
      <div class="actions">
        <button class="ib" data-a="inv" title="In FreezeKeeper öffnen">⋮</button>
        <button class="act" data-a="scan"><ha-icon icon="mdi:barcode-scan"></ha-icon>Scannen</button>
        <button class="act primary" data-a="add"><ha-icon icon="mdi:plus"></ha-icon>Hinzufügen</button>
      </div>
    </div></ha-card>
    <dialog class="dlg"></dialog><dialog class="dlg scan"></dialog>`;
    const rows = this.querySelector('.rows');
    if (rows) rows.scrollTop = st;
    this.querySelectorAll('[data-a]').forEach(b => b.onclick = () => this._onClick(b));
    this.querySelectorAll('[data-view]').forEach(c => c.onchange = () => {
      this._view[c.dataset.view] = c.checked;
      localStorage.setItem(this._viewKey, JSON.stringify(this._view));
      this._render();
    });
    this.querySelectorAll('.cb').forEach(c => c.onchange = () => {
      const g = c.dataset.grp != null ? entries.filter(e => e.id - e.package_index === +c.dataset.grp) : [{ id: +c.dataset.sel }];
      g.forEach(e => c.checked ? this._sel.add(e.id) : this._sel.delete(e.id));
      this._render();
    });
  }

  _onClick(btn) {
    const a = btn.dataset.a;
    if (a === 'menu') { this._menu = !this._menu; return this._render(); }
    this._menu = false;
    if (a === 'mode') { this._all = !!btn.dataset.all; this._open = null; return this._render(); }
    if (a === 'drawer') { this._open = this._open === btn.dataset.id ? null : btn.dataset.id; return this._render(); }
    if (a === 'grp') { const k = +btn.dataset.k; this._exp.has(k) ? this._exp.delete(k) : this._exp.add(k); return this._render(); }
    if (a === 'sel-clear') { this._sel.clear(); return this._render(); }
    if (a === 'edit') return this._openDialog([+btn.dataset.id]);
    if (a === 'sel-edit') return this._openDialog([...this._sel]);
    if (a === 'sel-withdraw') return this._openDialog([...this._sel], { withdrawOnly: true });
    if (a === 'sel-sheet') return this._toPanel('labels', { fk_ids: [...this._sel].join(',') });
    if (a === 'scan') return this._openScanner();
    if (a === 'add') return this._openAdd();
    this._toPanel('inventory', btn.dataset.f ? { fk_filter: btn.dataset.f } : {});
  }

  // Open the FreezeKeeper panel for this device; back and cancel there return here.
  _toPanel(view, extra = {}) {
    sessionStorage.setItem('fk_view', view);
    for (const [k, v] of Object.entries(extra)) if (v) sessionStorage.setItem(k, v);
    history.pushState(null, '', `/freezekeeper?location=${encodeURIComponent(this._cfg.location)}`);
    window.dispatchEvent(new CustomEvent('location-changed', { bubbles: true, detail: { replace: false } }));
  }

  // iOS Safari scrolls the page behind a modal <dialog>: lock it while the dialog is open. Returns the unlock.
  _lock(dlg) {
    const root = document.documentElement;
    const noScroll = ev => { if (!dlg.contains(ev.target) || dlg.scrollHeight <= dlg.clientHeight) ev.preventDefault(); };
    if (_locks.n++ === 0) { _locks.prev = root.style.overflow; root.style.overflow = 'hidden'; }
    document.addEventListener('touchmove', noScroll, { passive: false });
    let y0 = null, dy = 0;
    dlg.ontouchstart = ev => {
      y0 = matchMedia('(max-width:600px)').matches && dlg.scrollTop <= 0 && !ev.target.closest('input,select,video') ? ev.touches[0].clientY : null;
      dy = 0;
    };
    dlg.ontouchmove = ev => {
      if (y0 == null) return;
      dy = Math.max(0, ev.touches[0].clientY - y0);
      dlg.style.transition = 'none';
      dlg.style.transform = dy ? `translateY(${dy}px)` : '';
    };
    dlg.ontouchend = dlg.ontouchcancel = () => {
      if (y0 == null) return;
      y0 = null;
      dlg.style.transition = 'transform .2s';
      dlg.style.transform = '';
      if (dy > 90) dlg.close();
    };
    dlg.querySelectorAll('[data-x]').forEach(b => { b.onclick = () => dlg.close(); });
    let done = false;
    const unlock = () => {
      if (done) return;
      done = true;
      this._unlocks.delete(unlock);
      document.removeEventListener('touchmove', noScroll);
      if (--_locks.n === 0) root.style.overflow = _locks.prev;
    };
    this._unlocks.add(unlock);
    return unlock;
  }

  disconnectedCallback() { this._cleanup(); }

  // Dialogs about to be replaced or removed: stop the camera and release the scroll lock.
  _cleanup() {
    this._stopScan?.();
    [...this._unlocks].forEach(u => u());
  }

  // Native BarcodeDetector, else the zxing-wasm ponyfill shipped with FreezeKeeper (iOS Safari).
  async _detectorClass() {
    if ('BarcodeDetector' in window) return window.BarcodeDetector;
    if (!window.BarcodeDetectionAPI) await new Promise((ok, ko) => {
      const t = document.createElement('script');
      t.src = '/freezekeeper_static/freezekeeper-barcode.js?v=3.2.6'; t.onload = ok; t.onerror = ko;
      document.head.appendChild(t);
    });
    window.BarcodeDetectionAPI.prepareZXingModule({ overrides: {
      locateFile: (p, prefix) => p.endsWith('.wasm') ? '/freezekeeper_static/zxing_reader.wasm?v=3.1.9' : prefix + p,
    } });
    return window.BarcodeDetectionAPI.BarcodeDetector;
  }

  async _openScanner() {
    const dlg = this.querySelector('dialog.scan');
    this._dlg = 'scan';
    dlg.innerHTML = `<div class="sh"><b>Etikett oder Barcode scannen</b><button type="button" class="x" aria-label="Schließen">✕</button></div>
      <video playsinline muted></video>
      <form class="sf"><input inputmode="numeric" autocomplete="off" placeholder="Code oder EAN eintippen"><button class="pri">OK</button></form>
      <p class="st">Kamera wird gestartet …</p>`;
    const video = dlg.querySelector('video'), st = dlg.querySelector('.st');
    const status = (t, bad) => { st.textContent = t; st.classList.toggle('bad', !!bad); };
    let stream = null, timer = null, closed = false;
    const unlock = this._lock(dlg);
    const stop = () => { closed = true; clearTimeout(timer); stream?.getTracks().forEach(t => t.stop()); unlock(); this._stopScan = null; };
    this._stopScan = stop;
    const finish = () => { stop(); this._dlg = null; if (dlg.open) dlg.close(); };
    dlg.onclose = () => { if (!closed) { stop(); this._dlg = null; this._render(); } };
    dlg.querySelector('.x').onclick = () => { finish(); this._render(); };
    const handle = v => {
      if (!_labelId(v) && !/^\d{8,14}$/.test(v)) return false;
      finish(); this._scanned(v); return true;
    };
    dlg.querySelector('form').onsubmit = ev => {
      ev.preventDefault();
      const v = ev.target.querySelector('input').value.trim();
      if (!handle(v)) status(`„${v}“ ist weder ein Code noch eine EAN.`, true);
    };
    dlg.showModal();
    let BD = null;
    try { BD = await this._detectorClass(); } catch { /* no detector: text field only */ }
    if (closed) return;
    if (!BD) { video.remove(); return status('Kamera-Scan wird von diesem Browser nicht unterstützt. Code oder EAN eintippen.', true); }
    if (!navigator.mediaDevices?.getUserMedia) {
      video.remove();
      return status('Kamera nur über HTTPS verfügbar, z. B. https://freezekeeper.smm.io. Code oder EAN eintippen.', true);
    }
    try {
      // shortcut: always the rear camera; the panel's camera picker (virtual cameras on a Mac) is not here.
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    } catch (err) { return status(`Kamera nicht verfügbar (${err.name})`, true); }
    if (closed) return stream.getTracks().forEach(t => t.stop());
    video.srcObject = stream;
    try { await video.play(); } catch (err) { return status(`Video startet nicht (${err.name})`, true); }
    status('Code oder Barcode in die Kamera halten');
    const formats = ['qr_code', 'code_128', 'ean_13', 'ean_8', 'upc_a', 'upc_e'];
    let det;
    try { const sup = await BD.getSupportedFormats(); det = new BD({ formats: formats.filter(f => sup.includes(f)) }); }
    catch { det = new BD({ formats }); }
    const tick = async () => {
      if (closed) return;
      try { if ((await det.detect(video)).some(c => handle(c.rawValue))) return; } catch { /* frame not ready */ }
      timer = setTimeout(tick, 150);
    };
    tick();
  }

  // Own label → its entry (or add / restore / unknown); EAN → entry with that EAN, else add with lookup.
  async _scanned(v) {
    const code = _labelId(v);
    if (code) {
      let r;
      try { r = await this._call('lookup_code', { code }); }
      catch (err) { return this._info('Fehler', err?.message || String(err)); }
      if (r.status === 'free') return this._openAdd({ code });
      if (r.status === 'unknown') return this._info('Unbekannter Code', `Code ${_code6(code)} wurde von FreezeKeeper nicht vergeben.`);
      if (r.status === 'withdrawn') return this._info('Schon entnommen',
        `${r.entry.description} · Code ${_code6(code)}, entnommen am ${_date(r.entry.withdrawn_at.slice(0, 10))}.`, r.entry.id);
      return this._openDialog([code], { scan: true });
    }
    const dev = this._cfg.location, units = this._data?.units || [];
    const inDev = e => e.freezer_unit === dev || units.find(u => u.id === e.freezer_unit)?.parent_id === dev ? 1 : 0;
    const hits = (this._data?.entries || []).filter(e => e.gtin === v)
      .sort((a, b) => inDev(b) - inDev(a) || a.mhd_max.localeCompare(b.mhd_max));
    if (hits.length) return this._openDialog([hits[0].id], { scan: true, gtin: v, more: hits.length - 1 });
    this._openAdd({ gtin: v });
  }

  // Short message dialog; restoreId adds "Rückgängig" (undo a withdrawal).
  _info(title, text, restoreId) {
    const dlg = this.querySelector('dialog.dlg:not(.scan)');
    this._dlg = 'info';
    dlg.innerHTML = `<form method="dialog"><h3>${_esc(title)}</h3><p>${_esc(text)}</p><div class="msg"></div>
      <div class="btns"><span></span><button type="button" data-d="cancel">${restoreId ? 'Abbrechen' : 'OK'}</button>
      ${restoreId ? '<button type="button" class="pri" data-d="restore">Rückgängig</button>' : ''}</div></form>`;
    const unlock = this._lock(dlg);
    const close = () => { unlock(); this._dlg = null; dlg.onclose = null; if (dlg.open) dlg.close(); this._render(); };
    dlg.onclose = () => { if (this._dlg && !dlg.open) close(); };
    dlg.querySelector('[data-d=cancel]').onclick = close;
    const r = dlg.querySelector('[data-d=restore]');
    if (r) r.onclick = async () => {
      r.disabled = true;
      try { await this._call('restore', { id: restoreId }); }
      catch (err) { r.disabled = false; dlg.querySelector('.msg').textContent = err?.message || String(err); return; }
      close(); this._load();
    };
    dlg.showModal();
  }

  // New entry in this device. code: link a pre-printed label (no print); gtin: look up the product; like: copy from an entry.
  _openAdd({ code = 0, gtin = '', like = null } = {}) {
    if (!this._data) return;
    const dlg = this.querySelector('dialog.dlg:not(.scan)');
    this._dlg = 'add';
    const loc = this._cfg.location, units = this._data.units.filter(u => u.id === loc || u.parent_id === loc);
    const f = { gtin, description: like?.description || '', category_id: like?.category_id || '', portions: like?.portions || 1,
      freezer_unit: units.some(u => u.id === this._open) ? this._open : (units.find(u => u.parent_id === loc) || units[0])?.id || loc };
    const opts = (list, v) => list.map(([id, name]) => `<option value="${_esc(id)}"${id === v ? ' selected' : ''}>${_esc(name)}</option>`).join('');
    dlg.innerHTML = `<form method="dialog">
      <div class="hd"><h3>Hinzufügen</h3><button type="button" class="x" data-x aria-label="Schließen">✕</button></div>
      <p class="sub">${code ? `🏷️ Etikett mit Code ${_code6(code)} wird verknüpft, kein Druck nötig.` : _esc(this._data.units.find(u => u.id === loc)?.name || loc)}</p>
      <label>EAN / Barcode<input name="gtin" inputmode="numeric" autocomplete="off" placeholder="optional" value="${_esc(f.gtin)}"></label>
      <p class="sub src"></p>
      <label>Beschreibung<input name="description" required value="${_esc(f.description)}" placeholder="z. B. Kichererbsen-Curry"></label>
      <label>Kategorie<select name="category_id" required><option value="">– bitte wählen –</option>${opts(this._data.cats.map(c => [c.id, c.name]), f.category_id)}</select></label>
      <label>Fach<select name="freezer_unit">${opts(units.map(u => [u.id, u.parent_id ? u.name : `${u.name} (ohne Fach)`]), f.freezer_unit)}</select></label>
      <div class="two"><label>Portionen<input name="portions" type="number" min="1" max="100" value="${f.portions}"></label>
      <label>Einträge<input name="package_total" type="number" min="1" max="50" value="1"></label></div>
      <label>Eingefroren<input name="frozen_date" type="date" value="${_esc(this._data.today || new Date().toISOString().slice(0, 10))}"></label>
      <div class="msg"></div>
      <div class="btns"><span></span>
        <button type="button" data-d="cancel">Abbrechen</button>
        <button type="button" class="${code ? 'pri' : ''}" data-d="save">Speichern</button>
        ${code ? '' : '<button type="button" class="pri" data-d="print">Drucken &amp; Speichern</button>'}
      </div></form>`;
    const unlock = this._lock(dlg);
    const close = () => { unlock(); this._dlg = null; dlg.onclose = null; if (dlg.open) dlg.close(); this._render(); };
    dlg.onclose = () => { if (this._dlg && !dlg.open) close(); };
    dlg.querySelector('[data-d=cancel]').onclick = close;
    const el = n => dlg.querySelector(`[name=${n}]`), msg = t => { dlg.querySelector('.msg').textContent = t; };
    // EAN lookup (own entries, then Open Food Facts) fills only empty fields.
    let looked = '';
    const lookup = async () => {
      const g = el('gtin').value.replace(/\D/g, ''), src = dlg.querySelector('.src');
      if (g === looked) return;
      looked = g;
      if (!g) return void (src.textContent = '');
      if (g.length < 8 || g.length > 14) return void (src.textContent = 'EAN: 8 bis 14 Ziffern');
      src.textContent = 'Suche …';
      let r;
      try { r = await this._call('lookup_gtin', { gtin: g }); } catch (err) { r = { source: 'error' }; }
      if (looked !== g) return;
      const set = (k, v) => {
        const i = el(k);
        if (v == null || v === '' || (k === 'portions' ? i.value !== '1' : i.value)) return;
        if (i.tagName === 'SELECT' && ![...i.options].some(o => o.value === v)) return;
        i.value = v;
      };
      if (r?.source === 'entry') { ['description', 'category_id', 'portions'].forEach(k => set(k, r[k])); src.textContent = '✓ Aus eigenem Eintrag'; }
      else if (r?.source === 'openfoodfacts') { set('description', r.description); src.textContent = '✓ Open Food Facts'; }
      else src.textContent = r?.source === 'error' ? 'Open Food Facts nicht erreichbar' : 'Kein Produkt gefunden';
    };
    el('gtin').onchange = lookup;
    const submit = async printNow => {
      const v = n => el(n).value.trim();
      if (!v('description') || !v('category_id')) return msg('Bitte Beschreibung und Kategorie ausfüllen.');
      dlg.querySelectorAll('button').forEach(b => { b.disabled = true; });
      let res;
      try {
        res = await this._call('add_entries', {
          description: v('description'), category_id: v('category_id'), freezer_unit: v('freezer_unit'),
          portions: +v('portions') || 1, package_total: +v('package_total') || 1, frozen_date: v('frozen_date'),
          ...(v('gtin').replace(/\D/g, '') ? { gtin: v('gtin').replace(/\D/g, '') } : {}), ...(code ? { code } : {}),
        });
      } catch (err) { dlg.querySelectorAll('button').forEach(b => { b.disabled = false; }); return msg(err?.message || String(err)); }
      close(); this._load();
      if (printNow) this._print(res?.entries || []);
    };
    dlg.querySelector('[data-d=save]').onclick = () => submit(false);
    const pr = dlg.querySelector('[data-d=print]');
    if (pr) pr.onclick = () => submit(true);
    dlg.showModal();
    if (gtin) lookup();
  }

  // Label output from the integration options: Brother direct print, else the browser's print dialog.
  async _print(entries) {
    if (!entries.length) return;
    if (this._data?.output === 'brother') {
      try {
        await this._hass.connection.sendMessagePromise({ type: 'call_service', domain: 'freezekeeper', service: 'print_labels', service_data: { ids: entries.map(e => e.id) } });
        return;
      } catch (err) { /* fall back to the browser dialog */ }
    }
    const fr = document.createElement('iframe');
    fr.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0';
    fr.srcdoc = `<style>@page{margin:0}body{margin:0}img{display:block;width:62mm}div:not(:last-child){break-after:page}</style>`
      + entries.map(e => `<div><img src="${_esc(e.label_url)}"></div>`).join('');
    fr.onload = async () => {
      const doc = fr.contentDocument, imgs = [...doc.images];
      await Promise.all(imgs.map(i => i.complete ? 0 : new Promise(ok => { i.onload = i.onerror = ok; })));
      // Page = label (62 mm wide), so the dialog does not lay it out on A4.
      // Page settings shared with the panel's print dialog (paper, margins in mm).
      let v = {}; try { v = JSON.parse(localStorage.getItem('fk_print') || '{}'); } catch { }
      v = { paper: 'label', top: 5, left: 5, ...v };
      const h = Math.max(...imgs.map(i => i.naturalWidth ? 62 * i.naturalHeight / i.naturalWidth : 0));
      const size = v.paper === 'a4' ? 'A4' : `${62 + v.left}mm ${(h + v.top).toFixed(1)}mm`;
      // Offset as padding, not @page margin: Safari replaces page margins when its headers and footers are on.
      if (h) doc.head.insertAdjacentHTML('beforeend', `<style>@page{size:${size};margin:0}div{padding:${v.top}mm 0 0 ${v.left}mm}</style>`);
      fr.contentWindow.focus();
      fr.contentWindow.print();
      setTimeout(() => fr.remove(), 60000);
    };
    document.body.appendChild(fr);
  }

  // Edit / withdraw dialog for one or more entries, on the dashboard (<dialog> top layer: no transform or overflow clips it).
  _openDialog(ids, { withdrawOnly = false, scan = false, gtin = '', more = 0 } = {}) {
    const list = (this._data?.entries || []).filter(e => ids.includes(e.id));
    if (!list.length) return;
    this._dlg = ids;
    const one = list.length === 1, e0 = list[0];
    const same = k => list.every(e => e[k] === e0[k]) ? e0[k] : null;
    const units = this._data.units.filter(u => u.id === this._cfg.location || u.parent_id === this._cfg.location
      || list.some(e => e.freezer_unit === u.id));
    const sel = (k, opts) => {
      const v = same(k);
      return `<select name="${k}" data-orig="${_esc(v ?? '')}">${v == null ? '<option value="" selected>Unterschiedlich</option>' : ''}${opts.map(([id, name]) => `<option value="${_esc(id)}"${id === v ? ' selected' : ''}>${_esc(name)}</option>`).join('')}</select>`;
    };
    const inp = (k, type) => {
      const v = same(k);
      return `<input name="${k}" type="${type}"${type === 'number' ? ' min="1" max="100"' : ''} value="${_esc(v ?? '')}" data-orig="${_esc(v ?? '')}"${v == null ? ' placeholder="Unterschiedlich"' : ''}>`;
    };
    const dlg = this.querySelector('dialog.dlg:not(.scan)');
    dlg.innerHTML = `<form method="dialog">
      <div class="hd"><h3>${withdrawOnly ? 'Entnehmen' : one ? _esc(e0.description) : `${list.length} Einträge bearbeiten`}</h3><button type="button" class="x" data-x aria-label="Schließen">✕</button></div>
      <p class="sub">${scan ? (gtin ? 'Schon im Bestand · ' : 'Eingelagert · ') : ''}${one ? `Code ${_code6(e0.id)} · MHD ${_esc(_date(e0.mhd_min))} – ${_esc(_date(e0.mhd_max))}` : [...new Set(list.map(e => e.description))].slice(0, 3).map(_esc).join(', ')}${more ? ` · ${more} weitere mit dieser EAN` : ''}</p>
      ${withdrawOnly ? `<p>${list.length} ${list.length === 1 ? 'Eintrag' : 'Einträge'} entnehmen?</p>` : `
      <label>Fach${sel('freezer_unit', units.map(u => [u.id, u.parent_id ? u.name : `${u.name} (ohne Fach)`]))}</label>
      <label>Beschreibung${inp('description', 'text')}</label>
      <label>Kategorie${sel('category_id', this._data.cats.map(c => [c.id, c.name]))}</label>
      <div class="two"><label>Portionen${inp('portions', 'number')}</label><label>Eingefroren${inp('frozen_date', 'date')}</label></div>`}
      <div class="msg"></div>
      <div class="btns">
        <button type="button" class="bad" data-d="withdraw">Entnehmen${one ? '' : ` (${list.length})`}</button>
        ${scan ? '<button type="button" data-d="add">Hinzufügen</button>' : ''}
        <span></span>
        <button type="button" data-d="cancel">Abbrechen</button>
        ${withdrawOnly ? '' : '<button type="button" class="pri" data-d="save">Speichern</button>'}
      </div></form>`;
    const unlock = this._lock(dlg);
    const close = () => { unlock(); this._dlg = null; dlg.onclose = null; dlg.close(); this._render(); };
    const add = dlg.querySelector('[data-d=add]');
    if (add) add.onclick = () => { unlock(); this._dlg = null; dlg.onclose = null; dlg.close(); this._openAdd({ gtin: gtin || e0.gtin, like: e0 }); };
    const msg = t => { dlg.querySelector('.msg').textContent = t; };
    const busy = on => dlg.querySelectorAll('button').forEach(b => { b.disabled = on; });
    dlg.onclose = () => { if (dlg.open) return; // queued close of a previous dialog
      unlock(); if (this._dlg) { this._dlg = null; this._render(); } };
    dlg.querySelector('[data-d=cancel]').onclick = close;
    dlg.querySelector('[data-d=withdraw]').onclick = async () => {
      busy(true);
      try { for (const e of list) await this._call('withdraw', { id: e.id }); }
      catch (err) { busy(false); return msg(err?.message || String(err)); }
      list.forEach(e => this._sel.delete(e.id));
      close(); this._load();
    };
    const save = dlg.querySelector('[data-d=save]');
    if (save) save.onclick = async () => {
      const changes = {};
      for (const f of dlg.querySelectorAll('[name]')) {
        const v = f.value.trim();
        if (v && v !== f.dataset.orig) changes[f.name] = f.name === 'portions' ? Number(v) : v;
      }
      if (!Object.keys(changes).length) return close();
      busy(true);
      try { await this._call('update_entries', { ids: list.map(e => e.id), ...changes }); }
      catch (err) { busy(false); return msg(err?.message || String(err)); }
      close(); this._load();
    };
    dlg.showModal();
  }
}

const _DCSS = `<style>
freezekeeper-device-card *{box-sizing:border-box;margin:0;padding:0}
freezekeeper-device-card ha-card{overflow:hidden}
freezekeeper-device-card .dc{font-family:var(--primary-font-family,system-ui,sans-serif);font-size:14px;color:var(--primary-text-color);padding:14px 14px 10px;display:flex;flex-direction:column;gap:12px}
freezekeeper-device-card button{font:inherit;color:inherit;background:none;border:none;cursor:pointer;text-align:left}
freezekeeper-device-card .err{color:var(--error-color,#ef4444);font-size:13px}
freezekeeper-device-card .head{display:flex;align-items:center;gap:12px;position:relative}
freezekeeper-device-card .hn{flex:1}
freezekeeper-device-card .more{flex:none;width:36px;height:36px;border-radius:10px;text-align:center;font-size:20px;color:var(--secondary-text-color)}
freezekeeper-device-card .more:hover,freezekeeper-device-card .more[aria-expanded=true]{background:var(--secondary-background-color)}
freezekeeper-device-card .menu{position:absolute;right:0;top:42px;z-index:2;display:grid;gap:2px;padding:6px;border-radius:12px;background:var(--card-background-color,var(--ha-card-background,#1c1c1c));border:1px solid var(--divider-color);box-shadow:0 6px 20px rgba(0,0,0,.35)}
freezekeeper-device-card .menu label{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:8px;cursor:pointer;white-space:nowrap}
freezekeeper-device-card .menu label:hover{background:var(--secondary-background-color)}
freezekeeper-device-card .menu input{width:16px;height:16px;accent-color:var(--primary-color)}
freezekeeper-device-card .ic{flex:none;width:42px;height:42px;border-radius:12px;display:grid;place-items:center;background:rgba(56,189,248,.15);color:#38bdf8}
freezekeeper-device-card .hn{display:flex;flex-direction:column;min-width:0}
freezekeeper-device-card .hn b{font-size:16px;font-weight:600}
freezekeeper-device-card .hn small{font-size:12px;color:var(--secondary-text-color)}
freezekeeper-device-card .chips{display:flex;flex-wrap:wrap;gap:6px}
freezekeeper-device-card .chip{padding:4px 10px;border-radius:999px;font-size:12px;background:var(--secondary-background-color);color:var(--secondary-text-color)}
freezekeeper-device-card .chip b{color:var(--primary-text-color)}
freezekeeper-device-card .chip.orange b,freezekeeper-device-card .tile .orange,freezekeeper-device-card .rw.orange{color:#f97316}
freezekeeper-device-card .chip.red b,freezekeeper-device-card .tile .red,freezekeeper-device-card .rw.red{color:#ef4444}
freezekeeper-device-card .tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px}
freezekeeper-device-card .tile{background:var(--secondary-background-color);border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:2px;min-width:0}
freezekeeper-device-card .tile small{font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:var(--secondary-text-color)}
freezekeeper-device-card .tile b{font-size:18px;font-weight:600}
freezekeeper-device-card .tile span{font-size:12px;color:var(--secondary-text-color);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
freezekeeper-device-card .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px}
freezekeeper-device-card .drawer{background:var(--secondary-background-color);border-radius:12px;padding:8px 10px;display:flex;flex-direction:column;gap:4px;border:2px solid transparent}
freezekeeper-device-card .drawer.on{border-color:var(--primary-color)}
freezekeeper-device-card .drawer .dn{font-size:12px;color:var(--secondary-text-color);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
freezekeeper-device-card .drawer b{font-size:18px}
freezekeeper-device-card .bar{height:4px;border-radius:2px;background:var(--divider-color);overflow:hidden}
freezekeeper-device-card .bar i{display:block;height:100%;border-radius:2px}
freezekeeper-device-card .bar i.green{background:#22c55e}
freezekeeper-device-card .bar i.orange{background:#f97316}
freezekeeper-device-card .bar i.red{background:#ef4444}
freezekeeper-device-card .list{border-top:1px solid var(--divider-color);padding-top:6px;margin:0 -14px}
freezekeeper-device-card .lh{display:flex;align-items:center;gap:8px;padding:2px 14px 6px}
freezekeeper-device-card .seg{display:inline-flex;background:var(--secondary-background-color);border-radius:8px;padding:2px}
freezekeeper-device-card .seg button{font-size:12px;padding:3px 10px;border-radius:6px;color:var(--secondary-text-color)}
freezekeeper-device-card .seg button.on{background:var(--card-background-color,var(--ha-card-background,#fff));color:var(--primary-text-color);font-weight:600}
freezekeeper-device-card .flt{font-size:12px;padding:3px 10px;border-radius:999px;background:var(--primary-color);color:var(--text-primary-color,#fff)}
freezekeeper-device-card .rows{max-height:340px;overflow-y:auto}
freezekeeper-device-card .empty{padding:6px 14px;color:var(--secondary-text-color);font-size:13px}
freezekeeper-device-card .row{display:flex;align-items:center;gap:6px;padding:0 10px 0 14px}
freezekeeper-device-card .row:hover{background:var(--secondary-background-color)}
freezekeeper-device-card .row.sub{padding-left:38px}
freezekeeper-device-card .cb{flex:none;width:16px;height:16px;accent-color:var(--primary-color);cursor:pointer}
freezekeeper-device-card .rb{flex:1;min-width:0;display:flex;align-items:center;gap:8px;padding:6px 0}
freezekeeper-device-card .chev{flex:none;width:10px;color:var(--secondary-text-color);transition:transform .15s}
freezekeeper-device-card .chev.on{transform:rotate(90deg)}
freezekeeper-device-card .selbar{display:flex;align-items:center;gap:6px;padding:4px 14px 6px;font-size:12px}
freezekeeper-device-card .selbar span{flex:1;color:var(--secondary-text-color)}
freezekeeper-device-card .selbar button{padding:4px 10px;border-radius:8px;background:var(--secondary-background-color);font-size:12px}
freezekeeper-device-card .selbar .bad,freezekeeper-device-card .dlg .bad{color:#ef4444}
freezekeeper-device-card .dlg{overscroll-behavior:contain;max-height:90dvh;overflow-y:auto;margin:auto;border:none;border-radius:16px;padding:18px;width:min(420px,92vw);background:var(--card-background-color,var(--ha-card-background,#1c1c1c));color:var(--primary-text-color);font-family:var(--primary-font-family,system-ui,sans-serif);font-size:14px}
freezekeeper-device-card .dlg::backdrop{background:rgba(0,0,0,.6)}
freezekeeper-device-card .dlg form{display:grid;gap:10px}
freezekeeper-device-card .dlg h3{font-size:17px;font-weight:600}
freezekeeper-device-card .dlg .sub{font-size:12px;color:var(--secondary-text-color);margin-top:-6px}
freezekeeper-device-card .dlg label{display:grid;gap:4px;font-size:12px;color:var(--secondary-text-color)}
freezekeeper-device-card .dlg input,freezekeeper-device-card .dlg select{font:inherit;font-size:15px;color:var(--primary-text-color);background:var(--secondary-background-color);border:1px solid var(--divider-color);border-radius:8px;padding:8px;width:100%}
freezekeeper-device-card .dlg .two{display:grid;grid-template-columns:1fr 1fr;gap:8px}
freezekeeper-device-card .dlg .msg{color:#ef4444;font-size:13px}
freezekeeper-device-card .dlg .msg:empty{display:none}
freezekeeper-device-card .dlg .btns{display:flex;gap:8px;align-items:center}
freezekeeper-device-card .dlg .btns span{flex:1}
freezekeeper-device-card .dlg .btns button{padding:8px 14px;border-radius:10px;background:var(--secondary-background-color);font-weight:500}
freezekeeper-device-card .dlg .btns .pri{background:var(--primary-color);color:var(--text-primary-color,#fff)}
freezekeeper-device-card .dlg button:disabled{opacity:.5}
/* grid cells may shrink below their content (else one wide row pushes the dialog past the screen) */
freezekeeper-device-card .dlg form{grid-template-columns:minmax(0,1fr)}
freezekeeper-device-card .dlg h3{overflow-wrap:anywhere}
freezekeeper-device-card .dlg .two>label,freezekeeper-device-card .dlg input,freezekeeper-device-card .dlg select{min-width:0}
freezekeeper-device-card .dlg input[type=date]{-webkit-appearance:none;appearance:none;min-height:38px;text-align:left}
freezekeeper-device-card .dlg .btns{flex-wrap:wrap}
freezekeeper-device-card .dlg .btns button{text-align:center}
freezekeeper-device-card .dlg .hd{display:flex;align-items:flex-start;gap:10px}
freezekeeper-device-card .dlg .hd h3{flex:1;padding-top:4px}
/* phone: bottom sheet in the style of iOS / Framework7 / Konsta: dimmed page, grabber, ✕ or swipe down closes,
   fields as grouped rows (label left, value right), actions pinned to the bottom */
@media (max-width:600px){
freezekeeper-device-card .dlg{width:100%;max-width:100%;margin:auto 0 0;border-radius:14px 14px 0 0;padding:6px 16px 0;max-height:92dvh;background:var(--card-background-color,var(--ha-card-background,#1c1c1c));box-shadow:0 -10px 40px rgba(0,0,0,.5)}
freezekeeper-device-card .dlg::before{content:'';display:block;width:36px;height:5px;border-radius:3px;margin:0 auto 8px;background:var(--secondary-text-color);opacity:.5}
freezekeeper-device-card .dlg.scan{padding-bottom:calc(14px + env(safe-area-inset-bottom))}
freezekeeper-device-card .dlg form{gap:8px}
freezekeeper-device-card .dlg .hd{align-items:center;margin-bottom:4px}
freezekeeper-device-card .dlg .hd h3{padding:0;font-size:17px}
freezekeeper-device-card .dlg .sub{margin:-6px 0 4px}
freezekeeper-device-card .dlg .x{width:30px;height:30px;font-size:14px;background:color-mix(in srgb,var(--card-background-color,var(--ha-card-background,#1c1c1c)) 88%,#fff);color:var(--secondary-text-color)}
freezekeeper-device-card .dlg label{display:flex;align-items:center;gap:12px;min-height:46px;padding:0 14px;border-radius:12px;background:color-mix(in srgb,var(--card-background-color,var(--ha-card-background,#1c1c1c)) 88%,#fff);font-size:16px;color:var(--primary-text-color)}
freezekeeper-device-card .dlg label input,freezekeeper-device-card .dlg label select{flex:1;min-width:0;border:0;border-radius:0;background:transparent;padding:10px 0;font-size:16px;text-align:right;text-align-last:right;color:var(--secondary-text-color)}
freezekeeper-device-card .dlg label input:focus,freezekeeper-device-card .dlg label select:focus{outline:none;color:var(--primary-text-color)}
freezekeeper-device-card .dlg label:focus-within{box-shadow:inset 0 0 0 2px var(--primary-color)}
freezekeeper-device-card .dlg .two{grid-template-columns:1fr;gap:0}
/* neighbouring rows form one group with hairlines, like an iOS inset list */
freezekeeper-device-card .dlg form>label,freezekeeper-device-card .dlg form>.two>label{border-radius:0}
freezekeeper-device-card .dlg form>:is(label,.two)+:is(label,.two){margin-top:-8px}
freezekeeper-device-card .dlg form>:is(label,.two)+label,freezekeeper-device-card .dlg form>:is(label,.two)+.two>label:first-child,freezekeeper-device-card .dlg form>.two>label+label{background-image:linear-gradient(var(--divider-color),var(--divider-color));background-size:calc(100% - 14px) 1px;background-position:right top;background-repeat:no-repeat}
freezekeeper-device-card .dlg form>label:not(:is(label,.two)+*),freezekeeper-device-card .dlg form>.two:not(:is(label,.two)+*)>label:first-child{border-top-left-radius:12px;border-top-right-radius:12px}
freezekeeper-device-card .dlg form>label:not(:has(+:is(label,.two))),freezekeeper-device-card .dlg form>.two:not(:has(+:is(label,.two)))>label:last-child{border-bottom-left-radius:12px;border-bottom-right-radius:12px}
freezekeeper-device-card .dlg .btns{position:sticky;bottom:0;z-index:1;margin:8px -16px 0;padding:10px 16px calc(10px + env(safe-area-inset-bottom));gap:8px;background:var(--card-background-color,var(--ha-card-background,#1c1c1c));border-top:1px solid var(--divider-color)}
freezekeeper-device-card .dlg .btns span,freezekeeper-device-card .dlg form:has(.hd) .btns [data-d=cancel]{display:none}
freezekeeper-device-card .dlg .btns button{flex:1 1 0;padding:13px 8px;font-size:17px;font-weight:600;border-radius:12px;background:color-mix(in srgb,var(--card-background-color,var(--ha-card-background,#1c1c1c)) 88%,#fff)}
freezekeeper-device-card .dlg .btns .pri{order:-1;flex-basis:100%;background:var(--primary-color)}
}
freezekeeper-device-card .dlg.scan{display:none;gap:10px}
freezekeeper-device-card .dlg.scan[open]{display:grid}
freezekeeper-device-card .scan .sh{display:flex;align-items:center;gap:8px}
freezekeeper-device-card .scan .sh b{flex:1;font-size:16px}
freezekeeper-device-card .dlg .x{flex:none;width:32px;height:32px;border-radius:50%;background:var(--secondary-background-color);text-align:center;font-size:16px}
freezekeeper-device-card .scan video{width:100%;max-height:min(40vh,320px);object-fit:cover;border-radius:10px;background:#000}
freezekeeper-device-card .scan .sf{display:flex;gap:6px}
freezekeeper-device-card .scan .sf input{flex:1;min-width:0;font:inherit;font-size:16px;color:var(--primary-text-color);background:var(--secondary-background-color);border:1px solid var(--divider-color);border-radius:8px;padding:8px}
freezekeeper-device-card .scan .sf button{padding:8px 14px;border-radius:8px;background:var(--primary-color);color:var(--text-primary-color,#fff)}
freezekeeper-device-card .scan .st{font-size:12px;color:var(--secondary-text-color);text-align:center}
freezekeeper-device-card .scan .st.bad{color:#ef4444}
freezekeeper-device-card .dot{flex:none;width:10px;height:10px;border-radius:50%;background:#22c55e}
freezekeeper-device-card .dot.orange{background:#f97316}
freezekeeper-device-card .dot.red{background:#ef4444}
freezekeeper-device-card .rt{flex:1;min-width:0;display:flex;flex-direction:column}
freezekeeper-device-card .rd{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
freezekeeper-device-card .rp{font-size:12px;color:var(--secondary-text-color)}
freezekeeper-device-card .rw{flex:none;text-align:right;font-size:13px;line-height:1.2}
freezekeeper-device-card .rw small{font-size:11px;color:var(--secondary-text-color)}
freezekeeper-device-card .actions{display:flex;gap:8px;border-top:1px solid var(--divider-color);margin:0 -14px;padding:10px 14px 0}
freezekeeper-device-card .ib{width:40px;border-radius:10px;font-size:20px;text-align:center;color:var(--secondary-text-color);background:var(--secondary-background-color)}
freezekeeper-device-card .act{flex:1;display:flex;align-items:center;justify-content:center;gap:6px;padding:9px 10px;border-radius:10px;background:var(--secondary-background-color);font-weight:500}
freezekeeper-device-card .act ha-icon{--mdc-icon-size:18px}
freezekeeper-device-card .act.primary{background:var(--primary-color);color:var(--text-primary-color,#fff)}
</style>`;

if (!customElements.get('freezekeeper-device-card')) {
  customElements.define('freezekeeper-device-card', FreezekeeperDeviceCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: 'freezekeeper-device-card',
    name: 'FreezeKeeper Gerät',
    description: 'Ein Gefriergerät mit Fächern, Fälligkeiten und Schnellaktionen.',
  });
}
