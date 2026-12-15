# FreezeKeeper

<img src="custom_components/freezekeeper/icon.svg" alt="FreezeKeeper Icon" width="96" align="right">

Home Assistant Custom Integration zur Verwaltung von Tiefkühlgut — mit automatischer Haltbarkeitskontrolle, gespeicherten Etiketten und optionalem Druck über einen Brother QL-820NWBc.

---

## Features

- **Neuaufnahme** — Gefriergut erfassen, Etiketten drucken (inkl. QR-Code)
- **Direktentnahme** — QR-Code auf dem Etikett mit der Handy-Kamera scannen, Entnahme wird sofort gebucht — ohne HA zu öffnen
- **Ampel-Dashboard** — kompaktes Widget mit Echtzeit-Bestandszählung nach Haltbarkeitsstatus
- **HA Panel** — vollständige UI als eigenes HA-Sidebar-Panel (`/freezekeeper`), isoliert von HA-Keyboard-Shortcuts
- **Bestandsübersicht** — vollständige, filterbare und sortierbare Tabelle aller Einträge
- **Mehrfachbearbeitung** — ausgewählte Einträge gemeinsam in ein anderes Fach verschieben oder ihre Angaben ändern
- **Ablaufwarnung** — automatischer Statuswechsel grün → orange → rot basierend auf min/max Haltbarkeit pro Kategorie
- **Etiketten-Nachdruck** — Einzel- oder Bulk-Nachdruck direkt aus der Bestandsübersicht
- **Konfigurierbar** — Kategorien, Gefriereinheiten, ID-Startwert und Drucker-Einstellungen über das ⚙-Icon im Widget

<img src="mockup_dashboard_widget.svg" alt="Dashboard-Widget-Mockup" width="340">

---

## Ampellogik

| Status | Bedingung |
|--------|-----------|
| 🟢 Noch haltbar | Heute < MHD_min |
| 🟠 Verbrauchsfenster | MHD_min ≤ Heute ≤ MHD_max |
| 🔴 Abgelaufen | Heute > MHD_max |

MHD_min und MHD_max werden aus Einfrierdatum + Kategorie-Haltbarkeit berechnet.

---

## Hardware

| Komponente | Modell |
|------------|--------|
| Etikettendrucker | Brother QL-820NWBc (62 mm, 2-Farb-Druck) |
| Steuerung | Home Assistant (beliebige Installation) |

---

## Etikett

<img src="mockup_label_larger_font.svg" alt="Etikett-Mockup" width="420">

Der QR-Code enthält eine Webhook-URL zur direkten Entnahme-Buchung per Handy-Kamera.

---

## Installation

### Voraussetzungen

- Home Assistant (beliebige Installationsmethode)
- Brother QL-820NWBc nur für den direkten Etikettendruck erforderlich
- Python-Abhängigkeiten werden von HA automatisch installiert (`brother_ql`, `qrcode`, `pillow`, `python-barcode`)

---

### Installation via HACS (empfohlen)

[HACS](https://hacs.xyz) installiert die Integration und die Lovelace-Karte automatisch.

1. HACS öffnen → **⋮ → Benutzerdefinierte Repositories**
2. URL: `https://github.com/piep-projects/FreezeKeeper` · Kategorie: **Integration** → Hinzufügen
3. In HACS unter **Integrationen** nach **FreezeKeeper** suchen → installieren
4. Home Assistant neu starten
5. Integration einrichten (siehe Schritt 5 unten)
6. Karte zum Dashboard hinzufügen (siehe Schritt 6 unten)

> Beim ersten Start werden `freezekeeper-card.js` und `freezekeeper-panel.html` automatisch nach `config/www/` kopiert. Die Lovelace-Ressource und das Sidebar-Panel `/freezekeeper` werden automatisch registriert — kein manueller Schritt nötig.

---

### Manuelle Installation

### 1 — Integration kopieren

Kopiere den Ordner `custom_components/freezekeeper/` in das Verzeichnis `config/custom_components/` deiner HA-Installation:

```
config/
└── custom_components/
    └── freezekeeper/       ← dieser Ordner
        ├── __init__.py
        ├── manifest.json
        └── …
```

**Typische Zugriffswege:**

| Methode | Pfad |
|---------|------|
| Samba / Netzlaufwerk (Mac) | `/Volumes/config/custom_components/` |
| SSH / Terminal | `/root/config/custom_components/` |
| HA File Editor Add-on | `/config/custom_components/` |

Karte und Panel liegen in `custom_components/freezekeeper/` und werden beim Start automatisch nach `config/www/` kopiert und geladen.

### 2 — Home Assistant neu starten

**Einstellungen → System → Neu starten**

### 3 — Integration einrichten

1. **Einstellungen → Geräte & Dienste → Integration hinzufügen**
2. Suche nach **FreezeKeeper**
3. Drucker-URL nur für direkten Brother-Druck eingeben (z. B. `tcp://192.168.1.50` für WLAN)
4. Etikettentyp, 1D-Barcode-Option und ggf. HA Basis-URL einstellen
5. Speichern — die Integration startet und legt den Sensor `sensor.freezekeeper` an

### 4 — Karte zum Dashboard hinzufügen

1. Dashboard öffnen → **Bearbeiten → Karte hinzufügen**
2. Ganz nach unten scrollen → **Manuelle Karte** auswählen
3. Folgenden YAML-Code eingeben:

```yaml
type: custom:freezekeeper-device-card
location: gefrierschrank
```

4. Speichern

Die Gerätekarte erscheint nun im Dashboard, eine je Gerät. Optionen: [docs/devices.md](docs/devices.md#karte).

---

## Dokumentation

| Dokument | Inhalt |
|----------|--------|
| [`docs/`](docs/README.md) | Handbuch und Entwicklerdokumentation mit Screenshots, SVG-Experimenten und Änderungsübersicht |
| [`HANDBUCH.md`](HANDBUCH.md) | Benutzerhandbuch (Bedienung, Schritt-für-Schritt) |
| [`FDS.md`](FDS.md) | Functional Design Specification (vollständige Spezifikation) |
| [`MOCKUPS.md`](MOCKUPS.md) | ASCII-Mockups aller UI-Screens |
| [`PROJECT_IDEA.md`](PROJECT_IDEA.md) | Projektkonzept, Kategorieliste, Abläufe |
| [`mockup_dashboard_widget.svg`](mockup_dashboard_widget.svg) | Visueller Mockup des Dashboard-Widgets |

---

## Konfiguration

| Parameter | Beschreibung |
|-----------|--------------|
| **Drucker-URL** | `tcp://192.168.x.x` (WLAN) oder `usb://0x04f9:0x209b/…` (USB) |
| **Etikettenbreite** | 62 mm – DK-22205 (Endlos) oder DK-22251 (2-farbig) |
| **1D-Barcode** | Aktiviert zusätzlichen Code-128-Barcode für Handscanner |
| **HA Basis-URL** | Nur nötig wenn die URL nicht automatisch erkannt wird (z. B. bei Docker/Proxy). Wird für den QR-Code-Webhook verwendet. Beispiel: `http://homeassistant.local:8123` |

---

## Artikel

[FreezeKeeper — Tiefkühlverwaltung für Home Assistant](https://projects.v-online.me/projekt/freezekeeper/) — piep projects

---

## Status

> In Betrieb — v0.3.8

---

## Lizenz

MIT License — Copyright (c) 2026 piep-projects
