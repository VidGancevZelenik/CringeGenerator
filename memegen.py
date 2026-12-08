"""Obdelava slike: dodajanje zgornjega in spodnjega teksta (klasičen meme)."""
import io
import os

from PIL import Image, ImageDraw, ImageFont, ImageOps

FONT_CANDIDATES = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    "C:/Windows/Fonts/impact.ttf",
    "/Library/Fonts/Impact.ttf",
]
MAX_WIDTH = 1200


def load_font(size):
    for path in FONT_CANDIDATES:
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    try:
        return ImageFont.load_default(size=size)
    except TypeError:
        return ImageFont.load_default()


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


def fit_text(draw, text, max_width, start_size, max_lines=3):
    """Zmanjšuje velikost pisave, dokler se tekst ne prilega sliki."""
    size = start_size
    while size > 12:
        font = load_font(size)
        lines = wrap_text(draw, text, font, max_width)
        fits = all(draw.textlength(line, font=font) <= max_width for line in lines)
        if len(lines) <= max_lines and fits:
            return font, lines, size
        size -= 2
    font = load_font(12)
    return font, wrap_text(draw, text, font, max_width), 12


def draw_block(draw, lines, font, size, img_width, y, stroke):
    line_height = int(size * 1.15)
    for line in lines:
        x = (img_width - draw.textlength(line, font=font)) / 2
        draw.text(
            (x, y), line, font=font, fill="white",
            stroke_width=stroke, stroke_fill="black",
        )
        y += line_height
    return line_height


def make_meme(data: bytes, top: str, bottom: str) -> bytes:
    """Sprejme bajte slike, vrne PNG bajte mema."""
    try:
        img = Image.open(io.BytesIO(data))
        img.load()
    except Exception as exc:
        raise ValueError("Datoteka ni veljavna slika.") from exc

    img = ImageOps.exif_transpose(img).convert("RGB")
    if img.width > MAX_WIDTH:
        img.thumbnail((MAX_WIDTH, 10000))

    draw = ImageDraw.Draw(img)
    width, height = img.size
    margin = max(6, int(height * 0.02))
    max_text_width = int(width * 0.94)
    start_size = max(20, width // 11)

    top, bottom = top.upper(), bottom.upper()

    if top:
        font, lines, size = fit_text(draw, top, max_text_width, start_size)
        draw_block(draw, lines, font, size, width, margin, max(2, size // 12))
    if bottom:
        font, lines, size = fit_text(draw, bottom, max_text_width, start_size)
        total = len(lines) * int(size * 1.15)
        draw_block(draw, lines, font, size, width, height - margin - total, max(2, size // 12))

    out = io.BytesIO()
    img.save(out, format="PNG")
    return out.getvalue()
