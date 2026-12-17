# Run from the repo root: python3 tools/brand_build.py  (needs: pip install fonttools brotli uharfbuzz; npm i @fontsource/sora)
"""TOWEL PRO identity assets: symbol (Concept A, Interlocking TP), outlined Sora Bold wordmark,
and the ten logo versions as standalone SVG files (no fonts needed to display them)."""
import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

NAVY = '#102747'; NAVY600 = '#1F3D6B'; BLUE = '#1769C2'; AMBER = '#E8A735'; WHITE = '#FFFFFF'
SORA = './node_modules/@fontsource/sora/files/sora-latin-700-normal.woff2'

# ---------- symbol ----------
def symbol(bg=NAVY, t=WHITE, p=AMBER, gap=None, tile=True, sw=6, rx=11):
    gap = gap or bg
    g = (f'<path d="M30 6.5V41.5" stroke="{p}" stroke-width="{sw}"/>'
         f'<path d="M30 9.5H33A8 8 0 0 1 33 25.5H30" fill="none" stroke="{p}" stroke-width="{sw}"/>'
         f'<path d="M25.5 15H35" stroke="{gap}" stroke-width="{sw + 4}"/>'
         f'<path d="M6.5 15H35" stroke="{t}" stroke-width="{sw}"/>'
         f'<path d="M15 15V41.5" stroke="{t}" stroke-width="{sw}"/>')
    g = f'<g fill="none" stroke-linecap="butt" stroke-linejoin="miter">{g}</g>'
    return (f'<rect width="48" height="48" rx="{rx}" fill="{bg}"/>' if tile else '') + g

# Favicon: same drawing, heavier threads and a tighter corner so it survives 16 px.
def favicon_symbol():
    g = (f'<path d="M30.5 6V42" stroke="{AMBER}" stroke-width="7.5"/>'
         f'<path d="M30.5 9.75H33A8.25 8.25 0 0 1 33 26.25H30.5" fill="none" stroke="{AMBER}" stroke-width="7.5"/>'
         f'<path d="M25 15.5H36" stroke="{NAVY}" stroke-width="11"/>'
         f'<path d="M5 15.5H36" stroke="{WHITE}" stroke-width="7.5"/>'
         f'<path d="M14.5 15.5V42" stroke="{WHITE}" stroke-width="7.5"/>')
    return f'<rect width="48" height="48" rx="9" fill="{NAVY}"/><g fill="none">{g}</g>'

# ---------- wordmark: Sora Bold, +6% tracking, outlined ----------
_font = TTFont(SORA)
UPEM = _font['head'].unitsPerEm
_blob = hb.Blob.from_file_path(SORA.replace('.woff2', '.woff')) if False else None

def wordmark_path(text='TOWEL PRO', size=30, tracking=0.06, x0=0.0, y_base=0.0):
    data = open(SORA, 'rb').read()
    # harfbuzz reads woff2 only via fontTools: save a temporary ttf
    import io
    buf = io.BytesIO(); f = TTFont(io.BytesIO(data)); f.flavor = None; f.save(buf)
    face = hb.Face(buf.getvalue()); font = hb.Font(face)
    b = hb.Buffer(); b.add_str(text); b.guess_segment_properties()
    hb.shape(font, b, {'kern': True, 'liga': False})
    gs = f.getGlyphSet(); order = f.getGlyphOrder()
    scale = size / UPEM; track = tracking * UPEM
    x = 0; d = []
    for info, pos in zip(b.glyph_infos, b.glyph_positions):
        name = order[info.codepoint]
        pen = SVGPathPen(gs)
        tp = TransformPen(pen, (scale, 0, 0, -scale, x0 + (x + pos.x_offset) * scale, y_base - pos.y_offset * scale))
        gs[name].draw(tp)
        d.append(pen.getCommands())
        x += pos.x_advance + track
    width = (x - track) * scale
    cap = f['OS/2'].sCapHeight * scale
    return ' '.join(c for c in d if c), width, cap

def stitch(x, y, w, color=AMBER, h=2.2, dash=6, gapw=4):
    return f'<path d="M{x:.2f} {y:.2f}H{x + w:.2f}" stroke="{color}" stroke-width="{h}" stroke-dasharray="{dash} {gapw}" fill="none"/>'

def svgdoc(w, h, inner, label='TOWEL PRO'):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.2f} {h:.2f}" width="{w:.0f}" height="{h:.0f}" role="img" aria-label="{label}">{inner}</svg>'

def horizontal(text_color=NAVY, sym=None, with_stitch=True, stitch_color=AMBER, pad=0):
    sym = sym or symbol()
    size = 30
    d, w, cap = wordmark_path(size=size)
    gap = 16
    base = 24 + cap / 2 - (3 if with_stitch else 0)   # optical centre of caps (+ stitch) on the symbol
    tx = 48 + gap
    inner = f'<g>{sym}</g><path d="{d}" fill="{text_color}" transform="translate({tx} 0)"/>'
    if with_stitch:
        inner += stitch(tx, base + 7.5, w, stitch_color)
    # re-base glyphs: wordmark_path drew at y_base=0, so shift
    inner = inner.replace(f'transform="translate({tx} 0)"', f'transform="translate({tx} {base:.2f})"')
    return svgdoc(tx + w + pad, 48, inner)

def stacked(text_color=NAVY, sym=None):
    sym = sym or symbol()
    size = 22
    d, w, cap = wordmark_path(size=size)
    W = max(w, 96); sx = (W - 96) / 2 + 0
    sym_g = f'<g transform="translate({(W - 96) / 2:.2f} 0) scale(2)">{sym}</g>'
    base = 96 + 18 + cap
    inner = sym_g + f'<path d="{d}" fill="{text_color}" transform="translate({(W - w) / 2:.2f} {base:.2f})"/>' + stitch((W - w) / 2, base + 7, w)
    return svgdoc(W, base + 10, inner)

def app_icon(size=1024):
    # full-bleed square (platforms round the corners themselves); symbol drawn larger, centred
    inner = f'<rect width="48" height="48" fill="{NAVY}"/><g transform="translate(6 6) scale(0.75)">{symbol(tile=False)}</g>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="{size}" height="{size}" role="img" aria-label="TOWEL PRO">{inner}</svg>'

DARK_SYM = lambda: symbol(bg=NAVY600)   # on navy grounds the tile steps up one shade so the square stays visible
FILES = {
    'logo-primary.svg': lambda: horizontal(NAVY),                                    # 1 primary, 6 light background
    'symbol.svg': lambda: svgdoc(48, 48, symbol()),                                  # 2 compact
    'logo-horizontal-tight.svg': lambda: horizontal(NAVY, with_stitch=False),        # 3 horizontal (no stitch line)
    'logo-stacked.svg': lambda: stacked(NAVY),                                       # 4 stacked
    'logo-mono-navy.svg': lambda: horizontal(NAVY, sym=symbol(bg=NAVY, t=WHITE, p=WHITE), stitch_color=NAVY),   # 5 one colour
    'logo-mono-white.svg': lambda: horizontal(WHITE, sym=symbol(bg=WHITE, t=NAVY, p=NAVY), stitch_color=WHITE),
    'logo-primary-dark.svg': lambda: horizontal(WHITE, sym=DARK_SYM()),             # 7 dark background
    'symbol-dark.svg': lambda: svgdoc(48, 48, DARK_SYM()),
    'app-icon.svg': lambda: app_icon(),                                              # 8 app icon
    'favicon.svg': lambda: svgdoc(48, 48, favicon_symbol()),                         # 9 favicon
    'logo-header.svg': lambda: horizontal(WHITE, sym=DARK_SYM(), with_stitch=False), # 10 small header
}

if __name__ == '__main__':
    import os
    out = './public/brand'
    for old in os.listdir(out): os.remove(os.path.join(out, old))
    for name, fn in FILES.items():
        open(os.path.join(out, name), 'w').write(fn())
    print(sorted(os.listdir(out)))
