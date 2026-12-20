"""Generate PWA PNG icons with the standard library only (no Pillow needed).
Run: python3 scripts/make-icons.py
"""
import math, struct, zlib, os

def png(path, size, maskable=False):
    # shield + check mark on a dark rounded tile
    rows = []
    cx = size / 2
    pad = 0.18 if maskable else 0.10
    top, bot = size * pad, size * (1 - pad)
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            if maskable:
                inside_tile = True
            else:
                r = size * 0.22
                dx = max(abs(x - cx) - (cx - r), 0); dy = max(abs(y - cx) - (cx - r), 0)
                inside_tile = dx * dx + dy * dy <= r * r
            if not inside_tile:
                row += bytes([0, 0, 0, 0]); continue
            r_, g_, b_ = 3, 11, 23
            # shield polygon approx: width narrows toward bottom
            t = (y - top) / (bot - top)
            if 0 <= t <= 1:
                half = (cx - size * 0.24) * (1 - max(0, t - 0.45) ** 1.6 * 2.2)
                if half > 0 and abs(x - cx) <= half:
                    k = (x / size + y / size) / 2
                    r_, g_, b_ = int(96 - 59 * k), int(165 - 66 * k), int(250 - 4 * k)
            # check mark
            def seg(ax, ay, bx, by, w):
                px, py = x - ax, y - ay; vx, vy = bx - ax, by - ay
                h = max(0, min(1, (px * vx + py * vy) / (vx * vx + vy * vy)))
                return math.hypot(px - vx * h, py - vy * h) <= w
            s = size
            w = s * 0.035
            if seg(s * .36, s * .50, s * .46, s * .60, w) or seg(s * .46, s * .60, s * .66, s * .38, w):
                r_, g_, b_ = 255, 255, 255
            row += bytes([r_, g_, b_, 255])
        rows.append(bytes(row))
    raw = b''.join(rows)
    def chunk(t, d):
        c = struct.pack('>I', len(d)) + t + d
        return c + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    data = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b'')
    with open(path, 'wb') as f:
        f.write(data)

out = os.path.join(os.path.dirname(__file__), '..', 'public', 'icons')
os.makedirs(out, exist_ok=True)
png(os.path.join(out, 'icon-192.png'), 192)
png(os.path.join(out, 'icon-512.png'), 512)
png(os.path.join(out, 'maskable-512.png'), 512, maskable=True)
png(os.path.join(out, 'apple-touch-icon.png'), 180, maskable=True)
print('icons written to', os.path.abspath(out))
