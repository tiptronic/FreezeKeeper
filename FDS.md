# FreezeKeeper — Functional Design Specification

**Version:** 0.8  
**Datum:** 2026-08-17  
**Status:** In Betrieb

---

## 1. Einleitung

### 1.1 Zweck
FreezeKeeper ist eine Home Assistant Custom Integration zur Verwaltung von Tiefkühlgut. Sie ermöglicht die strukturierte Erfassung, Etikettierung, Überwachung und Entnahme von Gefriergut mit automatischer Haltbarkeitskontrolle.

### 1.2 Geltungsbereich
Dieses Dokument beschreibt alle funktionalen Anforderungen, Datenstrukturen, UI-Abläufe und Integrationsschnittstellen der ersten Version.

### 1.3 Referenzen
- `MOCKUPS.md` — UI-Mockups aller Screens
- `PROJECT_IDEA.md` — Projektkonzept und Kategorieliste

---

## 2. System-Übersicht

```
┌──────────────────────────────────────────────────────────────┐
│                      Home Assistant                           │
│                                                              │
│  ┌──────────────────┐   ┌──────────────────────────────────┐ │
│  │  Lovelace Card   │   │  FreezeKeeper Panel              │ │
│  │  (Dashboard-     │   │  /freezekeeper                   │ │
│  │   Widget, r/o)   │   │  (iframe, volle UI)              │ │
│  └────────┬─────────┘   └──────────────┬───────────────────┘ │
│           │ navigate                   │ WebSocket/REST       │
│           └──────────────┐             │                      │
│                          ▼             ▼                      │
│                ┌──────────────────────────────────┐          │
│                │  FreezeKeeper Integration         │          │
│                │  (Python Custom Component)        │          │
│                └──────────────────┬───────────────┘          │
│                                   │                           │
│                        ┌──────────▼──────────┐               │
│                        │  .storage / JSON DB  │               │
│                        └─────────────────────┘               │
└───────────────────────────────────┬──────────────────────────┘
                                    │
                ┌───────────────────┼──────────────┐
                │                   │              │
     ┌──────────▼───┐  ┌────────────▼──────┐  ┌───▼────────────┐
     │ Brother      │  │ HA Webhook        │  │ Handy-Kamera   │
     │ QL-820NWBc   │  │ /api/webhook/     │  │ (QR-Scan,      │
     │ (Etiketten)  │  │ freezekeeper_     │  │ kein App-Start)│
     └──────────────┘  │ withdraw          │  └────────────────┘
                       └───────────────────┘
```

---

## 3. Funktionale Anforderungen

### 3.1 Neuaufnahme (FA-01)

| ID | Anforderung |
|----|-------------|
| FA-01.1 | Der Benutzer kann Beschreibung (Freitext), Kategorie (Dropdown), Portionen (Zahl), Anzahl Einträge (Zahl), Gefriereinheit (Dropdown) und Einfrierdatum (Datum, Vorschlag: heute) erfassen. |
| FA-01.2 | Das System berechnet MHD_min und MHD_max automatisch aus Einfrierdatum + Kategorie-Haltbarkeit und zeigt sie live im Formular an. |
| FA-01.3 | Nach Bestätigung wird die angegebene Anzahl Einträge mit jeweils eindeutiger, fortlaufender ID angelegt. |
| FA-01.4 | Pro Datensatz wird ein Etikett gespeichert; direkter Druck ist optional (siehe FA-05). |
| FA-01.5 | Die Datensätze werden unmittelbar nach dem Drucken persistent gespeichert. |

### 3.2 Entnahme (FA-02)

| ID | Anforderung |
|----|-------------|
| FA-02.1 | Der Benutzer kann eine Entnahme über den HA-Menüpunkt „Entnahme" durch manuelle ID-Eingabe oder Kamera-Scan (QR-Code) auslösen. |
| FA-02.2 | Nach Eingabe/Scan wird der zugehörige Datensatz mit allen Details zur Bestätigung angezeigt. |
| FA-02.3 | Nach Bestätigung wird der Datensatz als „entnommen" markiert und aus dem aktiven Bestand entfernt. |
| FA-02.4 | Alternativ kann der QR-Code auf dem Etikett direkt mit der nativen Handy-Kamera gescannt werden, ohne HA vorher zu öffnen. Der Webhook bucht die Entnahme sofort und zeigt eine Bestätigungsseite. |
| FA-02.5 | Ist die ID unbekannt oder bereits entnommen, wird eine Fehlermeldung angezeigt. |

### 3.3 Bestandsübersicht (FA-03)

| ID | Anforderung |
|----|-------------|
| FA-03.1 | Das Dashboard-Widget zeigt vier Kreise: grün (noch haltbar), orange (im Verbrauchsfenster), rot (abgelaufen), schwarz (Gesamtanzahl). |
| FA-03.2 | Die Zahlen in den Kreisen aktualisieren sich in Echtzeit bei jeder Bestandsänderung. |
| FA-03.3 | Tap auf einen Kreis oder eine Schaltfläche im Dashboard-Widget navigiert zum FreezeKeeper-Panel, vorgefiltert nach der entsprechenden Ampelfarbe. |
| FA-03.4 | Die Detailansicht zeigt alle Spalten: ID, Beschreibung, Kategorie, MHD, Status, Portionen, Gefriereinheit. |
| FA-03.5 | Jede Spalte ist unabhängig sortierbar (aufsteigend/absteigend). |
| FA-03.6 | Jede Spalte hat ein Freitext-Filterfeld direkt unter dem Spaltentitel. Die Tabelle wird sofort gefiltert, ohne die Seite neu zu laden (partielles DOM-Update, kein Fokusverlust). |

### 3.4 Ablaufwarnung (FA-04)

| ID | Anforderung |
|----|-------------|
| FA-04.1 | Der Ampelstatus jedes Eintrags wird täglich neu berechnet: 🟢 heute < MHD_min / 🟠 MHD_min ≤ heute ≤ MHD_max / 🔴 heute > MHD_max. |
| FA-04.2 | Die Kreiszahlen im Dashboard-Widget spiegeln den aktuellen Tagesstatus wider. |
| FA-04.3 | (Optional) HA-Benachrichtigung bei Statuswechsel auf 🟠 oder 🔴. |

### 3.5 Etikettendruck (FA-05)

| ID | Anforderung |
|----|-------------|
| FA-05.1 | Etiketten können auf dem Brother QL-820NWBc gedruckt werden (62 mm Endlosband); Erfassen ohne Drucker ist möglich. |
| FA-05.2 | Jedes Etikett enthält: Titel „FreezeKeeper" mit ID, Beschreibung (groß, umgebrochen), Info-Tabelle (Eingefroren dd/mm/yy / Port. / Kategorie), „Verbrauchen bis" (MHD_min–MHD_max im Format dd/mm/yy, rot), QR-Code rechts unten. |
| FA-05.3 | Der QR-Code enthält die Webhook-URL zur direkten Entnahme-Buchung. |
| FA-05.4 | Optional (konfigurierbar): zusätzlicher 1D-Barcode (Code 128) für Inventur mit dediziertem Handscanner. |
| FA-05.5 | Etiketten-Nachdruck: Einzeln via inline Aktionsleiste in der Detailansicht; mehrere gleichzeitig via Checkbox-Mehrfachauswahl + Bulk-Druck. Nachgedruckte Etiketten sind identisch zum Original (gleiche ID, kein neuer Datensatz). |
| FA-05.6 | Schlägt der Druck fehl, zeigt das Panel den tatsächlichen Grund im Klartext an (z. B. nicht erreichbarer Drucker inkl. konfigurierter Adresse, fehlende Drucker-URL). Der vollständige Traceback wird ins HA-Protokoll geschrieben. Der Druckaufruf läuft dafür über die WebSocket-Verbindung, da die REST-Schnittstelle von HA nur einen generischen HTTP-500-Fehler ohne Ursache liefert; REST bleibt Fallback und verweist dann aufs Protokoll. |
| FA-05.7 | Für jeden erfassten Eintrag wird ein PNG-Etikett gespeichert und in der Bestandsliste als anklickbare Vorschau gezeigt. Der direkte Brother-Druck bleibt eine separate Option. |

### 3.6 Konfiguration (FA-06)

| ID | Anforderung |
|----|-------------|
| FA-06.1 | Kategorien sind frei konfigurierbar: Name, Haltbarkeit min (Tage), Haltbarkeit max (Tage). |
| FA-06.2 | Gefriereinheiten sind frei konfigurierbar: Name. |
| FA-06.3 | Druckermodell, Etikettenbreite und 1D-Barcode-Option sind konfigurierbar. |
| FA-06.4 | Die Konfiguration ist über das ⚙-Icon im Dashboard-Widget oder im Panel-Header erreichbar. Sie öffnet die Einstellungsansicht im FreezeKeeper-Panel. |
| FA-06.5 | Die HA-Basis-URL (`ha_url`) ist optional konfigurierbar. Sie wird für die Webhook-URL im QR-Code verwendet und ist nur nötig, wenn HA die eigene URL nicht automatisch ermitteln kann (z. B. hinter einem Reverse Proxy oder in Docker ohne konfigurierte `external_url`/`internal_url`). Die automatische Erkennung versucht folgende Quellen in Reihenfolge: `ha_url` aus der Konfiguration → `external_url`/`internal_url` aus HA-Einstellungen → `get_url()` Helper → lokale IP via Socket. |
| FA-06.6 | Der ID-Zähler (`next_id`) ist über die Einstellungsansicht im Panel konfigurierbar. Der Benutzer kann einen Startwert (≥ 1) setzen — der nächste neue Eintrag erhält diese ID. Bereits bestehende Einträge werden nicht verändert. Der Zähler wird persistent gespeichert. |

---

## 4. Datenmodell

### 4.1 Eintrag (FreezeEntry)

| Feld | Typ | Beschreibung |
|------|-----|--------------|
| `id` | int (auto-increment) | Eindeutige ID, entspricht Barcode-Nummer |
| `description` | string | Freitext-Beschreibung |
| `category_id` | string | Referenz auf Kategorie |
| `portions` | int | Anzahl Portionen je Eintrag |
| `package_index` | int | Position des Eintrags (1-basiert) |
| `package_total` | int | Gesamtanzahl gleichartiger Einträge |
| `freezer_unit` | string | Referenz auf Gefriereinheit |
| `frozen_date` | date | Einfrierdatum |
| `mhd_min` | date | Berechnetes frühestes Verbrauchsdatum |
| `mhd_max` | date | Berechnetes spätestes Verbrauchsdatum |
| `status` | enum | `active` / `withdrawn` |
| `created_at` | datetime | Erstellungszeitpunkt |
| `updated_at` | datetime \| null | Zeitpunkt der letzten tatsächlichen Bearbeitung |
| `withdrawn_at` | datetime \| null | Entnahmezeitpunkt |

### 4.2 Kategorie (FreezeCategory)

| Feld | Typ | Beschreibung |
|------|-----|--------------|
| `id` | string (slug) | Eindeutiger Bezeichner |
| `name` | string | Anzeigename |
| `min_days` | int | Mindesthaltbarkeit in Tagen |
| `max_days` | int | Maximalhaltbarkeit in Tagen |

### 4.3 Gefriereinheit (FreezerUnit)

| Feld | Typ | Beschreibung |
|------|-----|--------------|
| `id` | string (slug) | Eindeutiger Bezeichner |
| `name` | string | Anzeigename |

---

## 5. Ampellogik

```
heute < MHD_min                →  🟢 noch haltbar
MHD_min ≤ heute ≤ MHD_max     →  🟠 im Verbrauchsfenster
heute > MHD_max                →  🔴 Haltbarkeit überschritten
```

Beispiel: Eingefroren 01.01.2026, Kategorie „Fertiggericht mit Geflügel" (60–90 Tage):
- MHD_min = 01.03.2026, MHD_max = 01.04.2026
- bis 28.02.2026: 🟢 — ab 01.03.2026: 🟠 — ab 02.04.2026: 🔴

---

## 6. Schnittstellen

### 6.1 Webhook — Direktentnahme

```
GET  /api/webhook/{webhook_id}?id={ID}
```

- Aufruf durch QR-Code-Scan (native Kamera-App)
- Markiert den Eintrag als `withdrawn`
- Antwortet mit einer HTML-Bestätigungsseite (kein JSON)
- Absicherung: Heimnetz-only oder Nabu Casa (HTTPS)
- Die vollständige Webhook-URL (inkl. Basis-URL) wird beim Etikettendruck ermittelt — siehe FA-06.5

### 6.2 Etikettendrucker

- Bibliothek: `brother_ql` (Python)
- Verbindung: Netzwerk (`tcp://`, WLAN oder Ethernet) oder USB
- Etikettenformat: 62 mm Endlos (`62`)
- Druckmodus: Schwarz + Rot (QL-820NWBc unterstützt 2-Farb-Druck)

### 6.3 QR-Code-Generierung

- Bibliothek: `qrcode` (Python)
- Fehlerkorrektur: Level M (15 %)
- Inhalt: vollständige Webhook-URL mit ID

---

## 7. Technologie-Stack

| Komponente | Technologie |
|------------|-------------|
| HA Integration (Backend) | Python 3.11, Home Assistant Custom Component |
| Dashboard-Widget | Vanilla JavaScript / Custom Elements (kein Framework) |
| FreezeKeeper-Panel | Standalone HTML+CSS+JS SPA, HA iframe Panel |
| Panel-Auth / Services | `hass.connection.sendMessagePromise` (WebSocket, Services mit Response); `hass.callService` (Mutationen); REST-Fallback |
| Datenhaltung | HA Storage API (`.storage/freezekeeper.json`) |
| Etikettendruck | `brother_ql` Python Library |
| Schrift | DejaVuSans TTF (in Integration gebündelt, kein Systemfont erforderlich) |
| QR-Code | `qrcode` Python Library |
| 1D-Barcode (optional) | `python-barcode` Library |
| Installation | HACS (empfohlen) oder manuell |
| Icon | SVG (512 × 512, in Integration-Verzeichnis als `icon.svg`) |

---

## 8. Installation & Deployment

### 8.1 HACS (empfohlen)

FreezeKeeper ist als HACS-Integration veröffentlicht (`hacs.json` im Repository-Root). HACS installiert das `custom_components/freezekeeper/`-Verzeichnis inklusive der gebündelten Dateien (`freezekeeper-card.js`, `freezekeeper-panel.html`).

`__init__.py` registriert die Dateien beim Start als statische Pfade unter `/freezekeeper_static/` (HA-Standard `async_register_static_paths`), nach `config/www/` wird nichts kopiert. Die Karte (`/freezekeeper_static/freezekeeper-card.js`, über `add_extra_js_url`) und das Sidebar-Panel (`/freezekeeper`) werden automatisch registriert — kein manueller Schritt erforderlich. Lovelace-Ressourcen älterer Versionen auf `/local/freezekeeper-card.js` werden entfernt. Erzeugte Etikettenbilder liegen in `config/freezekeeper_labels/` (wie HAs eigener Ordner `tts/`) und sind unter `/freezekeeper_static/labels/` ohne Anmeldung abrufbar.

### 8.4 Sensor-Attribute

`sensor.freezekeeper` liefert ausschließlich die Ampelzähler:

| Attribut | Typ | Bedeutung |
|----------|-----|-----------|
| `green` | int | Anzahl noch haltbarer Einträge |
| `orange` | int | Anzahl Einträge im Verbrauchsfenster |
| `red` | int | Anzahl abgelaufener Einträge |
| `total` | int | Gesamtanzahl aktiver Einträge |

Vollständige Bestands- und Konfigurationsdaten sind über die Services `get_entries` und `get_config` abrufbar.

### 8.2 Manuelle Installation

1. `custom_components/freezekeeper/` → `config/custom_components/`
2. HA neu starten (Karte und Panel werden automatisch registriert)

### 8.3 Lovelace-Karte einbinden

```yaml
type: custom:freezekeeper-device-card
location: gefrierschrank
```

Das FreezeKeeper-Panel erscheint automatisch in der HA-Seitenleiste (Schneeflocken-Icon).

---

## 10. Nicht-funktionale Anforderungen

| Anforderung | Ziel |
|-------------|------|
| Responsivität | Dashboard-Widget und Panel funktionieren auf Mobil (390 px) und Desktop |
| Offline | Kernfunktionen (Bestandsansicht, Erfassung) funktionieren ohne Internet |
| Datensicherheit | Webhook nur im Heimnetz erreichbar (keine Auth-Token in der URL nötig bei Heimnetz-only) |
| Erweiterbarkeit | Kategorien und Gefriereinheiten ohne Code-Änderung konfigurierbar |

---

## 11. Offene Punkte

| # | Thema | Entscheidung ausstehend |
|---|-------|------------------------|
| 1 | 1D-Barcode | Abhängig von vorhandenem Scanner-Hardware |
| 2 | HA-Benachrichtigungen bei Statuswechsel | Opt-in in Einstellungen? |
| 3 | Mehrsprachigkeit | DE only in v1? |
| 4 | Export / Backup | CSV-Export der Bestandsdaten? |
