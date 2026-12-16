# Etiketten auf Vorrat

Etiketten mit Code können gedruckt werden, bevor es einen Eintrag dazu gibt. Beim ersten Scan eines solchen Codes entsteht der Eintrag.

## Ablauf

1. Der Benutzer startet **Etiketten auf Vorrat drucken**, z. B. für 20 Etiketten.
2. FreezeKeeper vergibt die Nummern `code_sequence + 1` bis `code_sequence + 20` und erhöht `code_sequence` sofort um 20.
3. Die Etiketten werden ohne Eintragsdaten erzeugt, nur mit Code und QR-Code.
4. Ausgabe an den Etikettendrucker oder als Datei zum Drucken im Browser.
5. Später wird ein Etikett gescannt. Der QR-Code öffnet FreezeKeeper mit dem Code, z. B. `?code=000143` oder `?code=<UUID>`. (Ersteres dürfte einfacher sein und den QR-Code kleiner halten)

## Scannen (Code erkannt)

| Code | Ergebnis |
| --- | --- |
| Einem Eintrag zugeordnet | Der Eintrag wird angezeigt (und die Entnahme mit OK bestätigt werden. Das erlaubt auch einfach die Anzeige das Datensatzes). (Im Moment wird automatisch entnommen|
| Höchstens `code_sequence` und keinem Eintrag zugeordnet | Das Formular „Neuer Eintrag“ öffnet sich mit diesem Code. |
| Größer als `code_sequence` oder fremdes Format | Meldung „Unbekannter Code“. |

## Aktion `freezekeeper.print_codes`

```yaml
action: freezekeeper.print_codes
data:
  count: 20
```

| Parameter | Beschreibung |
| --- | --- |
| `count` | Anzahl der Codes (1 bis 1000). |
| `first?` | Gleich dem nächsten freien Code: diese Codes jetzt vergeben (schlägt fehl, wenn inzwischen andere vergeben wurden). Kleiner: Nachdruck bereits vergebener Codes, `code_sequence` bleibt unverändert. |
| `output?` | Zurzeit nur `sheet` (Standard): Das Panel setzt die Codes auf einen [Etikettenbogen](labels.md#etikettenbogen). Der Direktdruck auf den Brother folgt. |

Rückgabe:

```json
{ "first": "000143", "last": "000162", "codes": [143, 144, "…", 162] }
```

Im Panel werden die Codes erst vergeben, wenn nach dem Druck die Frage „Wurden die Etiketten gedruckt?“ mit OK bestätigt wird. Bei Abbrechen bleiben sie frei.

Der QR-Code auf diesen Etiketten enthält `https://<home-assistant>/freezekeeper?code=143`. Mit der Handykamera gescannt öffnet er das FreezeKeeper-Panel und zeigt das Ergebnis wie ein Scan in der App: freier Code → „Neuer Eintrag“, vergebener Code → Eintrag mit „Entnehmen“.

## Auslösen

Die Aktion lässt sich überall aufrufen, wo Home Assistant Aktionen anbietet:

- Schaltfläche im FreezeKeeper-Panel
- Schaltfläche im Dashboard
- Skript oder Automatisierung
- **Entwicklerwerkzeuge → Aktionen**

## Kommandozeile

Voraussetzung: ein langlebiges Zugriffstoken über die REST-API von Home Assistant; `?return_response` liefert die gedruckten Nummern zurück:

```sh
curl -X POST \
  -H "Authorization: Bearer $HA_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"count": 20, "output": "printer"}' \
  "http://homeassistant.local:8123/api/services/freezekeeper/print_codes?return_response"
```

Mit [hass-cli](https://github.com/home-assistant-ecosystem/home-assistant-cli) nach Setzen von `HASS_SERVER` und `HASS_TOKEN`:

```sh
hass-cli service call freezekeeper.print_codes --arguments count=20,output=printer
```

## Daten

Es gibt keine Liste reservierter Codes. `code_sequence` in `settings` genügt:

- Ein Code gehört zu FreezeKeeper, wenn er höchstens `code_sequence` ist.
- Er ist frei, wenn kein Eintrag ihn in `codes[]` führt.
- Überlegung: Nummern aus einem fehlgeschlagenen Druck bleiben ungenutzt und werden nicht erneut vergeben.

Das Datenformat steht im [Datenmodell](data-model.md).
