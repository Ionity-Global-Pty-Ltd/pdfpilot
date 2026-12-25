"""Generate PDFPilot brand assets (icons, OG image) from the Ionity design tokens."""
import math
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = r"E:\.DeepSeek\.pdf-ionity\dist\assets"
PURPLE = (87, 70, 227)
PURPLE_D = (61, 48, 196)
TEAL = (0, 179, 156)
TEAL_D = (0, 143, 125)
INK = (20, 24, 36)
MUTED = (89, 97, 117)

FONT_B = r"C:\Windows\Fonts\segoeuib.ttf"
FONT_R = r"C:\Windows\Fonts\segoeui.ttf"
FONT_SB = r"C:\Windows\Fonts\seguisb.ttf"


def gradient_angle(size, c1, c2, angle_bias=0.5):
    """45-ish degree linear gradient; angle_bias 0=vertical, 1=45deg."""
    small = Image.new("RGB", (128, 128))
    sp = small.load()
    for y in range(128):
        for x in range(128):
            t = ((x / 127.0) * angle_bias + (y / 127.0) * (1 - angle_bias * 0.0)) / (1 + angle_bias)
            t = max(0.0, min(1.0, t))
            sp[x, y] = tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(3))
    return small.resize(size, Image.LANCZOS)


def rounded_mask(size, radius):
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, size[0] - 1, size[1] - 1], radius=radius, fill=255)
    return m


def make_icon(size, ss=4):
    """Flat, crisp app icon: gradient rounded tile, white page with folded corner, signature, teal tick badge."""
    S = size * ss

    def P(v):
        return int(round(S * v))

    tile = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    grad = gradient_angle((S, S), (92, 74, 232), (0, 168, 156), 0.55)
    tile.paste(grad, (0, 0), rounded_mask((S, S), P(0.225)))

    # subtle inner ring
    ring = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(ring).rounded_rectangle([P(0.018), P(0.018), S - P(0.018), S - P(0.018)], radius=P(0.208),
                                           outline=(255, 255, 255, 34), width=max(1, P(0.01)))
    tile = Image.alpha_composite(tile, ring)

    # ---- page geometry
    x0, y0, x1, y1 = P(0.255), P(0.165), P(0.715), P(0.815)
    fold = P(0.17)
    r = P(0.07)
    cx, cy = x1 - fold, y0 + fold     # the inner corner of the fold

    # shadow beneath page
    sh = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle([x0 + P(0.015), y0 + P(0.035), x1 + P(0.015), y1 + P(0.035)], radius=r, fill=(14, 16, 60, 95))
    sh = sh.filter(ImageFilter.GaussianBlur(P(0.04)))
    tile = Image.alpha_composite(tile, sh)

    # page body: rounded rect with the top-right quadrant cut along a diagonal (x+y = cx+cy line)
    page = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    pd = ImageDraw.Draw(page)
    pd.rounded_rectangle([x0, y0, x1, y1], radius=r, fill=(255, 255, 255, 255))
    # erase the corner triangle (the folded corner is cut along x+y = cx+cy, i.e. the triangle (cx,y0)-(x1,y0)-(x1,cy))
    cutm = Image.new("L", (S, S), 0)
    ImageDraw.Draw(cutm).polygon([(cx, y0 - 10), (x1 + 10, y0 - 10), (x1 + 10, cy)], fill=255)
    page.putalpha(Image.composite(Image.new("L", (S, S), 0), page.getchannel("A"), cutm))
    tile = Image.alpha_composite(tile, page)

    # folded flap: right triangle with corners (cx, y0), (cx, cy), (x1, cy) - its hypotenuse is the cut seam
    flap = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    fd = ImageDraw.Draw(flap)
    fd.polygon([(cx, y0), (cx, cy), (x1 + 2, cy)], fill=(226, 229, 250, 255))
    # shade line along the seam for definition
    fd.line([(cx, y0), (x1, cy)], fill=(205, 209, 242, 255), width=max(1, P(0.005)))
    tile = Image.alpha_composite(tile, flap)

    # ---- content on the page
    d = ImageDraw.Draw(tile)
    lx = x0 + P(0.075)
    lw = (x1 - x0) - P(0.15)
    ly = y0 + P(0.27)
    lh = P(0.034)
    gap = P(0.083)
    for frac, col in [(0.58, PURPLE), (0.96, (198, 202, 216)), (0.84, (198, 202, 216)), (0.60, (198, 202, 216))]:
        d.rounded_rectangle([lx, ly, lx + int(lw * frac), ly + lh], radius=lh // 2, fill=col + (255,))
        ly += gap

    # signature squiggle in teal
    sign = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sign)
    sxl, sy = lx, y1 - P(0.07)
    sw = lw * 0.66
    pts = []
    for i in range(121):
        t = i / 120
        env = math.sin(t * math.pi) ** 0.5
        x = sxl + sw * t
        y = sy + math.sin(t * math.pi * 2.2 - 0.5) * P(0.03) * env + P(0.014) * (t - 0.4)
        pts.append((x, y))
    wline = max(3, P(0.028))
    sd.line(pts, fill=TEAL_D + (255,), width=wline, joint="curve")
    for pt in (pts[0], pts[-1]):
        rad = wline / 2
        sd.ellipse([pt[0] - rad, pt[1] - rad, pt[0] + rad, pt[1] + rad], fill=TEAL_D + (255,))
    tile = Image.alpha_composite(tile, sign)

    # ---- tick badge bottom-right
    cx2, cy2, R = P(0.70), P(0.735), P(0.16)
    badge_grad = gradient_angle((2 * R, 2 * R), (0, 190, 162), (0, 138, 122), 0.3)
    cmask = Image.new("L", (2 * R, 2 * R), 0)
    ImageDraw.Draw(cmask).ellipse([0, 0, 2 * R - 1, 2 * R - 1], fill=255)
    sh2 = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(sh2).ellipse([cx2 - R, cy2 - R + P(0.025), cx2 + R, cy2 + R + P(0.03)], fill=(12, 20, 60, 80))
    sh2 = sh2.filter(ImageFilter.GaussianBlur(P(0.03)))
    tile = Image.alpha_composite(tile, sh2)

    white_ring = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    wr = R + P(0.028)
    ImageDraw.Draw(white_ring).ellipse([cx2 - wr, cy2 - wr, cx2 + wr, cy2 + wr], fill=(255, 255, 255, 255))
    tile = Image.alpha_composite(tile, white_ring)
    tile.paste(badge_grad, (cx2 - R, cy2 - R), cmask)

    bd = ImageDraw.Draw(tile)
    tw, th = R * 0.46, R * 0.36
    w = max(3, P(0.05))
    tp = [(cx2 - tw, cy2 + R * 0.04), (cx2 - tw * 0.20, cy2 + th * 1.05), (cx2 + tw, cy2 - th * 0.82)]
    bd.line(tp, fill=(255, 255, 255, 255), width=w, joint="curve")
    for pt in tp:
        rad = w / 2
        bd.ellipse([pt[0] - rad, pt[1] - rad, pt[0] + rad, pt[1] + rad], fill=(255, 255, 255, 255))

    return tile.resize((size, size), Image.LANCZOS)


def draw_spaced(draw, xy, text, font, fill, spacing):
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=font, fill=fill)
        x += draw.textlength(ch, font=font) + spacing


def make_og():
    W, H = 1200, 630
    bg = Image.new("RGB", (W, H), (255, 255, 255))
    grad = gradient_angle((W, H), (238, 236, 255), (229, 248, 244), 0.75)
    mask = Image.new("L", (W, H), 0)
    ImageDraw.Draw(mask).ellipse([W * 0.34, -H * 0.6, W * 1.4, H * 1.35], fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(110))
    bg = Image.composite(grad, bg, mask).convert("RGBA")

    # faint dot grid on the right
    dots = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    dd = ImageDraw.Draw(dots)
    for gy in range(20, H, 26):
        for gx in range(620, W, 26):
            if (gx - 620) + (H - gy) > 280:
                dd.ellipse([gx, gy, gx + 2, gy + 2], fill=(87, 70, 227, 26))
    bg = Image.alpha_composite(bg, dots)
    d = ImageDraw.Draw(bg)

    # brand lockup
    icon = make_icon(72, 3)
    bg.alpha_composite(icon, (64, 52))
    wm = Image.open(OUT + r"\ionity-wordmark-blue.png").convert("RGBA")
    wm_h = 30
    wm = wm.resize((int(wm.width * wm_h / wm.height), wm_h), Image.LANCZOS)
    bg.alpha_composite(wm, (152, 54))
    f_sub = ImageFont.truetype(FONT_SB, 18)
    draw_spaced(d, (154, 92), "PDFPILOT", f_sub, MUTED, 5)

    # headline
    f_h1 = ImageFont.truetype(FONT_R, 68)
    d.text((62, 150), "PDFs, done", font=f_h1, fill=INK)
    line2 = "in your browser."
    gtxt = Image.new("RGBA", (W, 100), (0, 0, 0, 0))
    ImageDraw.Draw(gtxt).text((62, 0), line2, font=f_h1, fill=(255, 255, 255, 255))
    gfill = gradient_angle((W, 100), PURPLE, (0, 158, 148), 0.9).convert("RGBA")
    bg.paste(gfill, (0, 228), gtxt.split()[3])
    d = ImageDraw.Draw(bg)

    f_lead = ImageFont.truetype(FONT_R, 25)
    d.text((66, 340), "Sign, compress, merge, split, convert and template PDFs.", font=f_lead, fill=MUTED)
    d.text((66, 374), "Free · No sign-in · Files never leave your device.", font=f_lead, fill=MUTED)

    f_chip = ImageFont.truetype(FONT_SB, 18)
    x = 66
    for label in ["Sign PDF", "Compress", "Merge & Split", "Images → PDF", "PDF → Text"]:
        w = int(d.textlength(label, font=f_chip)) + 32
        d.rounded_rectangle([x, 444, x + w, 486], radius=21, fill=(255, 255, 255), outline=(214, 218, 228), width=2)
        d.text((x + 16, 453), label, font=f_chip, fill=PURPLE_D)
        x += w + 10

    f_foot = ImageFont.truetype(FONT_R, 20)
    f_footb = ImageFont.truetype(FONT_SB, 20)
    d.text((66, 560), "pdf.ionity.co.za", font=f_footb, fill=PURPLE)
    d.text((262, 560), "·  a free tool by Ionity Global  ·  POPIA-aware", font=f_foot, fill=(139, 147, 164))

    # document cards on the right
    def card(w, h, rot):
        c = Image.new("RGBA", (w + 60, h + 60), (0, 0, 0, 0))
        cd = ImageDraw.Draw(c)
        cd.rounded_rectangle([30, 30, 30 + w, 30 + h], radius=20, fill=(255, 255, 255, 255), outline=(226, 229, 238, 255), width=2)
        cd.rounded_rectangle([30 + 26, 30 + 26, 30 + 26 + int(w * 0.40), 30 + 26 + 12], radius=6, fill=PURPLE + (255,))
        yy = 30 + 62
        for i in range(7):
            ln = int(w * (0.78 if i % 3 != 2 else 0.52))
            cd.rounded_rectangle([30 + 26, yy, 30 + 26 + ln, yy + 8], radius=4, fill=(216, 220, 232, 255))
            yy += 24
        pts = []
        bx, by, bw = 30 + 26, 30 + h - 74, w * 0.44
        for i in range(31):
            t = i / 30
            pts.append((bx + bw * t, by + math.sin(t * math.pi * 2.1) * 8 * math.sin(t * math.pi)))
        cd.line(pts, fill=TEAL_D + (255,), width=5, joint="curve")
        if rot:
            c = c.rotate(rot, expand=True, resample=Image.BICUBIC)
        return c

    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle([790, 180, 1092, 500], radius=36, fill=(60, 48, 160, 58))
    shadow = shadow.filter(ImageFilter.GaussianBlur(40))
    bg = Image.alpha_composite(bg, shadow)
    bg.alpha_composite(card(248, 316, 9), (790, 66))
    bg.alpha_composite(card(258, 336, -4), (752, 0))
    bg.alpha_composite(make_icon(84, 3), (1020, 432))

    bg.convert("RGB").save(OUT + r"\og.png", optimize=True)


def make_social_square():
    S = 1024
    bg = gradient_angle((S, S), (246, 245, 255), (232, 249, 245), 0.7).convert("RGBA")
    bg.alpha_composite(make_icon(360, 2), ((S - 360) // 2, 150))
    d = ImageDraw.Draw(bg)
    f_b = ImageFont.truetype(FONT_B, 78)
    f_r = ImageFont.truetype(FONT_R, 42)
    t1 = "PDFPilot"
    t2 = "Free PDF tools that run"
    t3 = "inside your browser."
    d.text(((S - d.textlength(t1, font=f_b)) / 2, 566), t1, font=f_b, fill=INK)
    d.text(((S - d.textlength(t2, font=f_r)) / 2, 684), t2, font=f_r, fill=MUTED)
    d.text(((S - d.textlength(t3, font=f_r)) / 2, 738), t3, font=f_r, fill=MUTED)
    f_f = ImageFont.truetype(FONT_SB, 34)
    t4 = "pdf.ionity.co.za"
    d.text(((S - d.textlength(t4, font=f_f)) / 2, 848), t4, font=f_f, fill=PURPLE)
    bg.convert("RGB").save(OUT + r"\social-square.png", optimize=True)


if __name__ == "__main__":
    make_icon(512, 3).save(OUT + r"\icon-512.png", optimize=True)
    make_icon(192, 4).save(OUT + r"\icon-192.png", optimize=True)
    make_icon(64, 6).save(OUT + r"\favicon.png", optimize=True)
    make_icon(32, 8).save(OUT + r"\favicon-32.png", optimize=True)
    make_icon(180, 4).save(OUT + r"\apple-touch-icon.png", optimize=True)
    make_og()
    make_social_square()
    print("assets written")
