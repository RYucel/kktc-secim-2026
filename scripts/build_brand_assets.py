#!/usr/bin/env python3
"""Generate crisp editorial favicon PNGs and data-authentic 1200x630 Open Graph preview image."""

from __future__ import annotations

import json
import math
import re
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
DATA = ROOT / "data"

PUBLIC.mkdir(parents=True, exist_ok=True)


def load_font(candidates: list[str], size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for name in candidates:
        try:
            return ImageFont.truetype(name, size)
        except Exception:
            continue
    return ImageFont.load_default()


def draw_icon(size: int, out_path: Path) -> None:
    scale = 4
    S = size * scale
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    pad = int(S * 0.03)
    rad = int(S * 0.22)
    d.rounded_rectangle([pad, pad, S - pad, S - pad], radius=rad, fill="#1A1A18")

    # Top Vox-yellow bar
    bx0, bx1 = int(S * 0.22), int(S * 0.78)
    by0, by1 = int(S * 0.14), int(S * 0.21)
    d.rounded_rectangle([bx0, by0, bx1, by1], radius=(by1 - by0) // 2, fill="#FFF200")

    # Hemicycle dots (matching favicon.svg)
    dots = [
        (15, 46, 4.1, "#2E8B57"),
        (19, 34, 4.1, "#2E8B57"),
        (28, 25, 4.1, "#2E8B57"),
        (38, 25, 4.1, "#E67E22"),
        (46, 34, 4.1, "#E67E22"),
        (49, 46, 4.1, "#0891B2"),
        (23.5, 46, 3.7, "#2E8B57"),
        (27.5, 36.5, 3.7, "#2563EB"),
        (36.5, 36.5, 3.7, "#E67E22"),
        (40.5, 46, 3.7, "#B91C1C"),
    ]
    for cx, cy, r, col in dots:
        x = cx / 64.0 * S
        y = cy / 64.0 * S
        rr = r / 64.0 * S
        d.ellipse([x - rr, y - rr, x + rr, y + rr], fill=col)

    # Podium bar
    px0, px1 = int(28 / 64 * S), int(36 / 64 * S)
    py0, py1 = int(48.5 / 64 * S), int(51.7 / 64 * S)
    d.rounded_rectangle([px0, py0, px1, py1], radius=max(1, (py1 - py0) // 2), fill="#FAFAF7")

    out = img.resize((size, size), Image.Resampling.LANCZOS)
    out.save(out_path, optimize=True)
    print(f"Saved {out_path.name} ({size}x{size})")


def parse_svg_polygons(d_str: str) -> list[list[tuple[float, float]]]:
    """Parse M/L/Z SVG path string from cyprus_map.json into polygon coordinate lists."""
    polys: list[list[tuple[float, float]]] = []
    tokens = re.findall(r"[MLZmlz]|-?\d+(?:\.\d+)?", d_str)
    cur: list[tuple[float, float]] = []
    i = 0
    cmd = ""
    while i < len(tokens):
        t = tokens[i]
        if t in ("M", "L", "Z", "m", "l", "z"):
            cmd = t
            i += 1
            if cmd in ("Z", "z"):
                if len(cur) >= 3:
                    polys.append(cur)
                cur = []
            continue
        if cmd in ("M", "L"):
            x = float(tokens[i])
            y = float(tokens[i + 1])
            if cmd == "M" and cur:
                if len(cur) >= 3:
                    polys.append(cur)
                cur = []
            cur.append((x, y))
            cmd = "L"
            i += 2
        else:
            i += 1
    if len(cur) >= 3:
        polys.append(cur)
    return polys


def draw_og_image(out_path: Path) -> None:
    scale = 2
    W, H = 1200 * scale, 630 * scale
    img = Image.new("RGB", (W, H), "#FAFAF7")
    d = ImageDraw.Draw(img)

    meta = json.loads((DATA / "years" / "2026" / "meta.json").read_text(encoding="utf-8"))
    cmap = json.loads((DATA / "cyprus_map.json").read_text(encoding="utf-8"))

    # Subtle editorial dot grid background
    for gx in range(48 * scale, W - 40 * scale, 32 * scale):
        for gy in range(48 * scale, H - 40 * scale, 32 * scale):
            d.ellipse([gx - 1, gy - 1, gx + 1, gy + 1], fill="#E6E4DA")

    # Top heavy ink + Vox-yellow editorial header bar
    d.rectangle([0, 0, W, 14 * scale], fill="#1A1A18")
    d.rectangle([0, 14 * scale, 340 * scale, 22 * scale], fill="#FFF200")

    # Fonts (Windows system fonts with full Turkish glyph support)
    f_kicker = load_font(["arialbd.ttf", "segoeuib.ttf", "calibrib.ttf"], 17 * scale)
    f_title = load_font(["georgiab.ttf", "timesbd.ttf", "arialbd.ttf"], 46 * scale)
    f_sub = load_font(["arial.ttf", "segoeui.ttf"], 21 * scale)
    f_stat_val = load_font(["arialbd.ttf", "segoeuib.ttf"], 28 * scale)
    f_stat_lbl = load_font(["arial.ttf", "segoeui.ttf"], 14 * scale)
    f_badge = load_font(["arialbd.ttf", "segoeuib.ttf"], 15 * scale)
    f_foot = load_font(["consola.ttf", "cour.ttf", "arial.ttf"], 15 * scale)

    left_x = 60 * scale

    # Kicker pill
    kicker_txt = "6 ARALIK 2026  ·  5 SEÇİM ARŞİVİ (2009–2026)"
    kb = d.textbbox((0, 0), kicker_txt, font=f_kicker)
    kw, kh = kb[2] - kb[0], kb[3] - kb[1]
    d.rounded_rectangle(
        [left_x, 54 * scale, left_x + kw + 28 * scale, 54 * scale + kh + 18 * scale],
        radius=5 * scale,
        fill="#FFF200",
        outline="#1A1A18",
        width=2 * scale,
    )
    d.text((left_x + 14 * scale, 61 * scale), kicker_txt, fill="#1A1A18", font=f_kicker)

    # Editorial Title
    d.text((left_x, 114 * scale), "KKTC Seçim Sonuçları", fill="#1A1A18", font=f_title)
    d.text((left_x, 170 * scale), "Analiz Panosu", fill="#1A1A18", font=f_title)

    # Subtitle
    d.text(
        (left_x, 244 * scale),
        "Resmî YSK verileriyle interaktif harita, ilçe, mahalle,",
        fill="#4A4A44",
        font=f_sub,
    )
    d.text(
        (left_x, 274 * scale),
        "sandık ve milletvekili aday tercih analizi.",
        fill="#4A4A44",
        font=f_sub,
    )

    # 4 Editorial KPI mini-cards on left
    kpis = [
        ("5 Seçim", "2009–2026"),
        ("3.770", "Sandık"),
        ("238", "Mahalle / Köy"),
        ("1.813", "Aday Kaydı"),
    ]
    card_y = 330 * scale
    card_w = 140 * scale
    card_h = 84 * scale
    card_gap = 12 * scale
    for idx, (val, lbl) in enumerate(kpis):
        cx0 = left_x + idx * (card_w + card_gap)
        d.rounded_rectangle(
            [cx0, card_y, cx0 + card_w, card_y + card_h],
            radius=6 * scale,
            fill="#FFFFFF",
            outline="#C8C5B8",
            width=2,
        )
        d.rectangle([cx0, card_y, cx0 + card_w, card_y + 5 * scale], fill="#1A1A18")
        d.text((cx0 + 14 * scale, card_y + 16 * scale), val, fill="#1A1A18", font=f_stat_val)
        d.text((cx0 + 14 * scale, card_y + 54 * scale), lbl, fill="#6F6E67", font=f_stat_lbl)

    # 2026 Party Seat Legend pills below KPIs
    party_seats = [
        ("CTP", 25, "#2E8B57"),
        ("UBP", 18, "#E67E22"),
        ("TDP", 3, "#2563EB"),
        ("YDP", 3, "#B91C1C"),
        ("DP", 1, "#0891B2"),
    ]
    pill_y = 446 * scale
    px = left_x
    for code, seats, col in party_seats:
        label = f"{code} {seats} MV"
        tb = d.textbbox((0, 0), label, font=f_badge)
        tw = tb[2] - tb[0]
        pw = tw + 30 * scale
        ph = 32 * scale
        d.rounded_rectangle(
            [px, pill_y, px + pw, pill_y + ph],
            radius=16 * scale,
            fill="#FFFFFF",
            outline="#C8C5B8",
            width=2,
        )
        d.ellipse(
            [px + 9 * scale, pill_y + 10 * scale, px + 21 * scale, pill_y + 22 * scale],
            fill=col,
        )
        d.text((px + 26 * scale, pill_y + 7 * scale), label, fill="#1A1A18", font=f_badge)
        px += pw + 8 * scale

    # Right panel: Card containing Cyprus 2026 Map (top) + 50-seat Parliament Hemicycle (bottom)
    rx0, ry0 = 696 * scale, 54 * scale
    rx1, ry1 = 1140 * scale, 536 * scale
    d.rounded_rectangle(
        [rx0, ry0, rx1, ry1],
        radius=12 * scale,
        fill="#FFFFFF",
        outline="#1A1A18",
        width=2 * scale,
    )

    # Render Northern Cyprus 2026 village-level winning party mosaic in upper half of right card
    party_colors = {p["code"]: p["color"] for p in meta["parties"]}
    mah26 = {
        m["id"]: m["winner2026"]
        for m in json.loads((DATA / "years" / "2026" / "neighborhoods.json").read_text(encoding="utf-8"))
    }
    vx, vy, vw, vh = cmap["viewBox"]
    map_box_x0, map_box_y0 = rx0 + 20 * scale, ry0 + 18 * scale
    map_box_w, map_box_h = (rx1 - rx0) - 40 * scale, 224 * scale
    s_map = min(map_box_w / vw, map_box_h / vh)
    ox = map_box_x0 + (map_box_w - vw * s_map) / 2 - vx * s_map
    oy = map_box_y0 + (map_box_h - vh * s_map) / 2 - vy * s_map

    for v_shape in cmap["villages"]:
        mids = v_shape.get("mahalleIds") or []
        winner = mah26.get(mids[0]) if mids else None
        col = party_colors.get(winner or "", "#2E8B57")
        for poly in parse_svg_polygons(v_shape["d"]):
            pts = [(ox + x * s_map, oy + y * s_map) for x, y in poly]
            d.polygon(pts, fill=col, outline="#FAFAF7")

    # Divider inside right card
    div_y = ry0 + 258 * scale
    d.line([rx0 + 24 * scale, div_y, rx1 - 24 * scale, div_y], fill="#E2E0D6", width=2)

    # Render 50-seat Parliament Hemicycle in lower half of right card
    d.text(
        (rx0 + 24 * scale, div_y + 12 * scale),
        "2026 CUMHURİYET MECLİSİ (50 SANDALYE)",
        fill="#6F6E67",
        font=f_stat_lbl,
    )
    hcx = (rx0 + rx1) / 2
    hcy = ry1 - 30 * scale
    rows = [(11, 74 * scale), (16, 108 * scale), (23, 142 * scale)]
    seat_pts: list[tuple[float, float, float]] = []
    for count, rad in rows:
        for i in range(count):
            ang = math.pi - (i / max(count - 1, 1)) * math.pi
            sx = hcx + math.cos(ang) * rad
            sy = hcy - math.sin(ang) * rad
            seat_pts.append((ang, sx, sy))
    # Sort left-to-right by angle descending (pi -> 0)
    seat_pts.sort(key=lambda t: (-t[0], t[1]))
    seat_colors: list[str] = []
    for _, cnt, col in party_seats:
        seat_colors.extend([col] * cnt)
    r_dot = 10.5 * scale
    for (_, sx, sy), col in zip(seat_pts, seat_colors):
        d.ellipse([sx - r_dot, sy - r_dot, sx + r_dot, sy + r_dot], fill=col, outline="#FFFFFF", width=2)

    # Center "50" label inside hemicycle
    f_center = load_font(["arialbd.ttf", "segoeuib.ttf"], 34 * scale)
    cb = d.textbbox((0, 0), "50", font=f_center)
    d.text((hcx - (cb[2] - cb[0]) / 2, hcy - 44 * scale), "50", fill="#1A1A18", font=f_center)

    # Bottom editorial footer rule
    d.line([left_x, 566 * scale, 1136 * scale, 566 * scale], fill="#1A1A18", width=2 * scale)
    d.text(
        (left_x, 580 * scale),
        "ryucel.github.io/kktc-secim-2026",
        fill="#1A1A18",
        font=f_foot,
    )
    right_foot = "Kaynak: KKTC Yüksek Seçim Kurulu (YSK) Resmî Sonuçları"
    rfb = d.textbbox((0, 0), right_foot, font=f_foot)
    d.text((1136 * scale - (rfb[2] - rfb[0]), 580 * scale), right_foot, fill="#6F6E67", font=f_foot)

    final_img = img.resize((1200, 630), Image.Resampling.LANCZOS)
    final_img.save(out_path, optimize=True)
    print(f"Saved {out_path.name} (1200x630)")


def main() -> None:
    draw_icon(180, PUBLIC / "apple-touch-icon.png")
    draw_icon(32, PUBLIC / "favicon-32x32.png")
    draw_og_image(PUBLIC / "og-image.png")


if __name__ == "__main__":
    main()
