# Geräte und Bereiche

FreezeKeeper führt alles Eingelagerte in einer Instanz. Jedes Gefriergerät erscheint zusätzlich in Home Assistant als eigenes Gerät und gehört zu einem Bereich, z. B. „Küche“ oder „Keller“. Im Bereich sieht man, was dort eingelagert ist, und öffnet FreezeKeeper direkt mit diesem Gerät.

## Aufbau

| Ebene | In Home Assistant |
| --- | --- |
| FreezeKeeper | Gerät „FreezeKeeper“ mit dem Gesamtbestand. |
| Lagerort ohne übergeordneten Ort, z. B. „Keller TK-1“ | Eigenes Gerät, verbunden über FreezeKeeper. |
| Fach, z. B. „Korb 1“ | Kein eigenes Gerät; zählt zum Gerät darüber. |

```text
FreezeKeeper
├── Küche          Bereich: Küche
├── Küche OG       Bereich: Küche OG
├── Keller TK-1    Bereich: Keller
│   ├── Korb 1
│   └── Korb 2
└── Keller TK-2    Bereich: Keller
```

Neuer Lagerort: Das Gerät entsteht sofort. Umbenennen: Der Gerätename folgt, außer er wurde in Home Assistant geändert. Lagerort löschen: Gerät und Entitäten werden entfernt; ein Lagerort mit Einträgen wird erst gelöscht, wenn die Einträge verschoben sind, ein Gerät mit Fächern wird erst gelöscht, wenn seine Fächer gelöscht oder verschoben sind. Fächer haben genau eine Ebene: Ein Fach liegt immer direkt in einem Gerät.

## Bereiche

Der Bereich gehört zum Gerät und wird in Home Assistant gespeichert. Er lässt sich an zwei Stellen wählen:

- in FreezeKeeper beim Lagerort (Einstellungen → Lagerorte → **Bereich**),
- in Home Assistant am Gerät (Einstellungen → Geräte & Dienste → Geräte).

Beide zeigen denselben Wert. Etagen ordnet Home Assistant den Bereichen zu, z. B. „Küche OG“ zur Etage „Obergeschoss“.

## Entitäten

Jedes Gerät hat eine To-do-Liste und vier Sensoren. Die Entity-ID bildet Home Assistant aus Plattform, Gerätename und Entitätsname.

| Entität | Beispiel | Zustand |
| --- | --- | --- |
| To-do-Liste „FreezeKeeper“ | `todo.gefrierschrank_freezekeeper` | Anzahl offener Positionen; jede Position ist ein Eintrag mit Fälligkeit. Antippen öffnet die Liste. |
| Sensor „Nächstes Ablaufdatum“ | `sensor.gefrierschrank_nachstes_ablaufdatum` | Frühestes `best_before` im Gerät und seinen Fächern; Attribut `next` mit den nächsten fünf Einträgen. |
| Sensor „Anzahl“ | `sensor.gefrierschrank_anzahl` | Anzahl der eingelagerten Einträge; Attribute `ok`, `due_soon`, `overdue`, `location_id`. |
| Sensor „Bald fällig“ | `sensor.gefrierschrank_bald_fallig` | Anzahl mit `expiry_status` = `due_soon`. |
| Sensor „Überfällig“ | `sensor.gefrierschrank_uberfallig` | Anzahl mit `expiry_status` = `overdue`. |

Die Sensoren „Nächstes Ablaufdatum“, „Anzahl“, „Bald fällig“ und „Überfällig“ sind Diagnose-Entitäten: In der Bereichsansicht steht pro Gerät nur die To-do-Liste „FreezeKeeper“. Die Sensoren stehen auf der Geräteseite unter **Diagnose** und in Automationen zur Verfügung, die Zähler ohne Langzeitstatistik. Das Datum zeigt Home Assistant im Format des Benutzerprofils (Profil → **Datumsformat**).

Das Gerät „FreezeKeeper“ hat dieselben Entitäten für den Gesamtbestand: `todo.freezekeeper`, `sensor.freezekeeper_nachstes_ablaufdatum`, `sensor.freezekeeper` (Anzahl), `sensor.freezekeeper_bald_fallig` und `sensor.freezekeeper_uberfallig`.

Einträge sind Positionen der To-do-Liste, keine eigenen Entitäten. Einfrieren und Entnehmen ändern so nur Positionen und Zahlen, die Zahl der Entitäten bleibt gleich.

### Nächstes Ablaufdatum

```yaml
entity_id: sensor.gefrierschrank_nachstes_ablaufdatum
state: "2026-12-04"
attributes:
  device_class: date
  friendly_name: Gefrierschrank Nächstes Ablaufdatum
  next:
    - code: 1
      description: Quiche
      place: Schublade 3
      due_soon: "2026-12-04"
      best_before: "2026-12-04"
      expiry_status: overdue
    - code: 20
      description: Schlemmer-Filet à la Bordelaise (Iglo)
      place: Schublade 2
      due_soon: "2027-01-11"
      best_before: "2027-02-10"
      expiry_status: ok
```

### Anzahl

```yaml
entity_id: sensor.gefrierschrank_anzahl
state: "27"
attributes:
  unit_of_measurement: Einträge
  friendly_name: Gefrierschrank Anzahl
  ok: 26
  due_soon: 0
  overdue: 1
  location_id: gefrierschrank
```

### To-do-Positionen

Eine To-do-Liste ist in Home Assistant eine Entität mit einzelnen Positionen, jede mit Titel, Beschreibung, Fälligkeit und Haken, wie eine Einkaufsliste. Home Assistant zeigt sie in der Seitenleiste unter **To-do-Listen**, in der Bereichsansicht und als Karte „To-do-Liste“ im Dashboard; Sprachassistenten können sie vorlesen.

Bei FreezeKeeper ist jeder eingelagerte Eintrag eines Geräts eine Position in dessen Liste. Einfrieren fügt eine Position hinzu, Abhaken entnimmt den Eintrag.

| Feld der Position | Inhalt | Beispiel |
| --- | --- | --- |
| Titel | Beschreibung, Menge und Einheit | „Rahmspinat (Iglo) · 2 Portionen“ |
| Beschreibung | Code und Fach | „Code 1234 · Korb 1“ |
| Fälligkeit | `dates.due_soon` | `2027-03-01` |
| Status | Offen: eingelagert. Erledigt: entnommen. | `needs_action` |

```yaml
action: todo.get_items
target:
  entity_id: todo.gefrierschrank_freezekeeper
```

```yaml
todo.gefrierschrank_freezekeeper:
  items:
    - summary: Rahmspinat (Iglo) · 2 Portionen
      description: Code 1234 · Korb 1
      due: "2027-03-01"
      status: needs_action
    - summary: Hühnersuppe · 1 Glas
      description: Code 1240 · Korb 2
      due: "2026-12-20"
      status: needs_action
```

Abhaken entnimmt den Eintrag, wie **↑** in FreezeKeeper; er verschwindet aus der Liste.

### Beispiele

Benachrichtigen, wenn im Keller etwas überfällig ist:

```yaml
triggers:
  - trigger: numeric_state
    entity_id:
      - sensor.gefrierschrank_uberfallig
      - sensor.kuhl_gefrier_kombi_uberfallig
    above: 0
actions:
  - action: notify.notify
    data:
      message: "Im Keller ist etwas überfällig."
```

Karte im Bereich „Keller“:

```yaml
type: entities
title: Keller
entities:
  - sensor.gefrierschrank_nachstes_ablaufdatum
  - todo.gefrierschrank_freezekeeper
  - sensor.kuhl_gefrier_kombi_nachstes_ablaufdatum
  - todo.kuhl_gefrier_kombi_freezekeeper
```

Da die Entitäten zum Gerät gehören, erscheinen sie in der Bereichsansicht von Home Assistant und in Automationen nach Bereich.

## Direkt öffnen

| Weg | Ergebnis |
| --- | --- |
| Geräteseite → **Besuchen** | Öffnet FreezeKeeper mit dem Schnellfilter für dieses Gerät. |
| Adresse `/freezekeeper?location=gefrierschrank` | Bestand eines Geräts. |
| Adresse `/freezekeeper?area=keller` | Bestand aller Geräte im Bereich, z. B. Gefrierschrank und Kühl-Gefrier-Kombi. |
| Karte „FreezeKeeper“ | Siehe unten. |

Die Schnellfilter in FreezeKeeper sind nach Bereich gruppiert. Neue Einträge übernehmen den gefilterten Lagerort als Vorgabe.

## Karte

Die Bereichsansicht von Home Assistant zeigt Kacheln, die beim Antippen einen Verlauf öffnen. Für den Überblick gibt es deshalb die Gerätekarte und das Dashboard **Gefriergut** in der Seitenleiste, mit einer Karte je Gerät (Übersicht, Keller, Küche).

| Teil | Inhalt |
| --- | --- |
| Kopfzeile | Symbol, Name und Bereich des Geräts. **⋯** blendet Zähler, „Nächstes fällig“ und Schubladen ein oder aus; die Wahl gilt je Karte in diesem Browser. |
| Zähler | Eingelagert, bald fällig, überfällig. |
| Kacheln | Temperatur (wenn `temperature` gesetzt ist) und der nächste fällige Eintrag. |
| Schubladen | Ein Feld je Fach mit Anzahl und Ampel; antippen filtert die Liste auf dieses Fach. |
| Liste | „Bald fällig“ zeigt die nächsten 5 Einträge nach Fälligkeit, „Alle“ den ganzen Bestand, gruppiert wie in FreezeKeeper. Antippen öffnet Bearbeiten und Entnehmen direkt in der Karte, Checkboxen wählen mehrere Einträge. |
| Aktionen | **Scannen** (Kamera oder Code eintippen), **Hinzufügen** und **⋮** (FreezeKeeper öffnen). |

```yaml
type: custom:freezekeeper-device-card
location: gefrierschrank                 # Pflicht: Gerät
temperature: sensor.gefrierschrank_temp  # optional
show: 5                                  # Zeilen bei „Bald fällig“, mindestens 5
show_chips: false                        # optional: Zähler anfangs ausblenden (ebenso show_next, show_drawers)
```

## Datenformat

Keine Änderung nötig

| Feld | Bedeutung |
| --- | --- |
| `locations[].id` | Kennung des Geräts in Home Assistant. |
| `locations[].parent_id` | Leer: Gerät. Gesetzt: Fach in diesem Gerät. |
| `locations[].names`, `short_name` | Gerätename und Kurzname für die Schnellfilter. |

