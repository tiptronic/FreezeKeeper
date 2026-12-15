# Komponenten

### Gesamtbestand

In der Kopfzeile kann man einen neuen Eintrag anlegen (**+**), zur Entnahme wechseln (**↑**) oder die Einstellungen (**⚙**) öffnen. **Filter löschen** entfernt den Suchbegriff und alle Filter; ohne aktive Filter ist der Button deaktiviert. Eine bestehende Auswahl bleibt dabei erhalten.

### Liste

Jede Zeile steht für einen Eintrag. Die Spalte **Paket** zeigt mit `1/3` beispielsweise den ersten von drei gemeinsam erfassten Einträgen. Der Status zeigt die Tage bis zum frühesten oder spätesten MHD als Zahl; danach wird sie negativ und rot. Welches MHD gemeint ist, steht im Tooltip. Die Einheit steht in Kurzform, z. B. „TK-1 · S3“, der volle Name im Tooltip.

![1797088616861](image/inventory/1797088616861.png)

Ein Klick auf einen Spaltentitel sortiert die Liste; ein zweiter Klick kehrt die Reihenfolge um. Die Felder direkt unter den Titeln filtern die angezeigten Werte der jeweiligen Spalte. Beim MHD ist das das früheste Verbrauchsdatum. 

Über **Spalten** kann man nicht benötigte Spalten ausblenden. (Checkbox und Beschreibung bleiben immer sichtbar). Die Spaltenauswahl wird im Browser gespeichert. Ein Klick außerhalb des Menüs oder Escape schließt es.

![1797088716344](image/inventory/1797088716344.png)

**Eingefroren** ist das eingegebene Einfrierdatum. **Erstellt** zeigt, wann der Eintrag erfasst wurde; **Geändert** zeigt die letzte Bearbeitung und bis dahin einen Strich. Alle drei Daten sind über **Spalten** ein- und ausblendbar.

### Suchfeld

Ich persönlich würde ein Suchfeld (hier: **Beschreibung suchen…**) bevorzugen (oder zusätzlich anzeigen). Es bietet dieselbe Suche wie der Filter in der Spalte **Beschreibung**, ist m.E. benutzerfreundlicher und besser sichtbar. Der Spaltenfilter kann parallel benutzt werden.

### Auswahl und Fußleiste

Die Checkbox einer Zeile wählt einen Eintrag aus. Die Checkbox in der Kopfzeile wählt alle gerade sichtbaren Treffer aus oder hebt deren Auswahl wieder auf. Sie ist leer, zeigt einen Haken oder einen Strich, je nachdem, ob keiner, alle oder einige der sichtbaren Einträge ausgewählt sind.

Ausgewählte Einträge bleiben auch ausgewählt, wenn du den Suchbegriff oder einen Filter änderst. Die Fußleiste zeigt die Gesamtzahl und die Aktionen für **alle** ausgewählten Einträge, auch für gerade ausgeblendete. Mit **✕ Aufheben** löschst du die gesamte Auswahl.

## Einträge finden und auswählen

Gib zum Beispiel **Brötchen** in das Suchfeld ein. Die Liste zeigt sofort nur Einträge mit „Brötchen“ in der Beschreibung. Wähle die gewünschten Zeilen per Checkbox aus. Im Beispiel sind zwei von sechs Einträgen markiert; deshalb zeigt die Checkbox oben einen Strich.

![Gefilterter Bestand mit zwei von sechs ausgewählten Beispiel-Einträgen](images/inventory-selection.jpg)

## Einträge ändern

Das kleine Werkzeug-Symbol am Ende einer Zeile öffnet die Aktionen für diesen Eintrag, darunter **Bearbeiten**. Am Computer könnte man sie auch per Rechtsklick auf die Zeile anzeige (oder in einem Kontext-Menü). Escape schließt ein geöffnetes Menü oder die Etikettvorschau.

Sobald mindestens ein Eintrag ausgewählt ist, bietet die Fußleiste **Bearbeiten**, **Entnehmen**, **Direkt drucken**, **Drucken**, **Etikett öffnen** und **Aufheben** an. Bei **Entnehmen** bestätigst du die gesamte Auswahl, bevor sie aus dem Bestand entfernt wird. Die drei Etikettaktionen sind unter [Etiketten und Drucken](labels.md) beschrieben.

Man kann einen oder mehrere Einträge bearbeiten, indem man in der Fußleiste auf **Bearbeiten** klickt. Der Dialog zeigt, wie viele Einträge geändert werden, und die aktuellen Werte. Bei einem Eintrag sind alle Felder ausgefüllt. Bei mehreren Einträgen sind die Felder ausgefüllt, deren Wert bei allen gleich ist; Felder mit verschiedenen Werten zeigen **Unterschiedlich** und bleiben unverändert, solange sie leer bleiben. Gespeichert werden nur geänderte Felder.

> Bei einer Änderung der Kategorie oder des Einfrierdatums werden beide MHD-Daten neu berechnet. Die Eintrags-IDs und die Nummerierung `x/y` bleiben erhalten.

### Beispiel: Einträge in ein anderes Fach verschieben

1. Suche nach der Beschreibung, zum Beispiel **Brötchen**.
2. Wähle die Einträge aus, die du verschieben möchtest. Wenn alle sichtbaren Treffer betroffen sind, nutze die Checkbox in der Kopfzeile.
3. Wähle in der Fußleiste **Bearbeiten**.
4. Wähle unter **Gefriereinheit** das neue Fach und lasse die übrigen Felder leer.
5. Wähle **Änderungen speichern**.

![Mehrfachbearbeitung mit ausgewählter Gefriereinheit](images/bulk-edit.jpg)

FreezeKeeper prüft die gesamte Auswahl vor dem Speichern. Wenn ein Eintrag fehlt oder bereits entnommen wurde, wird keiner der ausgewählten Einträge geändert. Bei einem Fehler bleiben Eingaben und Auswahl im Dialog erhalten. **Abbrechen** oder Escape schließt ihn ohne Änderung.
