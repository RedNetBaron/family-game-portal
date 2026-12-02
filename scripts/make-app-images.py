"""Builds the home screen icons and iPhone splash screens from public/logo.png.

Run from the repo root: python3 scripts/make-app-images.py  (needs Pillow and the Inter font).
"""
from PIL import Image, ImageDraw, ImageFont, ImageFilter

BG = (20, 16, 12)
GLOW = (90, 48, 16)
GOLD = (245, 181, 68)
ORANGE = (226, 103, 42)
LOGO = Image.open('public/logo.png').convert('RGBA')
FONT = '/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf'

# iPhone portrait screen sizes in device pixels, with their CSS size and pixel ratio.
SPLASH = [
    (1320, 2868, 440, 956, 3), (1206, 2622, 402, 874, 3), (1290, 2796, 430, 932, 3),
    (1179, 2556, 393, 852, 3), (1284, 2778, 428, 926, 3), (1170, 2532, 390, 844, 3),
    (1080, 2340, 360, 780, 3), (1125, 2436, 375, 812, 3), (1242, 2688, 414, 896, 3),
    (828, 1792, 414, 896, 2), (1242, 2208, 414, 736, 3), (750, 1334, 375, 667, 2),
]


def glow_bg(w, h, cy):
    """Black-brown background with a warm orange glow behind the logo."""
    im = Image.new('RGB', (w, h), BG)
    d = ImageDraw.Draw(im)
    r = int(min(w, h) * 0.55)
    cx = w // 2
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=GLOW)
    return im.filter(ImageFilter.GaussianBlur(r * 0.45))


def paste_logo(im, size, cx, cy):
    logo = LOGO.resize((size, size), Image.LANCZOS)
    im.paste(logo, (cx - size // 2, cy - size // 2), logo)


def icon(size, logo_frac, path):
    im = glow_bg(size, size, size // 2)
    paste_logo(im, int(size * logo_frac), size // 2, size // 2)
    im.save(path, optimize=True)


icon(512, 0.78, 'public/icon-maskable-512.png')   # safe zone is the middle 80%
icon(192, 0.78, 'public/icon-maskable-192.png')
icon(180, 0.92, 'public/apple-touch-icon.png')

for w, h, cw, ch, ratio in SPLASH:
    cy = int(h * 0.42)
    im = glow_bg(w, h, cy)
    paste_logo(im, int(w * 0.62), w // 2, cy)
    d = ImageDraw.Draw(im)
    font = ImageFont.truetype(FONT, int(w * 0.085))
    text = 'Family Games'
    tw = d.textlength(text, font=font)
    ty = cy + int(w * 0.36)
    d.text(((w - tw) / 2, ty), text, font=font, fill=GOLD)
    bar_w, bar_h = int(w * 0.22), max(4, int(w * 0.008))
    by = ty + int(w * 0.13)
    d.rounded_rectangle(((w - bar_w) // 2, by, (w + bar_w) // 2, by + bar_h), radius=bar_h // 2, fill=ORANGE)
    im.save(f'public/splash/splash-{w}x{h}.png', optimize=True)
    print(f'<link rel="apple-touch-startup-image" href="/splash/splash-{w}x{h}.png" media="(device-width: {cw}px) and (device-height: {ch}px) and (-webkit-device-pixel-ratio: {ratio}) and (orientation: portrait)" />')
