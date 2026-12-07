(() => {
  const scriptUrl = document.currentScript.src;
  const templates = {
    normal: '../prototypes/label-normal.svg',
    dark: '../prototypes/label-dark.svg',
    small: '../prototypes/label-small.svg?rev=2',
  };
  const fieldIds = ['entry-id', 'name', 'frozen-date', 'portions', 'category', 'mhd'];
  const shareFields = { i: 'entry-id', n: 'name', f: 'frozen-date', p: 'portions', c: 'category', m: 'mhd' };

  class FreezeKeeperLabelDemo extends HTMLElement {
    connectedCallback() {
      if (this.shadowRoot) return;
      const root = this.attachShadow({ mode: 'open' });
      // MkDocs sees Shadow DOM keys as coming from the host and opens its search on "s".
      root.addEventListener('keydown', event => {
        if (event.target.matches('input, select')) event.stopPropagation();
      });
      root.innerHTML = `
        <style>
          :host { display: block; color-scheme: light; --fg: #172033; --muted: #526078; --field: #fff; --border: #adb5bd; --panel: rgba(0, 0, 0, .2); }
          :host([data-theme="dark"]) { color-scheme: dark; --fg: #f8f9fa; --muted: #adb5bd; --field: #2b3035; --border: #6c757d; --panel: rgba(255, 255, 255, .2); }
          @media (prefers-color-scheme: dark) {
            :host(:not([data-theme])) { color-scheme: dark; --fg: #f8f9fa; --muted: #adb5bd; --field: #2b3035; --border: #6c757d; --panel: rgba(255, 255, 255, .2); }
          }
          .demo { box-sizing: border-box; font: 16px system-ui, sans-serif; max-width: 760px; padding: 16pt; border-radius: 5pt; background: var(--panel); color: var(--fg); }
          .fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: .75rem; margin-bottom: 1rem; }
          label { display: block; }
          [hidden] { display: none !important; }
          label input, label select { display: block; box-sizing: border-box; width: 100%; margin-top: .25rem; padding: .35rem; background: var(--field); color: var(--fg); border: 1px solid var(--border); border-radius: 4px; }
          input[type=file] { display: block; max-width: 100%; margin: .35rem 0; }
          small { display: block; margin: .35rem 0 1rem; color: var(--muted); }
          #status { min-height: 1.5em; margin: 1rem 0; }
          #preview svg, #preview img { display: block; max-width: 100%; height: auto; border: 1px solid #bbb; }
        </style>
        <div class="demo">
          <div class="fields">
            <label>Vorlage
              <select id="template">
                <option value="normal">Normal</option>
                <option value="dark">Dunkel</option>
                <option value="small">Klein</option>
                <option value="upload">Eigene…</option>
              </select>
            </label>
            <label>ID <input id="entry-id" value="000001" maxlength="12"></label>
            <label>Name <input id="name" value="Rindfleisch Gulasch"></label>
            <label>Eingefroren <input id="frozen-date" type="date" value="2026-12-05"></label>
            <label>Portionen <input id="portions" value="1"></label>
            <label data-large-only>Kategorie <input id="category" value="Fleisch"></label>
            <label data-large-only>Verbrauchen bis <input id="mhd" value="05/03/27 – 04/04/27"></label>
          </div>
          <input id="svg-file" type="file" accept=".svg,image/svg+xml" hidden>
          <input id="font" type="file" aria-label="Schriftdatei laden" accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2">
          <small id="font-help">(TTF, OTF, WOFF, WOFF2)</small>
          <p id="status" role="status">Vorlage wird geladen …</p>
          <div id="preview"></div>
        </div>`;

      const pageRoot = document.documentElement;
      const syncTheme = () => {
        const theme = pageRoot.getAttribute('data-bs-theme');
        if (theme) this.dataset.theme = theme;
        else delete this.dataset.theme;
      };
      syncTheme();
      this._themeObserver = new MutationObserver(syncTheme);
      this._themeObserver.observe(pageRoot, { attributes: true, attributeFilter: ['data-bs-theme'] });

      const get = id => root.getElementById(id);
      const input = get('font');
      const svgInput = get('svg-file');
      const template = get('template');
      const status = get('status');
      const preview = get('preview');
      if (location.hash.startsWith('#fk:')) {
        const values = new URLSearchParams(location.hash.slice(4));
        for (const [key, id] of Object.entries(shareFields)) {
          const value = values.get(key);
          if (value !== null) get(id).value = value.slice(0, id === 'entry-id' ? 12 : 100);
        }
      }
      let activeFace;
      let activeFontName;
      let templateLoad = 0;
      let customSource;
      let customSvg;
      let customUrl;
      let selectedTemplate = template.value;
      const dateFormatter = new Intl.DateTimeFormat(document.documentElement.lang || navigator.language || 'de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
      const formattedFrozenDate = () => {
        const [year, month, day] = get('frozen-date').value.split('-').map(Number);
        return year && month && day ? dateFormatter.format(new Date(year, month - 1, day)) : '';
      };

      function bindExampleValues(svg) {
        for (const id of fieldIds) {
          if (svg.querySelector(`#${id}`)) continue;
          const samples = id === 'frozen-date' ? [formattedFrozenDate(), '05/12/26'] : [get(id).defaultValue];
          const match = [...svg.querySelectorAll('text')].find(text => !text.id && samples.includes(text.textContent.trim()));
          if (match) match.id = id;
        }
      }

      function updatePreview() {
        const svg = customSvg || preview.querySelector('svg');
        if (!svg) return;
        for (const id of fieldIds.slice(1)) {
          const field = svg.querySelector(`#${id}`);
          if (field) field.textContent = id === 'frozen-date' ? formattedFrozenDate() : get(id).value;
        }
        const entryId = svg.querySelector('#entry-id');
        if (entryId) {
          const prefix = customSvg ? entryId.dataset.prefix : svg.id === 'small-label' ? 'ID: ' : 'FreezeKeeper   ID: ';
          entryId.textContent = `${prefix}${get('entry-id').value}`;
        }
        const qrTarget = svg.querySelector('g#qr');
        if (qrTarget) {
          const url = new URL('../demo/', scriptUrl);
          url.hash = `fk:${new URLSearchParams(Object.entries(shareFields).map(([key, id]) => [key, get(id).value]))}`;
          try {
            const code = qrcodegen.QrCode.encodeText(url.href, qrcodegen.QrCode.Ecc.LOW);
            if (code.size > 57) throw new Error('QR-Code zu dicht');
            const qr = new DOMParser().parseFromString(code.toSvgString(4), 'image/svg+xml').documentElement;
            qr.setAttribute('width', '120');
            qr.setAttribute('height', '120');
            qrTarget.replaceChildren(document.importNode(qr, true));
          } catch (error) {
            console.warn('[Etikett-Demo] QR-Code:', error);
            const message = document.createElementNS('http://www.w3.org/2000/svg', 'text');
            message.setAttribute('y', '60');
            message.textContent = error.message === 'QR-Code zu dicht' ? 'QR zu dicht' : 'QR-Fehler';
            qrTarget.replaceChildren(message);
          }
        }
        if (customSvg) {
          const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
          preview.querySelector('img').src = url;
          if (customUrl) URL.revokeObjectURL(customUrl);
          customUrl = url;
        }
      }

      async function loadTemplate(name) {
        const request = ++templateLoad;
        try {
          let source = customSource;
          if (name !== 'custom') {
            const response = await fetch(new URL(templates[name], scriptUrl));
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            source = await response.text();
          }
          if (request !== templateLoad) return;
          const svg = new DOMParser().parseFromString(source, 'image/svg+xml').documentElement;
          if (svg.localName !== 'svg' || svg.namespaceURI !== 'http://www.w3.org/2000/svg') throw new Error('Ungültige SVG-Vorlage');
          const custom = name === 'custom';
          if (custom) {
            bindExampleValues(svg);
            const idText = svg.querySelector('#entry-id');
            if (idText) {
              const sample = get('entry-id').defaultValue;
              idText.dataset.prefix = idText.textContent.endsWith(sample) ? idText.textContent.slice(0, -sample.length) : '';
            }
          }
          root.querySelectorAll('[data-large-only]').forEach(field => field.hidden = !svg.querySelector(`#${field.querySelector('input').id}`));
          input.hidden = custom;
          get('font-help').hidden = custom;
          const declaredFont = svg.getAttribute('font-family');
          if (activeFace && !custom) svg.setAttribute('font-family', activeFace.family);
          customSvg = custom ? svg : null;
          if (customUrl) URL.revokeObjectURL(customUrl);
          customUrl = null;
          preview.replaceChildren(custom ? document.createElement('img') : document.importNode(svg, true));
          if (custom) preview.querySelector('img').alt = 'Eigene SVG-Etikettvorschau';
          updatePreview();
          const fieldsFound = fieldIds.filter(id => svg.querySelector(`#${id}`)).length;
          status.textContent = custom
            ? `Vorlage: ${template.selectedOptions[0].textContent}${fieldsFound ? '' : ' – keine Datenfelder erkannt'}`
            : activeFontName ? `Font: ${activeFontName}` : `Schrift in SVG: ${declaredFont}`;
          console.info('[Schrift-Test] SVG geladen:', { template: name, declaredFont, activeFont: activeFontName || declaredFont });
        } catch (error) {
          console.error('[Schrift-Test] SVG konnte nicht geladen werden:', name, error);
          status.textContent = `Vorlage konnte nicht geladen werden: ${error.message}`;
        }
      }

      template.addEventListener('change', () => {
        if (template.value === 'upload') {
          template.value = selectedTemplate;
          svgInput.value = '';
          svgInput.click();
          return;
        }
        selectedTemplate = template.value;
        loadTemplate(template.value);
      });
      svgInput.addEventListener('change', async () => {
        const file = svgInput.files[0];
        if (!file) return;
        if (!/\.svg$/i.test(file.name) || file.size > 1024 * 1024) {
          status.textContent = 'Bitte eine SVG-Datei bis 1 MB wählen.';
          return;
        }
        customSource = await file.text();
        let option = template.querySelector('option[value="custom"]');
        if (!option) {
          option = document.createElement('option');
          option.value = 'custom';
          template.add(option);
        }
        option.textContent = file.name;
        template.value = 'custom';
        selectedTemplate = 'custom';
        loadTemplate('custom');
      });
      root.querySelectorAll('.fields input').forEach(field => field.addEventListener('input', updatePreview));
      get('frozen-date').addEventListener('change', updatePreview);
      loadTemplate(template.value);

      async function useFont(file) {
        console.group('[Schrift-Test] Schrift laden:', file.name);
        console.info('Datei:', { name: file.name, size: file.size, type: file.type });
        try {
          const bytes = await file.arrayBuffer();
          console.info('Dateikennung (erste 4 Bytes):', [...new Uint8Array(bytes.slice(0, 4))].map(byte => byte.toString(16).padStart(2, '0')).join(' '));
          const face = new FontFace('FreezeKeeperTest', bytes);
          await face.load();
          console.info('FontFace geladen:', { family: face.family, status: face.status });
          document.fonts.add(face);
          const svg = preview.querySelector('svg');
          if (!svg) throw new Error('SVG-Vorlage fehlt');
          svg.setAttribute('font-family', 'FreezeKeeperTest');
          if (activeFace) document.fonts.delete(activeFace);
          activeFace = face;
          activeFontName = file.name.replace(/\.(ttf|otf|woff2?)$/i, '');
          console.info('SVG-Schrift:', { requested: svg.getAttribute('font-family'), computed: getComputedStyle(svg).fontFamily, loaded: document.fonts.check('16px FreezeKeeperTest') });
          status.textContent = `Font: ${activeFontName}`;
        } catch (error) {
          console.error('Schrift konnte nicht geladen werden:', error);
          status.textContent = `${file.name} ist keine vom Browser lesbare Schriftdatei. Bitte eine andere TTF-, OTF-, WOFF- oder WOFF2-Datei wählen.`;
        } finally {
          console.groupEnd();
        }
      }

      input.addEventListener('change', () => {
        const file = input.files[0];
        if (!file) return;
        if (!/\.(ttf|otf|woff2?)$/i.test(file.name) || file.size > 10 * 1024 * 1024) {
          console.warn('[Schrift-Test] Datei abgelehnt:', { name: file.name, size: file.size, type: file.type });
          status.textContent = 'Bitte eine TTF-, OTF-, WOFF- oder WOFF2-Datei bis 10 MB wählen.';
          return;
        }
        useFont(file);
      });

      this._cleanup = () => {
        if (customUrl) URL.revokeObjectURL(customUrl);
        if (activeFace) document.fonts.delete(activeFace);
      };
    }

    disconnectedCallback() {
      this._themeObserver?.disconnect();
      this._cleanup?.();
    }
  }

  customElements.define('fk-label-demo', FreezeKeeperLabelDemo);
})();
