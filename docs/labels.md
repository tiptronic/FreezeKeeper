# Etiketten und Drucken

## Etiketten 
### Speichern und drucken

FreezeKeeper speichert für jeden Eintrag ein PNG-Etikett und zeigt im Bestand eine anklickbare Vorschau. **Etikett öffnen** zeigt das gespeicherte Bild. Bei einem einzelnen Etikett enthält die Vorschau außerdem einen Direktlink, den ein anderer Rechner öffnen kann. Escape schließt die Vorschau.

| Aktion | Ergebnis |
| --- | --- |
| **Direkt drucken** | Sendet das Etikett an den eingerichteten (Brother-) Drucker. Ohne eingerichteten Drucker erscheint ein Hinweis. |
| **Drucken** | Zeigt das Etikett mit Seiteneinstellungen (Papier: Etikett 62 mm oder A4, Rand oben und links in mm; pro Browser gespeichert, auch für die Gerätekarte) und druckt über den Druckdialog des Browsers. Mehrere Etiketten kommen auf getrennte Seiten. |
| **Etikett öffnen** | Öffnet die Vorschau des gespeicherten PNGs. |

Diese Aktionen sind über das Werkzeug-Symbol der Zeile, das Kontextmenü per Rechtsklick und die Fußleiste erreichbar.

Wenn sich ein Eintrag ändert, erhält das neu erzeugte Etikett eine neue URL. So zeigt der Browser kein veraltetes Bild aus seinem Zwischenspeicher. Vorhandene PNGs und bereits gedruckte Etiketten bleiben erhalten.

Lange Texte werden innerhalb der Felder auf dem gespeicherten Etikett abgeschnitten.

## Etikettenbogen

Im Panel öffnet das Etikett-Symbol (oben) die Seite **Etikettenbogen**. Für ausgewählte Einträge gibt es in der Fußleiste **Bogen drucken**, auf der Gerätekarte **Bogen**.

| Modus | Inhalt |
| --- | --- |
| **Neue Codes** | Leere Etiketten mit QR-Code und Feldern zum Beschriften. „Drucken“ druckt die nächsten freien Codes. Erst nach dem Druckdialog fragt das Panel „Wurden die Etiketten gedruckt?“; OK vergibt die Codes (`print_codes`), Abbrechen lässt sie frei. „Nochmal drucken“ wiederholt den letzten bestätigten Druck mit denselben Codes. |
| **Bestand** | Die ausgewählten Einträge mit Inhalt, Daten und QR-Code. |

- **Bogen:** fertige Formate für Avery L7970, L7971 und L7976 (Tiefkühletiketten) sowie 3474, L7651, L7160, L7163. Unter **Maße anpassen** lassen sich Etikettgröße, Raster, Abstände und Ränder ändern und als eigenes Format speichern (gespeichert in Home Assistant, Aktion `set_sheet_formats`). Leere Ränder heißen „zentriert“.
- **Start bei Etikett:** Bei einem angebrochenen Bogen in der Vorschau auf das erste freie Etikett tippen. Mehr Etiketten als auf einen Bogen passen, gehen auf weitere Bögen.
- **Drucken:** über den Druckdialog des Browsers, dort „Tatsächliche Größe“ bzw. 100 % wählen. „Als PDF sichern“ geht dort auch. Druckt der Drucker versetzt, die Ränder anpassen.

### Vorlage

Unter **Etikett** stehen unsere SVG-Vorlagen zur Wahl: [Normal](prototypes/label-normal.svg), [Dunkel](prototypes/label-dark.svg) und [Klein](prototypes/label-small.svg) (ohne QR-Code). Die Integration nutzt Kopien davon (`freezekeeper-label-normal.svg` usw.); jede Vorlage wird in ihr Feld auf dem Bogen skaliert, das Seitenverhältnis bleibt.

Die Felder werden wie in der Demo über ids befüllt: `entry-id` (der Text davor, z. B. „ID: “, bleibt), `name`, `frozen-date`, `portions`, `category`, `mhd`. Der QR-Code kommt in `g#qr` (120 Einheiten groß, wie in der Demo; mit `data-size` änderbar) oder in die Fläche eines `rect#qr`. Bei leeren Etiketten („Neue Codes“) bleiben die Felder zum Beschriften leer. Zu lange Texte werden kleiner gesetzt, außer sie haben einen eigenen Clip-Pfad. Dieselben Vorlagen soll später auch der Brother-Druck nutzen.

**Eigene Vorlagen und Schriften:** „SVG herunterladen“ speichert die gewählte Vorlage als .svg, als Ausgangspunkt für ein eigenes Design. Im Etikettenbogen lädt „SVG hochladen“ ein eigenes Design (mit `viewBox`, Felder wie oben), „Schrift hochladen“ eine TTF-, OTF-, WOFF- oder WOFF2-Datei. Beides wird in Home Assistant gespeichert (`.storage/freezekeeper.label_assets`, Aktionen `save_label_asset`, `delete_label_asset`) und steht damit auf jedem Gerät zur Wahl. Eine gewählte Schrift ersetzt die Schrift der Vorlage. Skripte, Event-Attribute und externe Links werden aus hochgeladenen SVGs entfernt.

### Drucken (tdb)

## SVG
### Demo

- Man kann die Daten ändern und das SVG wird 'live' aktualisiert. (die MHD noch nicht)

- Man kann über **Vorlage → Eigene…** eine eigene SVG-Template laden (.svg). Der QR-Code öffnet die Demo mit den eingegebenen Werten.

- Ein SVG-Template trennt Gestaltung und Daten. Die Demo ersetzt Text in Elementen mit den IDs entry-id, name, frozen-date, portions, category und mhd. Die Ausrichtung legt das SVG fest, zum Beispiel mit text-anchor="end" für rechtsbündigen Text. Die IDs können beliebige ids sein, die dem JSON-properties im Datenmodell entsprechen (im Grund können es beliebige ids sein).

- Das Design lässt sich mit einem SVG-Editor beliebig ändern und in der Größe anpassen. So könnte man einfach verschiedene Designs für unterschiedliche Rollen ausprobieren. (Ich habe noch nicht herausbekommen, wie man die installierten Rollen im Drucker identifiziert...)

<fk-label-demo></fk-label-demo>
<script src="../demo/qrcodegen.js" defer></script>
<script src="../demo/label-demo.js?v=keyboard-1" defer></script>

<a href="../demo/" target="_blank" rel="noopener">Demo in einem eigenen Tab öffnen</a>

### Vorlagen

Eine SVG-Vorlage legt Aussehen und Größe des Etiketts fest. Ein Python-Skript oder Home Assistant könnte die Vorlage mit Eintragsdaten befüllen und mit `resvg-py` in der benötigten PNG-Größe rendern. Derselbe Renderer würde Vorschau und Druckbild erzeugen; ein Browser wäre dafür nicht nötig. Vorlagen und Daten könnten auch über eine CLI übergeben werden.

Das PNG ließe sich speichern, im Browser drucken oder über `brother-ql` direkt an einen Brother-Drucker senden (andere Drucker müsste man noch untersuchen, aber es scheint mit Zebra, etc... genauso zu gehen). Für Etikettenbögen (z.B. Avery) müssten mehrere Etiketten zusätzlich auf einer PDF-Seite platziert werden. (Denkbar sind auch andere Druckwege, z.B. IPP -> CUPS würde ich auslassen, wg. Treibern).

Eigene Schriften, etwa von Google Fonts, könnten als lokale TTF- oder OTF-Dateien über `font_files` an `resvg-py` übergeben werden (es gehen auch eigene TTF oder OTF)

## Changes

> Aktuelles QR-Verhalten
> Der QR-Code auf gespeicherten FreezeKeeper-Etiketten enthält derzeit eine Webhook-URL, die in der Release-Version beim Öffnen sofort eine Entnahme bucht. Ich halte das für etwas unpraktisch und das sollte zumindest einstellbar sein. Im Beispiel oben öffnet der QR-Code die Demo mit den eingegebenen Werten.

Die geplante Trennung von interner ID und Etikettcode steht im experimentellen [Datenmodell](data-model.md).
