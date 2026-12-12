"""Capture BLE LECTURE SEULE de l'iX4 : enregistre TOUTES les notifications, horodatées.

  python capture.py FICHIER [ADRESSE] [durée_s]

- Cherche l'appareil nommé « ix4 » si ADRESSE est absente.
- S'abonne aux notifications (écrit seulement le descripteur standard 0x2902) ; n'envoie AUCUNE commande
  (pas même le battement de cœur 0x10).
- Reconnexion automatique si le lien tombe. Chaque ligne est écrite tout de suite (flush).
- S'arrête après durée_s (défaut 3600) ou si un fichier FICHIER.stop apparaît.

Format : heure_locale_iso  t_s  uuid  octets_hex       (lignes « # » = événements)
"""
import asyncio, os, sys, time
from datetime import datetime
from bleak import BleakClient, BleakScanner


def now():
    return datetime.now().isoformat(timespec="milliseconds")


async def main(path, addr, secs):
    t0 = time.monotonic()
    out = open(path, "a", encoding="utf-8", buffering=1)
    stop = path + ".stop"

    def log(line):
        out.write(line + "\n")
        print(line, flush=True)

    def done():
        return os.path.exists(stop) or time.monotonic() - t0 > secs

    log(f"# début {now()}  durée max {secs} s  (lecture seule)")
    while not done():
        try:
            if not addr:
                dev = await BleakScanner.find_device_by_name("ix4", timeout=10.0)
                if not dev:
                    log(f"# {now()} ix4 introuvable, nouvel essai")
                    continue
                addr = dev.address
            lost = asyncio.Event()
            async with BleakClient(addr, timeout=20.0, disconnected_callback=lambda _c: lost.set()) as c:
                log(f"# {now()} connecté")

                def cb(ch, data):
                    log(f"{now()}  {time.monotonic() - t0:9.3f}  {ch.uuid[4:8]}  {bytes(data).hex(' ')}")

                for s in c.services:
                    for ch in s.characteristics:
                        if s.uuid[4:8] == "ff60" and ("notify" in ch.properties or "indicate" in ch.properties):
                            try:  # ff61 ; les caractéristiques système (Service Changed) sont refusées par Windows
                                await c.start_notify(ch, cb)
                                log(f"# abonné {ch.uuid[4:8]} (service {s.uuid[4:8]})")
                            except Exception as e:
                                log(f"# abonnement {ch.uuid[4:8]} refusé : {e}")
                while not done() and not lost.is_set():
                    await asyncio.sleep(0.5)
                if lost.is_set():
                    log(f"# {now()} lien perdu")
        except Exception as e:
            log(f"# {now()} erreur : {type(e).__name__}: {e}")
            await asyncio.sleep(2)
    log(f"# fin {now()}")
    out.close()


if __name__ == "__main__":
    a = sys.argv[1:]
    asyncio.run(main(a[0], a[1] if len(a) > 1 and ":" in a[1] else None,
                     float(a[-1]) if len(a) > 1 and ":" not in a[-1] else 3600))
