"""Obdelava slike: dodajanje črt (barv) in teksta za meme."""
import io
import re
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps

DEJAVU = "/usr/share/fonts/truetype/dejavu/"
LIBERATION = "/usr/share/fonts/truetype/liberation/"
WINFONTS = "C:/Windows/Fonts/"
# (krepko, ležeče) -> seznam možnih datotek s pisavo
FONT_FILES = {
    (True, False): [DEJAVU + "DejaVuSans-Bold.ttf", LIBERATION + "LiberationSans-Bold.ttf",
                    WINFONTS + "verdanab.ttf"],
    (False, False): [DEJAVU + "DejaVuSans.ttf", LIBERATION + "LiberationSans-Regular.ttf",
                     WINFONTS + "verdana.ttf"],
    (True, True): [DEJAVU + "DejaVuSans-BoldOblique.ttf", LIBERATION + "LiberationSans-BoldItalic.ttf",
                   WINFONTS + "verdanaz.ttf"],
    (False, True): [DEJAVU + "DejaVuSans-Oblique.ttf", LIBERATION + "LiberationSans-Italic.ttf",
                    WINFONTS + "verdanai.ttf"],
}
MAX_WIDTH = 1200
BAR_RATIO = 0.20       # višina črte glede na širino slike
OVERLAY_RATIO = 0.30   # višina območja za tekst na sliki (brez črt), glede na višino slike
LINE_HEIGHT = 1.15
FORMATS = {"none", "top", "bottom", "both"}

WHITE = (255, 255, 255)
BLACK = (0, 0, 0)
HEX = re.compile(r"^#[0-9a-fA-F]{6}$")


def parse_color(value, default):
    value = (value or "").strip()
    if HEX.match(value):
        return tuple(int(value[i:i + 2], 16) for i in (1, 3, 5))
    return default


def outline_for(rgb):
    """Svetel tekst dobi črn rob, temen tekst bel rob."""
    luminance = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]
    return BLACK if luminance > 110 else WHITE


@lru_cache(maxsize=256)
def load_font(size, bold=True, italic=False):
    key = (bool(bold), bool(italic))
    others = [p for k, files in FONT_FILES.items() if k != key for p in files]
    for path in FONT_FILES[key] + others:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default(size=size)


def wrap_text(draw, text, font, max_width):
    lines, current = [], ""
    for word in text.split():
        candidate = f"{current} {word}".strip()
        if not current or draw.textlength(candidate, font=font) <= max_width:
            current = candidate
        else:
            lines.append(current)
            current = word
    if current:
        lines.append(current)
    return lines


def fit_text(draw, text, max_w, max_h, start_size, bold, italic):
    """Zmanjšuje pisavo, dokler se tekst ne prilega v območje."""
    size = start_size
    while size > 10:
        font = load_font(size, bold, italic)
        lines = wrap_text(draw, text, font, max_w)
        height = len(lines) * int(size * LINE_HEIGHT)
        if height <= max_h and all(draw.textlength(l, font=font) <= max_w for l in lines):
            return font, lines, size
        size -= 2
    font = load_font(10, bold, italic)
    return font, wrap_text(draw, text, font, max_w), 10


def draw_text(draw, text, width, y0, region_h, align, color, outline, style):
    """Nariše tekst v območje [y0, y0 + region_h]. align: top | center | bottom."""
    if not text:
        return
    bold = style.get("bold", True)
    italic = style.get("italic", False)
    text = text.upper()
    max_w = int(width * 0.86)

    manual = style.get("size")
    if manual:  # velikost je izbral uporabnik
        size = int(manual)
        font = load_font(size, bold, italic)
        lines = wrap_text(draw, text, font, max_w)
    else:       # samodejna velikost
        start = max(20, width // 11)
        font, lines, size = fit_text(draw, text, max_w, int(region_h * 0.82), start, bold, italic)

    line_h = int(size * LINE_HEIGHT)
    total = line_h * len(lines)
    margin = max(4, int(width * 0.015))
    if align == "top":
        y = y0 + margin
    elif align == "bottom":
        y = y0 + region_h - margin - total
    else:
        y = y0 + (region_h - total) // 2

    stroke = max(2, int(size * 0.07)) if outline else 0
    for i, line in enumerate(lines):
        cy = y + i * line_h + line_h / 2
        if style.get("underline"):
            tw = draw.textlength(line, font=font)
            x0 = (width - tw) / 2
            thick = max(2, size // 14)
            uy = cy + size * 0.42
            if outline:
                draw.rectangle((x0 - stroke, uy - stroke, x0 + tw + stroke, uy + thick + stroke),
                               fill=outline)
            draw.rectangle((x0, uy, x0 + tw, uy + thick), fill=color)
        draw.text((width / 2, cy), line, font=font, fill=color, anchor="mm",
                  stroke_width=stroke, stroke_fill=outline)


def make_meme(data, fmt="none", top="", bottom="", top_bar=None, bottom_bar=None,
              top_style=None, bottom_style=None):
    """Sprejme bajte slike, vrne PNG bajte mema.

    fmt: "top" (črta zgoraj), "bottom" (črta spodaj), "both" (obe črti),
         "none" (brez črt, tekst na sliki).
    *_style: slovar z ključi color (#rrggbb), size (px ali None = samodejno),
         bold, italic, underline.
    """
    try:
        img = Image.open(io.BytesIO(data))
        img.load()
    except Exception as exc:
        raise ValueError("Datoteka ni veljavna slika.") from exc

    img = ImageOps.exif_transpose(img).convert("RGB")
    if img.width > MAX_WIDTH:
        img.thumbnail((MAX_WIDTH, 10000))
    width, height = img.size

    top_style = top_style or {}
    bottom_style = bottom_style or {}

    if fmt not in FORMATS:
        fmt = "none"
    has_top = fmt in ("top", "both")
    has_bottom = fmt in ("bottom", "both")

    if has_top or has_bottom:
        bar_h = round(width * BAR_RATIO)
        total_h = height + (bar_h if has_top else 0) + (bar_h if has_bottom else 0)
        canvas = Image.new("RGB", (width, total_h), WHITE)
        y_img = bar_h if has_top else 0
        canvas.paste(img, (0, y_img))
        draw = ImageDraw.Draw(canvas)

        if has_top:
            draw.rectangle((0, 0, width, bar_h - 1), fill=parse_color(top_bar, WHITE))
            draw_text(draw, top, width, 0, bar_h, "center",
                      parse_color(top_style.get("color"), BLACK), None, top_style)
        if has_bottom:
            y0 = y_img + height
            draw.rectangle((0, y0, width, y0 + bar_h - 1), fill=parse_color(bottom_bar, WHITE))
            draw_text(draw, bottom, width, y0, bar_h, "center",
                      parse_color(bottom_style.get("color"), BLACK), None, bottom_style)
    else:
        canvas = img
        draw = ImageDraw.Draw(canvas)
        region_h = int(height * OVERLAY_RATIO)
        tc = parse_color(top_style.get("color"), WHITE)
        bc = parse_color(bottom_style.get("color"), WHITE)
        draw_text(draw, top, width, 0, region_h, "top", tc, outline_for(tc), top_style)
        draw_text(draw, bottom, width, height - region_h, region_h, "bottom",
                  bc, outline_for(bc), bottom_style)

    out = io.BytesIO()
    canvas.save(out, format="PNG")
    return out.getvalue()
