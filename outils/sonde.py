"""Sonde BLE LECTURE SEULE pour l'iX4.

  python sonde.py              -> liste les appareils BLE proches (15 s)
  python sonde.py ADRESSE [s]  -> carte GATT + lectures + notifications pendant s secondes

N'écrit JAMAIS dans une caractéristique : seulement lecture et abonnement aux notifications
(l'abonnement écrit le descripteur standard 0x2902, sans effet sur la trottinette).
"""
import asyncio, sys, time
from bleak import BleakClient, BleakScanner


async def scan():
    found = await BleakScanner.discover(timeout=15.0, return_adv=True)
    for addr, (dev, adv) in sorted(found.items(), key=lambda kv: -kv[1][1].rssi):
        print(f"{addr}  rssi={adv.rssi:4d}  nom={adv.local_name or dev.name!r}  "
              f"services={adv.service_uuids}  fabricant={ {k: v.hex(' ') for k, v in adv.manufacturer_data.items()} }")


async def probe(addr, secs):
    t0 = time.time()
    last = {}  # dernière trame par (caractéristique, en-tête) : on n'affiche que les changements

    def cb(ch, data):
        d = bytes(data)
        key = (ch.uuid, d[:3])
        if last.get(key) == d:
            return
        last[key] = d
        txt = d.decode("ascii", "replace") if all(32 <= b < 127 for b in d) else ""
        print(f"[{time.time()-t0:6.2f}s] {ch.uuid[4:8]} {d.hex(' ')}  {txt}")

    async with BleakClient(addr, timeout=20.0) as c:
        notifs = [ch for s in c.services for ch in s.characteristics if "notify" in ch.properties or "indicate" in ch.properties]
        for ch in notifs:  # s'abonner d'abord : certaines trames n'arrivent qu'au début
            try:
                await c.start_notify(ch, cb)
            except Exception as e:
                print(f"abonnement {ch.uuid} refusé : {e}")
        for s in c.services:
            print(f"\nSERVICE {s.uuid}  ({s.description})")
            for ch in s.characteristics:
                val = ""
                if "read" in ch.properties:
                    try:
                        v = await c.read_gatt_char(ch)
                        val = f"= {v.hex(' ')}  {v.decode('ascii', 'replace')!r}"
                    except Exception as e:
                        val = f"(lecture refusée : {e})"
                print(f"  CHAR {ch.uuid}  {','.join(ch.properties)}  {val}")
        print(f"\n--- notifications pendant {secs} s ---")
        await asyncio.sleep(secs)


if __name__ == "__main__":
    if len(sys.argv) > 1:
        asyncio.run(probe(sys.argv[1], float(sys.argv[2]) if len(sys.argv) > 2 else 20))
    else:
        asyncio.run(scan())
