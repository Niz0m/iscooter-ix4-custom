"""Lit un btsnoop_hci.log Android et affiche le trafic ATT (écritures, notifications).

  python hci.py btsnoop_hci.log [--toutes]   (--toutes : garde aussi les notifs répétées)
"""
import struct, sys
from datetime import datetime, timedelta

EPOCH = datetime(1, 1, 1)  # btsnoop : microsecondes depuis l'an 0 (Android ajoute le décalage local)
ATT = {0x12: "WRITE_REQ", 0x52: "WRITE_CMD", 0x1B: "NOTIF", 0x1D: "INDIC", 0x0A: "READ_REQ",
       0x0B: "READ_RSP", 0x02: "MTU_REQ", 0x03: "MTU_RSP"}


def records(path):
    with open(path, "rb") as f:
        data = f.read()
    assert data[:8] == b"btsnoop\0", "pas un fichier btsnoop"
    i = 16
    while i + 24 <= len(data):
        _olen, ilen, flags, _drops, ts = struct.unpack(">IIIIq", data[i:i + 24])
        yield ts, flags, data[i + 24:i + 24 + ilen]
        i += 24 + ilen


def att_packets(path):
    """Rassemble les fragments ACL et rend (heure, sens, opcode, handle, valeur)."""
    partial = {}
    for ts, flags, pkt in records(path):
        if not pkt or pkt[0] != 0x02 or len(pkt) < 5:
            continue  # seulement les paquets ACL (H4 type 2)
        hf, _ln = struct.unpack("<HH", pkt[1:5])
        conn, pb, body = hf & 0x0FFF, (hf >> 12) & 3, pkt[5:]
        sens = "<-" if flags & 1 else "->"  # bit 0 : 1 = reçu par le téléphone
        k = (conn, sens)
        if pb == 1:  # suite d'un fragment
            if k not in partial:
                continue
            partial[k][1] += body
        else:
            partial[k] = [ts, body]
        t0, buf = partial[k]
        if len(buf) < 4:
            continue
        l2len, cid = struct.unpack("<HH", buf[:4])
        if len(buf) < 4 + l2len:
            continue  # attendre la suite
        del partial[k]
        if cid != 0x0004 or l2len < 1:
            continue  # pas de l'ATT
        att = buf[4:4 + l2len]
        op = att[0]
        handle = struct.unpack("<H", att[1:3])[0] if op in (0x12, 0x52, 0x1B, 0x1D, 0x0A) and len(att) >= 3 else None
        val = att[3:] if handle is not None else att[1:]
        yield EPOCH + timedelta(microseconds=t0), sens, op, handle, val


def main():
    path, toutes = sys.argv[1], "--toutes" in sys.argv
    vu = set()
    for t, sens, op, h, v in att_packets(path):
        if op == 0x1B and not toutes:
            if (h, v) in vu:
                continue
            vu.add((h, v))
        hs = f"h=0x{h:04x}" if h is not None else "      "
        print(f"{t:%H:%M:%S.%f}"[:-3], sens, f"{ATT.get(op, hex(op)):9}", hs, v.hex(" "))


def _selftest():
    # 1 notification ATT sur handle 0x0010, fragmentée en 2 paquets ACL
    att = bytes([0x1B, 0x10, 0x00]) + bytes.fromhex("1a a1 20")
    l2 = struct.pack("<HH", len(att), 4) + att
    ts = int((datetime(2026, 11, 30, 18, 49) - EPOCH).total_seconds() * 1e6)
    rec = lambda pb, part: (lambda p: struct.pack(">IIIIq", len(p), len(p), 1, 0, ts) + p)(
        bytes([2]) + struct.pack("<HH", 0x40 | (pb << 12), len(part)) + part)
    blob = b"btsnoop\0" + struct.pack(">II", 1, 1002) + rec(2, l2[:5]) + rec(1, l2[5:])
    import tempfile, os
    fd, p = tempfile.mkstemp(); os.write(fd, blob); os.close(fd)
    out = list(att_packets(p)); os.remove(p)
    assert out == [(datetime(2026, 11, 30, 18, 49), "<-", 0x1B, 0x10, bytes.fromhex("1a a1 20"))], out


if __name__ == "__main__":
    _selftest()
    if len(sys.argv) > 1:
        main()
    else:
        print("autotest OK")
