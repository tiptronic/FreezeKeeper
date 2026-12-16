# UI

Damit nicht alles in einem einzigen Fenster dargestellt wird, sondern das UI besser strukturiert ist, halte ich es für sinnvoll, das UI in mehrere Seiten aufzuteilen.

So liesse sich der Bestand und die Zuordnungen (oder Etiketten) am Computer oder Smartphone bedienen. Auf Touch-Geräten sind Buttons, Checkboxen und Eingabefelder größer.

Farben und Schrift kommen aus Home Assistant: helles oder dunkles Theme wie in der HA-App, auch eigene Themes. Ein Wechsel des Themes greift sofort.

![1797171590818](image/ui/1797171590818.png)
![1797170930378](image/ui/1797170930378.png)
![1797160321562](image/ui/1797160321562.png)


## Liste, Kacheln und Galerie

![1797169536756](image/ui/1797169536756.png)

| Symbol | Wirkung |
| --- | --- |
| **＋** | Neu einfrieren. |
| **↑** | Entnehmen. |
| **⚙** | Einstellungen. |
| **▦** | Wechselt zu Kacheln (sichtbar in der Liste). |
| **⊞** | Wechselt zur Galerie (sichtbar bei Kacheln). |
| **☰** | Wechselt zur Liste (sichtbar in der Galerie). |
| **Spalten** | Spalten der Liste ein- und ausblenden. |
| **Filter löschen** | Hebt Suche, Schnell- und Spaltenfilter auf. |

Der Ansichts-Button schaltet weiter: Liste → Kacheln → Galerie → Liste. Er zeigt das Symbol der nächsten Ansicht. Die zuletzt gewählte Ansicht bleibt gespeichert. Ohne gespeicherte Wahl startet das iPhone mit Kacheln, größere Bildschirme mit der Liste.

| Ansicht | Eigenschaften |
| --- | --- |
| Liste | Tabelle mit Spalten, Sortierung per Spaltentitel, Spaltenfilter; Spalten über **Spalten** wählbar. Ohne Etikettbild; das Etikett zeigt die Detailseite. Lange Beschreibungen werden einzeilig mit „…“ gekürzt, der volle Text steht im Tooltip und auf der Detailseite. Status nur als Zahl in der Statusfarbe, Einheit in Kurzform wie auf den Kacheln. |
| Liste, schmales Fenster (iPhone) | Liste wie unter iOS, jede Zeile als Karte: Beschreibung, darunter grau Einheit und Paket (bei Paketgruppen „TK-1 • S2 | 3 Packungen“), rechts die Tageszahl und **›**. Sortierung über Auswahlfeld und **▲/▼**, ohne **Spalten**. Runde Checkboxen links. |
| Kacheln | Eine Kachel je Eintrag, alle gleich hoch; auf dem iPhone eine Spalte, auf dem iPad zwei oder mehr. Sortierung über Auswahlfeld und **▲/▼**. |
| Galerie | Nur Etikettbild und Beschreibung, wie die Symbolansicht im Finder; auf dem iPhone drei je Zeile. Ohne Etikett steht die ID im Bild. Sortierung, Checkboxen und Detailseite wie bei den Kacheln. |

![1797158834944](image/ui/1797158834944.png)

> Standardmäßig sichtbare Spalten: ID, Beschreibung, Kategorie, Status, Einheit. Die Spalte **Paket** (`1/6`, `2/6` …) lässt sich über **Spalten** einblenden.

### Kachel

Eine Kachel zeigt Etikettbild, Beschreibung (höchstens zwei Zeilen), `1/3` und ID, ❄ mit Einfrierdatum, den Lagerort (Kurzname, sonst Name; bei Fächern mit Gerät, z. B. „TK-1 · S3“) und rechts einen Ring.

Der Ring zeigt die Tage bis zum MHD als Zahl. Grün füllt sich der Ring nach der verbleibenden Haltbarkeit; ist das MHD überschritten, wird er rot und die Zahl negativ.

## Menü **…**

Rechts über Liste, Kacheln und Galerie. Checkboxen und **Alle** sind immer sichtbar; Antippen einer Zeile oder Kachel öffnet die Details. Das Werkzeug ist ausgeblendet, bis es hier eingeschaltet wird.

| Eintrag | Wirkung |
| --- | --- |
| Werkzeug | Zeigt das Werkzeug-Symbol, in der Liste als letzte Spalte, bei Kacheln statt des Rings; es öffnet die Aktionen in Zeile oder Kachel. In der Galerie nicht vorhanden. |
| Listenansicht | Nur in der Liste im schmalen Fenster: durchgehende Zeilen statt abgerundeter Karten (Standard). Die Wahl wird pro Gerät gespeichert. |

## Pakete

In der Liste stehen Pakete, die zusammen eingefroren wurden (`1/6` … `6/6`), in einer Zeile: ID-Spalte „6 Pakete“, Status des Pakets, das als nächstes abläuft, Einheit oder „2 Orte“. Fehlen Pakete durch Entnahme oder Filter, zählt die Zeile nur die übrigen; ein einzelnes Paket steht als normale Zeile.

| Gerät | Antippen der Paketzeile |
| --- | --- |
| iPhone | Öffnet die Pakete als eigene Ebene mit **‹ Zurück**; ein Paket öffnet die Detailseite. |
| iPad, Computer | Klappt die Pakete eingerückt unter der Zeile auf; der Pfeil **›** dreht sich nach unten. |

Die Checkbox der Paketzeile markiert alle ihre Pakete. Die Scroll-Position bleibt beim Zurückgehen auf jeder Ebene erhalten.

## Details

![1797159032983](image/ui/1797159032983.png)

Antippen einer Zeile oder Kachel öffnet die Detailseite, wie bei iOS von rechts hereingeschoben. Sie zeigt alle Felder, das Etikett und die Aktionen **Bearbeiten**, **Entnehmen**, **Direkt drucken**, **Drucken** und **Etikett öffnen**.

| Fenster | Aktionen |
|---|---|
| iPhone | **Bearbeiten** oben rechts. Unten eine feste Leiste mit **Entnehmen** und Drucker-Symbol; das Symbol öffnet ein Aktionsblatt mit **Direkt drucken**, **Drucken…**, **Etikett öffnen** und **Abbrechen**. |
| iPad, Computer | Buttonleiste unter dem Titel. |

**Entnehmen** öffnet die Bestätigung, von rechts hereingeschoben. **Abbrechen** schiebt sie wieder hinaus, zurück an die vorige Stelle.

## Wischen

Im schmalen Fenster löst Wischen nach links über mehr als die halbe Zeilenbreite **Entnehmen** aus; kürzer gewischt springt die Zeile zurück. Nicht im Modus **Werkzeug**.

| Zeile | Wirkung |
|---|---|
| Einzelner Eintrag, Paket auf der Paket-Ebene | Öffnet die Entnahme-Bestätigung. |
| Paketgruppe | Fragt, wie viele Packungen (− / +); entnimmt die zuerst ablaufenden. |

Zurück geht es über **‹ Zurück**, die Zurück-Geste von Browser oder Home Assistant, Wischen vom linken Rand oder Escape.

## Schnellfilter

![1797160220506](image/ui/1797160220506.png)

Neben dem Suchfeld, von links nach rechts:

| Button | Zeigt |
| --- | --- |
| **Alle** | Alle Einträge. |
| Bereich, z. B. **Keller**, **Küche** | Die Einträge aller Geräte in diesem Bereich; danach stehen nur noch die Geräte dieses Bereichs. |
| Gerät, z. B. **TK-1** | Die Einträge im Gerät und in seinen Fächern; danach folgen die Fächer des Geräts. |
| Fach, z. B. **S3** | Nur die Einträge in diesem Fach. |

Geräte und Fächer zeigen den Kurznamen, sonst den Namen; der volle Name steht im Tooltip. Der Filter wirkt zusammen mit Suche und Spaltenfiltern; **Filter löschen** oder **Alle** heben ihn auf. Ein neuer Eintrag übernimmt das gefilterte Gerät oder Fach als Lagerort. (Das ist nicht ideal, vor allem wenn man mehrere TK-Geräte oder welche mit vielen Schubladen hat)

Die Adresse `/freezekeeper?location=gefrierschrank` öffnet FreezeKeeper mit dem Filter für ein Gerät, `/freezekeeper?area=keller` mit dem Filter für einen Bereich. **Besuchen** auf der Geräteseite in Home Assistant nutzt diese Adresse.

## Lagerorte

Einstellungen → **Lagerorte** listet die Geräte, darunter eingerückt ihre Fächer, jeweils mit Kurzname und Bereich.

| Feld | Bedeutung |
| --- | --- |
| Name | z. B. „Gefrierschrank“ oder „Schublade 3“. |
| Kurzname | Für Schnellfilter und Kacheln, z. B. „TK-1“ oder „S3“. |
| Gehört zu | **– eigenes Gerät –** oder das Gerät, in dem das Fach liegt. Ein Gerät mit Fächern bleibt ein Gerät. |
| Bereich | Nur bei Geräten: Bereich in Home Assistant, z. B. „Keller“. Derselbe Wert wie am Gerät in Home Assistant. |

Der Kurzname wird beim Anlegen eines Geräte zunächst berechnet - kann aber händisch geändert werden.
Beim Bearbeiten eines Lagerorts steht, wie viele Einträge dort liegen. **Alle verschieben** bringt sie gesammelt in einen anderen Lagerort oder ein anderes Fach, z. B. von „Gefrierschrank › Schublade 3“ nach „Kühl-Gefrier-Kombi › Schublade 1“. Code und Etikett bleiben gleich.

Gelöscht wird ein Lagerort nur, wenn er leer ist: Liegen noch Einträge darin, öffnet **✕** den Lagerort mit dem Hinweis „In „Schublade 3“ liegen noch 4 Einträge“ und der Auswahl zum Verschieben. Ein Gerät mit Fächern lässt sich erst löschen, wenn seine Fächer gelöscht oder einem anderen Gerät zugeordnet sind.

## Teilentnahme

Wird nur ein Teil entnommen, z. B. 7 von 15 Fischstäbchen, setzt man im Eintrag über **Bearbeiten** die Portionen herab, hier auf 8. Code und Etikett bleiben gültig. Ist das letzte Stück entnommen, wird der Eintrag mit **Entnehmen** abgeschlossen.

## Checkboxen

![1797160258298](image/ui/1797160258298.png)

Wie in Home Assistant: leer ein umrandetes Quadrat, ausgewählt gefüllt mit Haken, teilweise ausgewählt mit Strich. Die Farben kommen aus dem Home-Assistant-Theme.

## Etikettbilder

Kacheln und Galerie laden ein kleines Vorschaubild (240 px), Detailseite und Druck das volle Etikett. Zu jedem Etikett liegt das Vorschaubild unter gleichem Namen in `config/freezekeeper_labels/thumbs/`; fehlt es, wird es beim Laden des Bestands erzeugt. Bilder laden erst, wenn sie ins Bild scrollen.
