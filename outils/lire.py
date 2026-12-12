"""Envoie UNE fois les lectures 62 (bornes de vitesse) et 63 (éclairage), puis écoute.

  python lire.py FICHIER [secondes_écoute]

Seules ces deux trames peuvent partir : ce sont les octets exacts envoyés par l'app officielle
(captures/hci_att.txt, 18:49:29 et 18:49:38). Aucune écriture de réglage. La 61 (numéro de série) n'est pas lue.
"""
import asyncio, sys, time
from datetime import datetime
from bleak import BleakClient, BleakScanner

LECTURES = {  # nom -> trame exacte de l'app officielle (TYPE 01 = lecture, LEN 0)
    "62 bornes vitesse": bytes.fromhex("1aa16201 00d18e1ff1".replace(" ", "")),
    "63 eclairage": bytes.fromhex("1aa16301 00804e1ff1".replace(" ", "")),
}
NOTIFY, WRITE = "0000ff61-0000-1000-8000-00805f9b34fb", "0000ff62-0000-1000-8000-00805f9b34fb"


async def main(path, secs):
    out = open(path, "a", encoding="utf-8", buffering=1)
    t0 = time.monotonic()
    log = lambda s: (out.write(s + "\n"), print(s, flush=True))
    now = lambda: datetime.now().isoformat(timespec="milliseconds")
    dev = await BleakScanner.find_device_by_name("ix4", timeout=20.0)
    if not dev:
        log(f"# {now()} ix4 introuvable"); return
    async with BleakClient(dev, timeout=20.0) as c:
        log(f"# {now()} connecté")
        await c.start_notify(NOTIFY, lambda _ch, d: log(f"{now()}  {time.monotonic()-t0:8.3f}  <-  {bytes(d).hex(' ')}"))
        await asyncio.sleep(2)
        for nom, trame in LECTURES.items():
            log(f"{now()}  {time.monotonic()-t0:8.3f}  ->  {trame.hex(' ')}   # lecture {nom}")
            await c.write_gatt_char(WRITE, trame, response=False)
            await asyncio.sleep(2)
        await asyncio.sleep(secs)
    log(f"# {now()} fin")


if __name__ == "__main__":
    asyncio.run(main(sys.argv[1], float(sys.argv[2]) if len(sys.argv) > 2 else 4))
