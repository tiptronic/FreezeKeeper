# Barcode-Abfrage

Beim Anlegen eines Eintrags kann die Produktnummer (GTIN, auch EAN) per Barcode gescannt oder eingetippt werden. FreezeKeeper fragt das Produkt bei Open Food Facts ab und füllt passende Felder vor, z. B. den Namen „Rahmspinat (Iglo)“. Open Food Facts ist kostenlos und braucht keinen API-Key.

### Ablauf

1. Neuen Eintrag anlegen, z. B. Pizza.
2. Barcode scannen oder EAN-Nummer eintippen.
3. Gefunden: passende Felder werden ausgefüllt. Nicht gefunden: eigene Werte eintragen, z. B. den Namen.
4. Speichern. Die GTIN wird in beiden Fällen mit dem Eintrag gespeichert.
5. Nachträglich auffüllen: Eintrag aufrufen - und dann wie 2-4.

Gesucht wird zuerst im letzten eigenen Eintrag mit dieser GTIN, dann bei Open Food Facts. Eigene Werte werden so beim nächsten Scan wiederverwendet, auch ohne Verbindung.

### Scannen

| Weg | Eigenschaften |
| --- | --- |
| Hand-Scanner (USB/Bluetooth) | Tippt den Barcode wie eine Tastatur ins Feld. |
| Kamera | Im Browser oder in der Home-Assistant-App; nur über HTTPS. |

## Daten

| Feld | Bedeutung |
| --- | --- |
| `gtin?` | Am Eintrag: Produktnummer (EAN-13, EAN-8, UPC) als Text, z. B. `"4008400404127"`; in der Oberfläche „EAN / Barcode“. |

## Tests

Drei eigenständige Skripte, um die Abfrage ohne FreezeKeeper zu testen. Alle drei fragen dieselbe GTIN ab und geben `Name (Marke)` oder „Nicht gefunden“ aus. Vor dem Test den Kontakt im User-Agent ersetzen.

### Python (requests)

Eigenständiges Skript für den Rechner.

```bash
pip install requests
python3 barcode_lookup.py 4008400404127
```

```python
"""barcode_lookup.py – Produktname zu einer GTIN (Open Food Facts)."""
import sys

import requests

API = "https://world.openfoodfacts.org/api/v2/product/{code}.json"
HEADERS = {"User-Agent": "FreezeKeeper/0.3.8 (kontakt@example.org)"}
FIELDS = "product_name,product_name_de,brands"


def lookup(code: str) -> str | None:
    response = requests.get(
        API.format(code=code),
        headers=HEADERS,
        params={"fields": FIELDS},
        timeout=10,
    )
    data = response.json()
    if data.get("status") != 1:
        return None
    product = data.get("product", {})
    name = product.get("product_name_de") or product.get("product_name")
    if not name:
        return None
    brand = (product.get("brands") or "").split(",")[0].strip()
    return f"{name} ({brand})" if brand else name


if __name__ == "__main__":
    code = sys.argv[1] if len(sys.argv) > 1 else "4008400404127"
    print(lookup(code) or "Nicht gefunden")
```

### Python (aiohttp, wie in Home Assistant)

Asynchrone Variante, wie sie in Home Assistant läuft.

```bash
pip install aiohttp
python3 barcode_lookup_async.py 4008400404127
```

```python
"""barcode_lookup_async.py – asynchrone Variante für Home Assistant."""
import asyncio
import sys

import aiohttp

API = "https://world.openfoodfacts.org/api/v2/product/{code}.json"
HEADERS = {"User-Agent": "FreezeKeeper/0.3.8 (kontakt@example.org)"}
FIELDS = "product_name,product_name_de,brands"


async def lookup(session: aiohttp.ClientSession, code: str) -> str | None:
    async with session.get(
        API.format(code=code),
        headers=HEADERS,
        params={"fields": FIELDS},
        timeout=aiohttp.ClientTimeout(total=10),
    ) as response:
        data = await response.json(content_type=None)
    if data.get("status") != 1:
        return None
    product = data.get("product", {})
    name = product.get("product_name_de") or product.get("product_name")
    if not name:
        return None
    brand = (product.get("brands") or "").split(",")[0].strip()
    return f"{name} ({brand})" if brand else name


async def main() -> None:
    code = sys.argv[1] if len(sys.argv) > 1 else "4008400404127"
    async with aiohttp.ClientSession() as session:
        print(await lookup(session, code) or "Nicht gefunden")


if __name__ == "__main__":
    asyncio.run(main())
```

### JavaScript (Node.js ab 18)

`fetch` ist eingebaut, keine Pakete nötig.

```bash
node barcode-lookup.mjs 4008400404127
```

```javascript
// barcode-lookup.mjs – Produktname zu einer GTIN (Open Food Facts)
const API = "https://world.openfoodfacts.org/api/v2/product/";
const HEADERS = { "User-Agent": "FreezeKeeper/0.3.8 (kontakt@example.org)" };
const FIELDS = "product_name,product_name_de,brands";

export async function lookup(code) {
  const url = `${API}${encodeURIComponent(code)}.json?fields=${FIELDS}`;
  const response = await fetch(url, {
    headers: HEADERS,
    signal: AbortSignal.timeout(10_000),
  });
  const data = await response.json();
  if (data.status !== 1) return null;
  const product = data.product ?? {};
  const name = product.product_name_de || product.product_name;
  if (!name) return null;
  const brand = (product.brands ?? "").split(",")[0].trim();
  return brand ? `${name} (${brand})` : name;
}

const code = process.argv[2] ?? "4008400404127";
console.log((await lookup(code)) ?? "Nicht gefunden");
```
