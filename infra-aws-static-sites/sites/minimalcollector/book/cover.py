"""Generate the edition's cover using our studio chair study and brand type."""
from io import BytesIO
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageOps

SITE = Path(__file__).resolve().parents[1]
DIST = SITE / "dist"
OUT = DIST / "books/next-home"
WIDTH, HEIGHT = 1600, 2500
PAPER = (190, 213, 227)
INK = (22, 43, 49)

def font(size, weight):
    face = TTFont(DIST / "guides/system/font.woff2")
    if "fvar" in face:
        face = instantiateVariableFont(face, {"wght": weight})
    face.flavor = None
    raw = BytesIO()
    face.save(raw)
    return ImageFont.truetype(BytesIO(raw.getvalue()), size)

def main():
    img = Image.new("RGB", (WIDTH, HEIGHT), PAPER)
    draw = ImageDraw.Draw(img)
    margin = 115
    small = font(37, 560)
    title = font(203, 680)
    draw.text((margin, 104), "미니멀모음", font=small, fill=INK)
    draw.text((WIDTH-margin, 104), "생활 에세이", font=small, fill=INK, anchor="ra")
    draw.line((margin, 210, WIDTH-margin, 210), fill=INK, width=3)
    for i, line in enumerate(("다음 집에도", "가져갈 것")):
        draw.text((margin-13, 281+i*214), line, font=title, fill=INK, stroke_width=0)
    draw.text((margin, 827), "가방과 책상과 서랍에서 찾는 생활의 기준", font=font(46, 510), fill=INK)
    study = Image.open(DIST / "exhibits/objects-3.webp").convert("RGB")
    red, green, blue = study.split()
    # The warm wood separates from the neutral studio backdrop in this colour plate.
    color_plate = ImageChops.subtract(red, blue).point(lambda v: max(0, min(255, (v-26)*3.25)))
    shadows = ImageOps.invert(ImageOps.grayscale(study)).point(lambda v: max(0, (v-76)*0.9))
    plate = ImageChops.lighter(color_plate, shadows)
    plate = ImageOps.fit(plate, (1440, 1165), method=Image.Resampling.LANCZOS)
    inked = ImageOps.colorize(plate, PAPER, (33,60,66))
    img.paste(inked, ((WIDTH-inked.width)//2, 1020))
    draw.line((margin, 2270, WIDTH-margin, 2270), fill=INK, width=3)
    draw.text((margin, 2324), "MINIMAL COLLECTOR", font=small, fill=INK)
    draw.text((WIDTH-margin, 2324), "초판   2026", font=small, fill=INK, anchor="ra")
    OUT.mkdir(parents=True, exist_ok=True)
    img.save(OUT / "cover.jpg", quality=92, optimize=True, dpi=(300,300))

if __name__ == "__main__":
    main()
