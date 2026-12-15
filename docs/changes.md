# Experimente

## Bereits im Fork

| Bereich | Verbesserung | Anleitung |
| --- | --- | --- |
| Gespeicherte Etiketten | Einträge können ohne Drucker gespeichert werden. Jeder hat ein dauerhaftes PNG, eine Vorschau im Bestand und einen lokalen Direktlink. Langer Text im Kategoriefeld wird abgeschnitten. | [Etiketten](labels.md) |
| Drucken | Der direkte Brother-Druck bleibt sichtbar und zeigt ohne eingerichteten Drucker einen Hinweis. Für den normalen Ausdruck wird der Druckdialog des Browsers geöffnet; ausgewählte Etiketten können gemeinsam gedruckt werden. | [Etiketten](labels.md) |
| Bestand | Die Suche nach Beschreibung gibt es bereits als Spaltenfilter. Das zusätzliche Suchfeld im Fork ist ein Vorschlag, diese Funktion deutlicher anzubieten. | [Bestand](inventory.md) |
| Spalten | Optionale Spalten werden für den jeweiligen Home-Assistant-Benutzer gespeichert. Checkbox und Beschreibung bleiben sichtbar. Das Spaltenmenü schließt sich bei einem Klick außerhalb oder mit Escape. | [Bestand](inventory.md) |
| Auswahl | Die Checkbox in der Kopfzeile wählt nur sichtbare, gefilterte Zeilen aus. Sie zeigt an, ob keiner, einige oder alle ausgewählt sind. Die Aktionen in der Fußleiste gelten für alle ausgewählten Einträge. | [Bestand](inventory.md) |
| Aktionen | Ein kleines einfarbiges Werkzeug-Symbol und ein Kontextmenü per Rechtsklick bieten dieselben Zeilenaktionen. Escape schließt Menüs und Etikettvorschau. | [Bestand](inventory.md) |
| Bearbeitung | Ausgewählte Einträge können gemeinsam bearbeitet werden. Ungültige Auswahlen werden vollständig abgelehnt. Änderungen an Kategorie oder Einfrierdatum berechnen das MHD neu; aktualisierte Etiketten erhalten eine neue URL. | [Bestand](inventory.md) |


## ToDos
- Fluid/Responsive Card-Layout, damit das auch auf dem SmartPhone cool und praktisch aussieht


## Offene Entscheidungen

- Entscheiden, ob sowohl die Werkzeug-Aktionen in der Zeile als auch das Kontextmenü bleiben sollen.
- Den QR-Code mit sofortiger Entnahme durch eine Eintragsseite mit Bestätigung ersetzen; dabei das Verhalten bereits gedruckter Etiketten klären.
- Entscheiden, ob SVG-Vorlagen und eigene Schriften Teil der Etiketterzeugung werden sollen. Derzeit sind sie nur ein Prototyp.
- Entscheiden, wann ältere PNG-Versionen entfernt werden dürfen, ohne gespeicherte Direktlinks zu beschädigen.
