"""Generate the desktop app icon (1024px). Original artwork: sun, fields, one wheat sprig."""
import math
from PIL import Image, ImageDraw

S = 1024
SS = 2  # supersample for smooth edges
W = S * SS

img = Image.new("RGBA", (W, W), (0, 0, 0, 0))
draw = ImageDraw.Draw(img)


def lerp(a, b, t):
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b))


# Rounded square background, dawn green gradient.
top = (52, 92, 66)
bottom = (26, 49, 34)
grad = Image.new("RGBA", (W, W))
gd = ImageDraw.Draw(grad)
for y in range(W):
    gd.line([(0, y), (W, y)], fill=lerp(top, bottom, y / (W - 1)) + (255,))
mask = Image.new("L", (W, W), 0)
ImageDraw.Draw(mask).rounded_rectangle([0, 0, W - 1, W - 1], radius=200 * SS, fill=255)
img.paste(grad, (0, 0), mask)
draw = ImageDraw.Draw(img)

# Sun.
sun = (241, 217, 164, 255)
draw.ellipse([(712 - 108) * SS, (286 - 108) * SS, (712 + 108) * SS, (286 + 108) * SS], fill=sun)
draw.ellipse([(712 - 136) * SS, (286 - 136) * SS, (712 + 136) * SS, (286 + 136) * SS],
             outline=(241, 217, 164, 60), width=9 * SS)

# Distant hills.
draw.polygon([(0, 790 * SS), (230 * SS, 650 * SS), (470 * SS, 820 * SS), (700 * SS, 690 * SS),
              (1024 * SS, 820 * SS), (1024 * SS, 1024 * SS), (0, 1024 * SS)],
             fill=(63, 106, 75, 255))
draw.polygon([(0, 880 * SS), (300 * SS, 760 * SS), (560 * SS, 900 * SS), (820 * SS, 780 * SS),
              (1024 * SS, 870 * SS), (1024 * SS, 1024 * SS), (0, 1024 * SS)],
             fill=(38, 72, 49, 255))

# Wheat sprig.
stem = (239, 226, 184, 255)
grain = (233, 201, 134, 255)


def capsule(x1, y1, x2, y2, width, fill):
    draw.line([x1 * SS, y1 * SS, x2 * SS, y2 * SS], fill=fill, width=width * SS)
    r = width / 2 * SS
    for x, y in ((x1, y1), (x2, y2)):
        draw.ellipse([x * SS - r, y * SS - r, x * SS + r, y * SS + r], fill=fill)


def leaf(cx, cy, rx, ry, angle, fill):
    pts = []
    for i in range(28):
        t = 2 * math.pi * i / 28
        x, y = rx * math.cos(t), ry * math.sin(t)
        pts.append(((cx + x * math.cos(angle) - y * math.sin(angle)) * SS,
                    (cy + x * math.sin(angle) + y * math.cos(angle)) * SS))
    draw.polygon(pts, fill=fill)


capsule(470, 872, 470, 306, 18, stem)
leaf(396, 710, 96, 26, -0.95, stem)
leaf(548, 748, 90, 24, 0.95, stem)

for i in range(6):
    y = 580 - i * 44
    spread = 44 - i * 2
    leaf(470 - spread - 24, y - 14, 36, 15, -0.62, grain)
    leaf(470 + spread + 24, y - 14, 36, 15, 0.62, grain)
leaf(470, 292, 22, 46, 0, grain)

img = img.resize((S, S), Image.LANCZOS)
img.save("tools/app-icon.png")
print("wrote tools/app-icon.png", img.size)
