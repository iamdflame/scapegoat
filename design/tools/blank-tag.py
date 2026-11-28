# Paints the printed ID off a photo's ear tag: each column of the text box is filled with the tag's own
# colour sampled just below the text (keeps the tag's shading), feathered and given the photo's grain.
import sys, random
from PIL import Image, ImageDraw, ImageFilter
def blank(src, out, poly, below=7):
    im = Image.open(src).convert('RGB'); px = im.load()
    xs = [p[0] for p in poly]; x0, x1 = min(xs) - 2, max(xs) + 2
    def edge(a, b, x):  # y on segment a-b at x
        (ax, ay), (bx, by) = a, b
        return ay + (by - ay) * (x - ax) / (bx - ax) if bx != ax else ay
    tl, tr, br, bl = poly
    patch = im.copy(); pp = patch.load()
    for x in range(x0, x1 + 1):
        top = edge(tl, tr, x) - 3; bot = edge(bl, br, x) + 3
        sy = int(bot + below)
        c = [sorted(px[x + dx, sy + dy][k] for dx in (-2, 0, 2) for dy in (0, 3))[3] for k in range(3)]
        for y in range(int(top), int(bot) + 1):
            n = random.gauss(0, 2.2)
            pp[x, y] = tuple(max(0, min(255, int(c[k] + n))) for k in range(3))
    mask = Image.new('L', im.size, 0); d = ImageDraw.Draw(mask)
    d.polygon([(tl[0] - 3, tl[1] - 4), (tr[0] + 3, tr[1] - 4), (br[0] + 3, br[1] + 4), (bl[0] - 3, bl[1] + 4)], fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(2.2))
    patch = patch.filter(ImageFilter.GaussianBlur(0.8))
    im.paste(patch, (0, 0), mask); im.save(out, quality=94)
blank('design/art/v2/hero.jpg', 'design/art/v2/hero-blank.jpg', [(2240, 430), (2412, 417), (2414, 458), (2242, 469)])
blank('design/art/v2/fence.jpg', 'design/art/v2/fence-blank.jpg', [(2381, 328), (2511, 318), (2512, 347), (2383, 358)])
blank('design/art/v2/asleep.jpg', 'design/art/v2/asleep-blank.jpg', [(2347, 827), (2510, 797), (2511, 838), (2349, 867)])
print('ok')
