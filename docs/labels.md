# Etiketten und Drucken

## Etiketten 
### Speichern und drucken

FreezeKeeper speichert für jeden Eintrag ein PNG-Etikett und zeigt im Bestand eine anklickbare Vorschau. **Etikett öffnen** zeigt das gespeicherte Bild. Bei einem einzelnen Etikett enthält die Vorschau außerdem einen Direktlink, den ein anderer Rechner öffnen kann. Escape schließt die Vorschau.

| Aktion | Ergebnis |
| --- | --- |
| **Direkt drucken** | Sendet das Etikett an den eingerichteten (Brother-) Drucker. Ohne eingerichteten Drucker erscheint ein Hinweis. |
| **Drucken** | Öffnet den normalen Druckdialog des Browsers für das gespeicherte Etikett. Mehrere ausgewählte Etiketten werden auf getrennten Druckseiten vorbereitet. (nochnicht ideal) |
| **Etikett öffnen** | Öffnet die Vorschau des gespeicherten PNGs. |

Diese Aktionen sind über das Werkzeug-Symbol der Zeile, das Kontextmenü per Rechtsklick und die Fußleiste erreichbar.

Wenn sich ein Eintrag ändert, erhält das neu erzeugte Etikett eine neue URL. So zeigt der Browser kein veraltetes Bild aus seinem Zwischenspeicher. Vorhandene PNGs und bereits gedruckte Etiketten bleiben erhalten.

Lange Texte werden innerhalb der Felder auf dem gespeicherten Etikett abgeschnitten.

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
