"""Put a doctor's logo on the top-left corner of a design image.

Pure functions: no network, no database, no storage. Pillow only.
The logo must be a PNG (transparent background recommended). The logo is
scaled to LOGO_WIDTH_RATIO of the design width, and placed MARGIN_RATIO of
the design width away from the top and from the left edge.

Contrast: the logo colors are compared with the average color of the design
area under it (WCAG contrast ratio). When most of the logo is hard to read
(ratio below MIN_CONTRAST), a thin outline (stroke) that follows the logo
shape is drawn around it: white around dark logos, dark around light logos.
When the contrast is already fine, nothing is added.
"""

import io
import logging

from PIL import Image, ImageFilter, UnidentifiedImageError

logger = logging.getLogger(__name__)

LOGO_WIDTH_RATIO = 0.10
MARGIN_RATIO = 0.03
MAX_LOGO_BYTES = 2 * 1024 * 1024
MAX_LOGO_PIXELS = 4000 * 4000

MIN_CONTRAST = 3.0          # WCAG ratio a logo pixel needs against the background
MIN_READABLE_SHARE = 0.6    # share of logo pixels that must pass, else add an outline
STROKE_RATIO = 0.05         # outline thickness, as a share of the logo height
MIN_STROKE_PX = 2
STROKE_COLORS = {"light": (255, 255, 255), "dark": (20, 20, 20)}

_LINEAR = [
    (c / 255 / 12.92) if c / 255 <= 0.04045 else (((c / 255) + 0.055) / 1.055) ** 2.4
    for c in range(256)
]


class LogoError(ValueError):
    """The logo file is not usable."""


def _luminance(r: int, g: int, b: int) -> float:
    return 0.2126 * _LINEAR[r] + 0.7152 * _LINEAR[g] + 0.0722 * _LINEAR[b]


def _ratio(a: float, b: float) -> float:
    high, low = max(a, b), min(a, b)
    return (high + 0.05) / (low + 0.05)


def _open_logo(logo_bytes: bytes) -> Image.Image:
    if not logo_bytes:
        raise LogoError("The logo file is empty.")
    if len(logo_bytes) > MAX_LOGO_BYTES:
        raise LogoError("The logo must not exceed 2 MB.")
    try:
        logo = Image.open(io.BytesIO(logo_bytes))
        if logo.format != "PNG":
            raise LogoError("The logo must be a PNG image.")
        if logo.width * logo.height > MAX_LOGO_PIXELS:
            raise LogoError("The logo image is too large.")
        logo.load()
    except (UnidentifiedImageError, OSError) as error:
        raise LogoError("The logo is not a valid PNG image.") from error
    return logo.convert("RGBA")


def validate_logo(logo_bytes: bytes) -> None:
    """Raise LogoError when the bytes are not a usable PNG logo."""
    _open_logo(logo_bytes)


def _background_luminance(design: Image.Image, box: tuple[int, int, int, int]) -> float:
    region = design.crop(box).convert("RGB")
    region.thumbnail((24, 24))
    pixels = list(region.getdata())
    if not pixels:
        return 1.0
    return sum(_luminance(*p) for p in pixels) / len(pixels)


def _logo_luminances(logo: Image.Image) -> list[float]:
    return [
        _luminance(r, g, b)
        for r, g, b, a in logo.getdata()
        if a >= 128
    ]


def contrast_report(design: Image.Image, logo: Image.Image, x: int, y: int) -> dict:
    """How readable the logo is at (x, y). Keys: ratio, readable_share, needs_stroke,
    stroke ('light' or 'dark' when an outline is needed)."""
    box = (x, y, min(design.width, x + logo.width), min(design.height, y + logo.height))
    background = _background_luminance(design, box)
    lums = _logo_luminances(logo)
    if not lums:
        return {"ratio": None, "readable_share": 1.0, "needs_stroke": False, "stroke": None}
    mean_logo = sum(lums) / len(lums)
    share = sum(1 for lum in lums if _ratio(lum, background) >= MIN_CONTRAST) / len(lums)
    needs = share < MIN_READABLE_SHARE
    stroke = None
    if needs:
        light_gain = _ratio(mean_logo, 1.0)     # white outline
        dark_gain = _ratio(mean_logo, 0.01)     # near-black outline
        stroke = "light" if light_gain >= dark_gain else "dark"
    return {
        "ratio": round(_ratio(mean_logo, background), 2),
        "readable_share": round(share, 2),
        "needs_stroke": needs,
        "stroke": stroke,
    }


SUPERSAMPLE = 4


def _disc_offsets(radius: int) -> list[tuple[int, int]]:
    return [(dx, dy) for dy in range(-radius, radius + 1) for dx in range(-radius, radius + 1)
            if dx * dx + dy * dy <= radius * radius]


def _build_outline(base_logo: Image.Image, size: tuple[int, int], thickness: int,
                   color: tuple[int, int, int]) -> tuple[Image.Image, int]:
    """Outline layer: the logo shape grown by `thickness` px with a true round (disc)
    kernel, drawn at 4x size and shrunk with LANCZOS so the edge is smooth."""
    from PIL import ImageChops

    k = SUPERSAMPLE
    pad = thickness + 2
    big = base_logo.resize((size[0] * k, size[1] * k), Image.LANCZOS).getchannel("A")
    shape = big.point(lambda v: 255 if v > 100 else 0)   # solid shape, no soft halo
    canvas = Image.new("L", (shape.width + 2 * pad * k, shape.height + 2 * pad * k), 0)
    canvas.paste(shape, (pad * k, pad * k))
    radius = thickness * k
    grown = canvas
    for dx, dy in _disc_offsets(radius):
        if dx == 0 and dy == 0:
            continue
        grown = ImageChops.lighter(grown, ImageChops.offset(canvas, dx, dy))
    small = grown.resize((size[0] + 2 * pad, size[1] + 2 * pad), Image.LANCZOS)
    layer = Image.new("RGBA", small.size, (*color, 0))
    layer.putalpha(small)
    return layer, pad


def apply_logo_with_info(
    image_bytes: bytes, logo_bytes: bytes, auto_contrast: bool = True
) -> tuple[bytes, dict]:
    """Return (PNG bytes, info). info['needs_stroke'] tells if an outline was added."""
    logo = _open_logo(logo_bytes)
    try:
        design = Image.open(io.BytesIO(image_bytes))
        design.load()
    except (UnidentifiedImageError, OSError) as error:
        raise LogoError("The design image could not be read.") from error
    design = design.convert("RGBA")

    width, height = design.size
    margin = max(1, round(width * MARGIN_RATIO))
    target_width = max(1, round(width * LOGO_WIDTH_RATIO))
    target_height = max(1, round(logo.height * target_width / logo.width))
    # Never let the logo run off a very small image.
    target_width = min(target_width, max(1, width - margin))
    target_height = min(target_height, max(1, height - margin))
    base_logo = logo
    logo = logo.resize((target_width, target_height), Image.LANCZOS)

    info = contrast_report(design, logo, margin, margin) if auto_contrast else {
        "ratio": None, "readable_share": None, "needs_stroke": False, "stroke": None}
    if info["needs_stroke"]:
        thickness = max(MIN_STROKE_PX, round(target_height * STROKE_RATIO))
        outline, pad = _build_outline(base_logo, (target_width, target_height),
                                      thickness, STROKE_COLORS[info["stroke"]])
        left, top = margin - pad, margin - pad
        if left < 0 or top < 0:   # tiny image: cut the part outside the picture
            outline = outline.crop((max(0, -left), max(0, -top), outline.width, outline.height))
            left, top = max(0, left), max(0, top)
        design.alpha_composite(outline, dest=(left, top))

    design.alpha_composite(logo, dest=(margin, margin))
    output = io.BytesIO()
    design.convert("RGB").save(output, format="PNG")
    return output.getvalue(), info


def apply_logo(image_bytes: bytes, logo_bytes: bytes, auto_contrast: bool = True) -> bytes:
    """Return the design as PNG bytes with the logo on the top-left corner."""
    return apply_logo_with_info(image_bytes, logo_bytes, auto_contrast)[0]


def apply_logo_safe(
    image_bytes: bytes, extension: str, logo_bytes: bytes | None
) -> tuple[bytes, str]:
    """Never raises. Returns (bytes, extension); the original when there is no
    logo or anything goes wrong, so a paid generation is never lost."""
    if not logo_bytes:
        return image_bytes, extension
    try:
        return apply_logo(image_bytes, logo_bytes), "png"
    except Exception:
        logger.warning("Could not add the logo; using the image without it.",
                       exc_info=True)
        return image_bytes, extension
