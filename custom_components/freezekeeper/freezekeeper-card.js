// FreezeKeeper Lovelace Card
// Zahlen und die nächsten Fälligkeiten; Antippen öffnet das Panel /freezekeeper (gefiltert).
//   type: custom:freezekeeper-card            → Gesamtbestand
//   location: gefrierschrank                  → ein Gerät
//   area: keller                              → alle Geräte im Bereich
//   show: 5                                   → Zeilen in der Liste (0 = keine Liste)

const STATUS = { overdue: 'red', due_soon: 'orange', ok: 'green' };

class FreezekeeperCard extends HTMLElement {
  constructor() {
    super();
    this._hass = null;
    this._entityId = 'sensor.freezekeeper';
  }

  connectedCallback() {
    if (!this._bound) { this.addEventListener('click', e => this._onClick(e)); this._bound = true; }
  }

  setConfig(config) {
    this._entityId = config.entity || 'sensor.freezekeeper';
    this._location = config.location || '';
    this._area = config.area || '';
    this._show = Number.isFinite(+config.show) ? +config.show : 5;
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  getCardSize() { return 3 + Math.ceil(this._show / 2); }

  static getStubConfig() { return {}; }

  _deviceOf(entityId) {
    const h = this._hass;
    return h.devices?.[h.entities?.[entityId]?.device_id];
  }

  // Count sensors (state = count, attributes ok/due_soon/overdue) that this card sums up.
  _countSensors() {
    const h = this._hass;
    if (!h) return [];
    const all = Object.values(h.states).filter(s =>
      s.entity_id.startsWith('sensor.') && s.attributes.location_id && 'ok' in s.attributes);
    if (this._location) return all.filter(s => s.attributes.location_id === this._location);
    if (this._area) return all.filter(s => this._deviceOf(s.entity_id)?.area_id === this._area);
    const s = h.states[this._entityId];
    return s ? [s] : [];
  }

  // Next entries from the "Nächstes Ablaufdatum" sensors of the same devices.
  _nextEntries(counts) {
    const h = this._hass;
    const devs = new Map(counts.map(s => [h.entities?.[s.entity_id]?.device_id, s.attributes.location_id]));
    const multi = devs.size > 1;
    const rows = [];
    for (const s of Object.values(h.states)) {
      if (!s.entity_id.startsWith('sensor.') || !Array.isArray(s.attributes.next)) continue;
      const devId = h.entities?.[s.entity_id]?.device_id;
      if (!devs.has(devId)) continue;
      const dev = h.devices?.[devId];
      for (const n of s.attributes.next) rows.push({
        ...n,
        location: devs.get(devId),
        place: multi ? [dev?.name_by_user || dev?.name, n.place].filter(Boolean).join(' · ') : n.place,
      });
    }
    return rows.sort((a, b) => (a.best_before || '').localeCompare(b.best_before || '') || a.code - b.code);
  }

  _title() {
    const h = this._hass;
    if (this._area) return h?.areas?.[this._area]?.name || this._area;
    if (this._location) {
      const s = this._countSensors()[0];
      const dev = s && this._deviceOf(s.entity_id);
      return dev?.name_by_user || dev?.name || this._location;
    }
    return 'FreezeKeeper';
  }

  _render() {
    if (!this._hass) return;
    const counts = this._countSensors();
    const sum = k => counts.reduce((n, s) => n + (Number(s.attributes[k] ?? s.attributes[{ ok: 'green', due_soon: 'orange', overdue: 'red' }[k]]) || 0), 0);
    const ok = sum('ok'), soon = sum('due_soon'), over = sum('overdue');
    const total = counts.reduce((n, s) => n + (Number(s.state) || 0), 0);
    const what = this._location ? `Lagerort <code>${_esc(this._location)}</code>`
      : this._area ? `Bereich <code>${_esc(this._area)}</code> ohne FreezeKeeper-Gerät`
      : `Sensor <code>${_esc(this._entityId)}</code>`;
    const rows = this._show > 0 ? this._nextEntries(counts).slice(0, this._show) : [];
    const today = new Date().toISOString().slice(0, 10);
    const list = rows.length ? `<div class="list">${rows.map(r => {
      const days = Math.round((Date.parse(r.best_before) - Date.parse(today)) / 864e5);
      const when = days < 0 ? `seit ${-days} ${-days === 1 ? 'Tag' : 'Tagen'}` : days === 0 ? 'heute' : `in ${days} ${days === 1 ? 'Tag' : 'Tagen'}`;
      return `<button class="row" data-a="inv" data-loc="${_esc(r.location)}" title="Code ${_esc(r.code)}">
        <span class="dot ${STATUS[r.expiry_status] || 'green'}"></span>
        <span class="rt"><span class="rd">${_esc(r.description)}</span><span class="rp">${_esc(r.place || '')}</span></span>
        <span class="rw ${STATUS[r.expiry_status] || ''}">${_esc(_date(r.best_before))}<br><small>${when}</small></span>
      </button>`;
    }).join('')}</div>` : '';
    this.innerHTML = _CSS + `<ha-card><div class="card">
      <div class="header">
        <button class="title" data-a="inv">❄️&nbsp;${_esc(this._title())}</button>
        <button class="ibtn" data-a="add"      title="Neu einfrieren">＋</button>
        <button class="ibtn" data-a="withdraw" title="Entnehmen">↑</button>
      </div>
      ${counts.length ? '' : `<div class="no-sensor">${what} nicht gefunden.</div>`}
      <div class="pills">
        <button class="pill" data-a="inv" data-f="all"><b>${total}</b> eingelagert</button>
        <button class="pill orange" data-a="inv" data-f="orange"><b>${soon}</b> bald fällig</button>
        <button class="pill red" data-a="inv" data-f="red"><b>${over}</b> überfällig</button>
      </div>
      ${list}
    </div></ha-card>`;
  }

  _onClick(e) {
    const btn = e.target.closest('[data-a]');
    if (!btn) return;
    const viewMap = { add: 'add', withdraw: 'withdraw', inv: 'inventory' };
    const view = viewMap[btn.dataset.a];
    if (!view) return;
    if (btn.dataset.f) sessionStorage.setItem('fk_filter', btn.dataset.f);
    sessionStorage.setItem('fk_view', view);
    const loc = btn.dataset.loc || this._location;
    const q = loc ? `?location=${encodeURIComponent(loc)}`
      : this._area ? `?area=${encodeURIComponent(this._area)}` : '';
    history.pushState(null, '', '/freezekeeper' + q);
    window.dispatchEvent(new CustomEvent('location-changed', { bubbles: true, detail: { replace: false } }));
  }
}

function _esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function _date(iso) {
  const [y, m, d] = String(iso || '').split('-');
  return d ? `${d}.${m}.${y}` : '';
}

const _CSS = `<style>
freezekeeper-card *,freezekeeper-card *::before,freezekeeper-card *::after{box-sizing:border-box;margin:0;padding:0}
freezekeeper-card ha-card{overflow:hidden}
freezekeeper-card .card{font-family:var(--primary-font-family,system-ui,sans-serif);font-size:14px;color:var(--primary-text-color)}
freezekeeper-card button{font:inherit;color:inherit;background:none;border:none;cursor:pointer;text-align:left}
freezekeeper-card .no-sensor{padding:12px 16px;color:var(--error-color,#ef4444);font-size:13px}
freezekeeper-card .header{display:flex;align-items:center;gap:4px;padding:12px 12px 6px 16px}
freezekeeper-card .title{flex:1;font-weight:600;font-size:16px}
freezekeeper-card .ibtn{color:var(--secondary-text-color);font-size:18px;padding:4px 8px;border-radius:8px;line-height:1}
freezekeeper-card .ibtn:hover{background:var(--secondary-background-color)}
freezekeeper-card .pills{display:flex;flex-wrap:wrap;gap:6px;padding:4px 16px 10px}
freezekeeper-card .pill{padding:4px 10px;border-radius:999px;font-size:12px;background:var(--secondary-background-color);color:var(--secondary-text-color)}
freezekeeper-card .pill b{color:var(--primary-text-color)}
freezekeeper-card .pill.orange b{color:#f97316}
freezekeeper-card .pill.red b{color:#ef4444}
freezekeeper-card .list{border-top:1px solid var(--divider-color);padding:4px 0 6px}
freezekeeper-card .row{display:flex;align-items:center;gap:10px;width:100%;padding:7px 16px}
freezekeeper-card .row:hover{background:var(--secondary-background-color)}
freezekeeper-card .dot{flex:none;width:10px;height:10px;border-radius:50%}
freezekeeper-card .dot.green{background:#22c55e}
freezekeeper-card .dot.orange{background:#f97316}
freezekeeper-card .dot.red{background:#ef4444}
freezekeeper-card .rt{flex:1;min-width:0;display:flex;flex-direction:column}
freezekeeper-card .rd{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
freezekeeper-card .rp{font-size:12px;color:var(--secondary-text-color)}
freezekeeper-card .rw{flex:none;text-align:right;font-size:13px;line-height:1.2}
freezekeeper-card .rw small{font-size:11px;color:var(--secondary-text-color)}
freezekeeper-card .rw.red{color:#ef4444}
freezekeeper-card .rw.orange{color:#f97316}
</style>`;

// Guard against a double load (add_extra_js_url + a stale Lovelace resource).
if (!customElements.get('freezekeeper-card')) {
  customElements.define('freezekeeper-card', FreezekeeperCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: 'freezekeeper-card',
    name: 'FreezeKeeper',
    description: 'Gefriergut eines Geräts, Bereichs oder gesamt: Zahlen und nächste Fälligkeiten.',
  });
}
