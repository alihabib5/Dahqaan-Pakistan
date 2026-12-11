# AgriConnect promo: 1080x1920, 30 fps, 26 s. Frames drawn with Pillow, piped to ffmpeg (same method as the Safri promo).
# usage: python make-promo.py HERE LOGO OUT.mp4 [t1,t2,... for still frames]
import subprocess, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H, FPS, DUR = 1080, 1920, 30, 26.0
HERE = sys.argv[1]; LOGO = sys.argv[2]; OUT = sys.argv[3]
JOST = HERE + "/fonts/Jost.ttf"; SANS = HERE + "/fonts/SourceSans3.ttf"

# Dahqaan brand (CLAUDE.md). Sunflower never carries white text; Leaf is for shapes only.
FIELD, DEEP = (6, 73, 37), (3, 44, 22)
WHEAT, SUN, SOIL, LEAF, INK = (246, 239, 220), (242, 180, 29), (107, 68, 35), (127, 166, 80), (23, 33, 27)
SURFACE, MUTE, LINE = (255, 253, 247), (88, 96, 90), (226, 222, 208)
SOFT = (233, 241, 222)

def jost(size, wght=600):
    f = ImageFont.truetype(JOST, size); f.set_variation_by_axes([wght]); return f
def sans(size, wght=400):
    f = ImageFont.truetype(SANS, size); f.set_variation_by_axes([wght]); return f

# ---------- sprites ----------
def text(s, font, fill):
    l, t, r, b = font.getbbox(s)
    im = Image.new("RGBA", (r - l + 8, b - t + 8), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((4 - l, 4 - t), s, font=font, fill=fill)
    return im

def aa(w, h, draw_fn, k=2):
    big = Image.new("RGBA", (w * k, h * k), (0, 0, 0, 0)); draw_fn(ImageDraw.Draw(big), k)
    return big.resize((w, h), Image.LANCZOS)

def rrect(w, h, r, fill, shadow=False):
    pad = 40 if shadow else 0
    def fn(d, k):
        if shadow:
            for i in range(14, 0, -1):
                a = int(6 * (15 - i) / 14)
                d.rounded_rectangle(((pad - i) * k, (pad - i + 18) * k, (pad + w + i) * k, (pad + h + i + 18) * k), radius=(r + i) * k, fill=(0, 0, 0, a))
        d.rounded_rectangle((pad * k, pad * k, (pad + w) * k - 1, (pad + h) * k - 1), radius=r * k, fill=fill)
    return aa(w + 2 * pad, h + 2 * pad, fn)

def tick(size, col, width=7):
    return aa(size, size, lambda d, k: d.line([(size * .18 * k, size * .52 * k), (size * .42 * k, size * .75 * k), (size * .84 * k, size * .27 * k)], fill=col, width=width * k, joint="curve"))

def cross(size, col, width=7):
    def fn(d, k):
        s = size * k
        d.line([(s * .25, s * .25), (s * .75, s * .75)], fill=col, width=width * k); d.line([(s * .75, s * .25), (s * .25, s * .75)], fill=col, width=width * k)
    return aa(size, size, fn)

def eye(size, col):
    def fn(d, k):
        s = size * k; w = int(s * .07)
        # an almond outline from two circle arcs, with an iris and pupil
        d.arc((s * -.05, s * .2, s * 1.05, s * 1.3), 207, 333, fill=col, width=w)
        d.arc((s * -.05, s * -.3, s * 1.05, s * .8), 27, 153, fill=col, width=w)
        d.ellipse((s * .33, s * .33, s * .67, s * .67), fill=col)
        d.ellipse((s * .44, s * .40, s * .54, s * .50), fill=SUN)
    return aa(size, size, fn)

def grid_icon(size, col):
    def fn(d, k):
        s = size * k; w = max(2, int(s * .08))
        d.rounded_rectangle((w, w, s - w, s - w), radius=s * .15, outline=col, width=w)
        d.line([(w, s * .38), (s - w, s * .38)], fill=col, width=w); d.line([(w, s * .66), (s - w, s * .66)], fill=col, width=w)
        d.line([(s * .42, s * .38), (s * .42, s - w)], fill=col, width=w)
    return aa(size, size, fn)

logo_full = Image.open(LOGO).convert("RGBA")
def logo(width):  # the supplied file, scaled evenly; never stretched or recoloured
    return logo_full.resize((width, round(logo_full.height * width / logo_full.width)), Image.LANCZOS)

# Background: vertical gradient plus a soft glow top-right
bg = Image.new("RGB", (W, H)); dbg = ImageDraw.Draw(bg)
for y in range(H):
    t = y / H; dbg.line([(0, y), (W, y)], fill=tuple(int(FIELD[i] + (DEEP[i] - FIELD[i]) * t) for i in range(3)))
glow = Image.new("L", (W, H), 0); ImageDraw.Draw(glow).ellipse((300, -500, 1500, 700), fill=55)
glow = glow.filter(ImageFilter.GaussianBlur(160))
bg = Image.composite(Image.new("RGB", (W, H), (22, 100, 52)), bg, glow).convert("RGBA")

# ---------- timing helpers ----------
def clamp(x): return 0.0 if x < 0 else 1.0 if x > 1 else x
def eo(x): x = clamp(x); return 1 - (1 - x) ** 3
def eback(x):
    x = clamp(x); c = 1.6; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2

def put(fr, spr, cx, cy, op=1.0, scale=1.0, anchor="c"):
    if op <= 0.003: return
    if scale != 1.0:
        spr = spr.resize((max(1, int(spr.width * scale)), max(1, int(spr.height * scale))), Image.LANCZOS)
    if op < 1.0:
        a = spr.getchannel("A").point(lambda v: int(v * op)); spr = spr.copy(); spr.putalpha(a)
    x = int(cx - spr.width / 2) if anchor == "c" else int(cx)
    fr.alpha_composite(spr, (x, int(cy - spr.height / 2)))

def enter(t, t0, dur=0.6, dist=46):
    p = eo((t - t0) / dur); return p, (1 - p) * dist
def leave(t, t1, dur=0.4):
    p = clamp((t - t1) / dur); return 1 - p, -p * 40

# ---------- scene sprites ----------
S1_LOGO = logo(620)
S1_WORD = text("AgriConnect", jost(150, 600), WHEAT)
S1_TAG = text("Every rupee, in the open.", jost(62, 500), SUN)

BRAND = Image.new("RGBA", (520, 100), (0, 0, 0, 0))
_bl = logo(150); BRAND.alpha_composite(_bl, (0, (100 - _bl.height) // 2))
BRAND.alpha_composite(text("AgriConnect", jost(52, 600), WHEAT), (168, 22))

S2_LINES = [text(s, jost(112, 600), WHEAT) for s in ("Every donation.", "Every expense.", "Every receipt.")]
S2_SUB = [text("Recorded by our team.", sans(48), SUN), text("Checked by someone else.", sans(48), SUN)]

# Scene 3: donation card + the Google Sheet
def phone_card():
    w, h = 840, 400; base = rrect(w, h, 44, SURFACE, shadow=True); d = ImageDraw.Draw(base); o = 40
    d.text((o + 44, o + 40), "Donation saved", font=sans(48, 700), fill=INK)
    pill = rrect(190, 60, 30, SUN); base.alpha_composite(pill, (o + w - 234, o + 38))
    pw = d.textlength("Pending", font=sans(34, 700)); d.text((o + w - 234 + 95 - pw / 2, o + 48), "Pending", font=sans(34, 700), fill=INK)
    d.line([(o + 44, o + 130), (o + w - 44, o + 130)], fill=LINE, width=3)
    for i, (a, b) in enumerate((("Amount", "Rs 5,000"), ("Paid by", "JazzCash"), ("Transaction ID", "TX-7731"))):
        y = o + 158 + i * 72
        d.text((o + 44, y), a, font=sans(42), fill=MUTE)
        bw = d.textlength(b, font=sans(42, 700)); d.text((o + w - 44 - bw, y), b, font=sans(42, 700), fill=INK)
    return base

COLS = [(40, "Date", "l"), (520, "Amount (Rs)", "r"), (900, "Status", "r")]
ROWS = [("02 Jan 2027", "12,000", "Verified"), ("05 Jan 2027", "3,500", "Verified"), ("09 Jan 2027", "25,000", "Verified")]
NEW = ("11 Jan 2027", "5,000", "Pending")
RH, SW = 84, 940
def row_draw(d, y, vals, font, col):
    for (x, _, al), v in zip(COLS, vals):
        if al == "l": d.text((x, y + 20), v, font=font, fill=col)
        else: d.text((x - d.textlength(v, font=font), y + 20), v, font=font, fill=col)

def sheet_card():
    h = 130 + RH * 5 + 70; base = rrect(SW, h, 30, SURFACE, shadow=True); o = 40
    card = Image.new("RGBA", (SW, h), (0, 0, 0, 0)); d = ImageDraw.Draw(card)
    card.alpha_composite(grid_icon(58, FIELD), (34, 34))
    d.text((112, 24), "AgriConnect", font=sans(46, 700), fill=INK); d.text((112, 80), "Google Sheet", font=sans(32), fill=MUTE)
    pill = rrect(260, 64, 32, SOFT); card.alpha_composite(pill, (SW - 300, 38))
    tw = d.textlength("App writes only", font=sans(30, 700)); d.text((SW - 300 + 130 - tw / 2, 52), "App writes only", font=sans(30, 700), fill=FIELD)
    y0 = 130; d.line([(0, y0), (SW, y0)], fill=LINE, width=3)
    d.rectangle((0, y0, SW, y0 + RH), fill=(244, 240, 228)); row_draw(d, y0, [c[1] for c in COLS], sans(36, 700), INK)
    for i, r in enumerate(ROWS):
        y = y0 + RH * (i + 1); d.line([(0, y), (SW, y)], fill=LINE, width=2); row_draw(d, y, r, sans(38), INK)
    y = y0 + RH * 4; d.line([(0, y), (SW, y)], fill=LINE, width=2); d.line([(0, y + RH), (SW, y + RH)], fill=LINE, width=2)
    d.rectangle((0, y + RH, SW, h), fill=(240, 236, 222)); d.text((40, y + RH + 16), "Donations", font=sans(32, 700), fill=FIELD)
    m = aa(SW, h, lambda d2, k: d2.rounded_rectangle((0, 0, SW * k - 1, h * k - 1), radius=30 * k, fill=(255, 255, 255, 255))).getchannel("A")
    card.putalpha(Image.composite(card.getchannel("A"), Image.new("L", card.size, 0), m))
    base.alpha_composite(card, (o, o)); return base, o + y0 + RH * 4

def new_row(fill):
    im = Image.new("RGBA", (SW, RH), fill + (255,)); d = ImageDraw.Draw(im)
    d.line([(0, 0), (SW, 0)], fill=LEAF, width=4); d.line([(0, RH - 3), (SW, RH - 3)], fill=LEAF, width=4)
    row_draw(d, 0, NEW, sans(38, 700), INK); return im

def refused_chip():
    w, h = 820, 120; base = rrect(w, h, 60, SURFACE, shadow=True); d = ImageDraw.Draw(base); o = 40
    bgc = rrect(76, 76, 38, (163, 38, 26)); base.alpha_composite(bgc, (o + 24, o + 22)); base.alpha_composite(cross(76, SURFACE, 8), (o + 24, o + 22))
    d.text((o + 124, o + 30), "Same Transaction ID? Refused.", font=sans(44, 700), fill=INK)
    return base

PHONE = phone_card(); SHEET, NEW_Y = sheet_card(); NEW_HI, NEW_LO = new_row(SOFT), new_row((247, 249, 240)); REFUSED = refused_chip()
S3_HEAD = [text("Saved to one Google Sheet", jost(70, 600), WHEAT), text("that only the app writes to.", jost(70, 600), SUN)]
EXAMPLE = text("Example figures", sans(34), SUN)

# Scene 4: the dashboard does the sums
S4_HEAD = [text("The dashboard", jost(104, 600), WHEAT), text("does the sums.", jost(104, 600), WHEAT)]
STATS = [("Raised (verified donations only)", 180000, "Rs {:,.0f}"), ("Spent", 64500, "Rs {:,.0f}"),
         ("Balance", 115500, "Rs {:,.0f}"), ("Share of the goal", 36, "{:.0f}%")]
S4_Q = [text(q, sans(44), SUN) for q, _, _ in STATS]
VAL_FONT = jost(96, 600); VAL_CACHE = {}
def val(s):
    if s not in VAL_CACHE: VAL_CACHE[s] = text(s, VAL_FONT, WHEAT)
    return VAL_CACHE[s]
RULE = Image.new("RGBA", (900, 3), (246, 239, 220, 50))
S4_EXPORT = text("Reports in PDF · Excel · CSV", sans(44, 600), WHEAT)

# Scene 5: open to everyone
S5_BG = rrect(260, 260, 70, SUN); S5_EYE = eye(170, FIELD)
S5_HEAD = [text("Open to", jost(124, 600), WHEAT), text("everyone.", jost(124, 600), SUN)]
S5_SUB = [text("A public page shows what was raised and spent.", sans(44), WHEAT), text("Donor names always stay private.", sans(44), (233, 228, 210))]

# Scene 6: close
S6_LOGO = logo(560); S6_WORD = text("AgriConnect", jost(130, 600), WHEAT)
S6_TAG = text("Every rupee, in the open.", jost(56, 500), SUN)
BTN = rrect(780, 124, 62, SUN, shadow=True); bd = ImageDraw.Draw(BTN)
_t = "dahqaanpakistan.vercel.app"; _f = jost(50, 600); _w = bd.textlength(_t, font=_f); bd.text((40 + 390 - _w / 2, 40 + 30), _t, font=_f, fill=FIELD)
S6_NOTE = text("By Dahqaan Pakistan, with small-scale farmers in Punjab.", sans(40), (233, 228, 210))

# ---------- frames ----------
def frame(t):
    fr = bg.copy()
    # Scene 1: 0 - 3.4
    if t < 3.8:
        lo, ly = leave(t, 3.2)
        p = eback((t - 0.15) / 0.9); op = eo((t - 0.1) / 0.5)
        put(fr, S1_LOGO, W / 2, 720 + ly, op * lo, 0.55 + 0.45 * p)
        o, dy = enter(t, 0.9); put(fr, S1_WORD, W / 2, 1100 + dy + ly, o * lo)
        o, dy = enter(t, 1.5); put(fr, S1_TAG, W / 2, 1240 + dy + ly, o * lo)
    # brand mark top-left from scene 2 to 5
    if 3.4 <= t < 21.8:
        o = eo((t - 3.4) / 0.5) * (1 - clamp((t - 21.4) / 0.4)); put(fr, BRAND, 70, 150, o, anchor="l")
    # Scene 2: 3.4 - 7.8
    if 3.4 <= t < 8.2:
        lo, ly = leave(t, 7.6)
        for i, s in enumerate(S2_LINES):
            o, dy = enter(t, 3.6 + i * 0.45, 0.6, 70); put(fr, s, 90, 700 + i * 160 + dy + ly, o * lo, anchor="l")
        for i, s in enumerate(S2_SUB):
            o, dy = enter(t, 5.2 + i * 0.3); put(fr, s, 92, 1240 + i * 76 + dy + ly, o * lo, anchor="l")
    # Scene 3: 7.8 - 13.6
    if 7.8 <= t < 14.0:
        lo, ly = leave(t, 13.4)
        for i, s in enumerate(S3_HEAD):
            o, dy = enter(t, 8.0 + i * 0.3); put(fr, s, 90, 380 + i * 100 + dy + ly, o * lo, anchor="l")
        o, dy = enter(t, 8.5, 0.7, 120); sheet_y = 960
        put(fr, SHEET, W / 2, sheet_y + dy + ly, o * lo)
        # the donation card rises, the new row lands, then a duplicate is refused
        o2, dy2 = enter(t, 9.4, 0.7, 160); o2 *= 1 - clamp((t - 11.6) / 0.35)
        put(fr, PHONE, W / 2, 1560 + dy2 + ly, o2 * lo)
        p = eo((t - 10.4) / 0.6)
        if p > 0:
            row_top = sheet_y - SHEET.height / 2 + NEW_Y
            hi = 1 - clamp((t - 11.6) / 1.2)
            put(fr, NEW_LO, W / 2, row_top + RH / 2 - (1 - p) * 30 + ly, p * lo)
            put(fr, NEW_HI, W / 2, row_top + RH / 2 - (1 - p) * 30 + ly, p * lo * hi)
        o3, dy3 = enter(t, 11.8, 0.5, 80); put(fr, REFUSED, W / 2, 1560 + dy3 + ly, o3 * lo, 0.92 + 0.08 * eback((t - 11.8) / 0.5))
        o, _ = enter(t, 10.0); put(fr, EXAMPLE, W - 90 - EXAMPLE.width, 1840 + ly, o * lo * 0.9, anchor="l")
    # Scene 4: 13.6 - 18.4
    if 13.6 <= t < 18.8:
        lo, ly = leave(t, 18.2)
        for i, s in enumerate(S4_HEAD):
            o, dy = enter(t, 13.8 + i * 0.25); put(fr, s, 90, 380 + i * 120 + dy + ly, o * lo, anchor="l")
        for i, (q, v, fmt) in enumerate(STATS):
            t0 = 14.5 + i * 0.45; o, dy = enter(t, t0); y = 730 + i * 240 + dy + ly
            put(fr, RULE, 90, y - 70, o * lo, anchor="l")
            put(fr, S4_Q[i], 92, y, o * lo, anchor="l")
            put(fr, val(fmt.format(v * eo((t - t0) / 1.1))), 88, y + 90, o * lo, anchor="l")
        o, dy = enter(t, 16.6); put(fr, S4_EXPORT, 92, 1700 + dy + ly, o * lo, anchor="l")
        o, _ = enter(t, 15.0); put(fr, EXAMPLE, W - 90 - EXAMPLE.width, 1840 + ly, o * lo * 0.9, anchor="l")
    # Scene 5: 18.4 - 22.2
    if 18.4 <= t < 22.6:
        lo, ly = leave(t, 22.0)
        p = eback((t - 18.5) / 0.8); o = eo((t - 18.5) / 0.4)
        put(fr, S5_BG, W / 2, 620 + ly, o * lo, 0.6 + 0.4 * p); put(fr, S5_EYE, W / 2, 620 + ly, o * lo, 0.6 + 0.4 * p)
        for i, s in enumerate(S5_HEAD):
            o, dy = enter(t, 18.9 + i * 0.3); put(fr, s, W / 2, 920 + i * 150 + dy + ly, o * lo)
        for i, s in enumerate(S5_SUB):
            o, dy = enter(t, 19.8 + i * 0.3); put(fr, s, W / 2, 1290 + i * 80 + dy + ly, o * lo)
    # Scene 6: 22.2 - end
    if t >= 22.2:
        p = eback((t - 22.3) / 0.9); o = eo((t - 22.2) / 0.5)
        put(fr, S6_LOGO, W / 2, 640, o, 0.6 + 0.4 * p)
        o, dy = enter(t, 22.9); put(fr, S6_WORD, W / 2, 960 + dy, o)
        o, dy = enter(t, 23.3); put(fr, S6_TAG, W / 2, 1090 + dy, o)
        o, dy = enter(t, 23.8); put(fr, BTN, W / 2, 1330 + dy, o)
        o, dy = enter(t, 24.2); put(fr, S6_NOTE, W / 2, 1490 + dy, o)
    # fade from and to the field colour at the very start and end
    edge = min(clamp(t / 0.3), clamp((DUR - t) / 0.5))
    if edge < 1: fr = Image.blend(Image.new("RGBA", (W, H), DEEP + (255,)), fr, edge)
    return fr.convert("RGB")

if __name__ == "__main__":
    if len(sys.argv) > 4:                      # still frames for checking: make-promo.py ... t1,t2,...
        for s in sys.argv[4].split(","):
            frame(float(s)).save(f"{HERE}/still_{s}.png")
        sys.exit()
    ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                           "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", OUT], stdin=subprocess.PIPE)
    n = int(DUR * FPS)
    for i in range(n):
        ff.stdin.write(frame(i / FPS).tobytes())
    ff.stdin.close(); ff.wait(); print("done", OUT, n, "frames")
