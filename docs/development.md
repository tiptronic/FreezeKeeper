# Entwicklung

## Etiketten und Vorschau

### Bitmap/PNG

Für jeden Eintrag wird ein PNG-Etikett gespeichert. Die Vorschau und der normale Druckdialog des Browsers verwenden dieses gespeicherte Bild. Nach einer Änderung des Eintrags entsteht ein neues Etikett mit einem neuen Link; ältere Etiketten bleiben erreichbar.

### Pillow

Pillow zeichnet das Etikett als Bild mit Rahmen, Text, Datumsfeldern und QR-Code; die Höhe des Bildes passt sich daran an. Für den Druck wird das Bild mit derselben Zeichenroutine erzeugt und anschließend in Druckerdaten umgewandelt.

### Vorschau in der Bestandsliste

Die Spalte **Etikett** zeigt eine kleine Vorschau des PNGs. Ein Klick öffnet das Etikett in voller Größe. Fehlt ein gespeichertes Etikett, erscheint an seiner Stelle ein Strich. Auf dem [Bestands-Screenshot](images/inventory-selection.jpg) sind die kleinen Vorschaubilder zu sehen.

![1797087995735](image/development/1797087995735.png)

## SVG

### Templates

Ein SVG-Template trennt Gestaltung und Daten. Die [Demo](labels.md#svg-etiketten-ausprobieren) ersetzt Text in Elementen mit den IDs `entry-id`, `name`, `frozen-date`, `portions`, `category` und `mhd`. Die Ausrichtung legt das SVG fest, zum Beispiel mit `text-anchor="end"` für rechtsbündigen Text.

#### Beispiele

[Normal](prototypes/label-normal.svg) · [Dunkel](prototypes/label-dark.svg) · [Klein](prototypes/label-small.svg)

## Bestandsansicht

### Suche, Spalten und Auswahl

Die Suche filtert beim Tippen nach der Beschreibung. Spaltenfilter und Sortierung wirken auf dieselbe Liste. Optionale Spalten lassen sich pro Benutzer ausblenden. Die Checkbox oben wählt nur die gerade sichtbaren Treffer aus oder ab. Die Fußleiste bezieht sich weiterhin auf alle *ausgewählten* Einträge, auch auf später ausgeblendete.

Jede Zeile zeigt ein Werkzeug-Icon, wo mehrere Aktionen auswählbar sind (könnte man auch in ein Kontext-Menü legen). 

![1797088116333](image/development/1797088116333.png)

Sind mehrere Einträge ausgewählt, erscheint diese Toolbar unten in der Fußzeile

![1797088212971](image/development/1797088212971.png)

(die Screenshots sind aus meiner Demo-Instanz)

### Aktionen und Mehrfachbearbeitung

Ein Werkzeug-Symbol am Zeilenende und ein Rechtsklick öffnen dieselben Aktionen.

- Für mehrere ausgewählte Einträge bietet die Fußleiste gemeinsames Bearbeiten an. Gemeinsame Werte sind vorbelegt, abweichende als **Unterschiedlich** leer; gesendet werden nur geänderte Felder.
- Bei einer neuen Kategorie oder einem neuen Einfrierdatum werden die MHD-Daten neu berechnet. Die [Anleitung mit Screenshots](inventory.md) zeigt den Ablauf.
