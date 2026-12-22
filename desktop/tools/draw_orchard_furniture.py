"""Draw the orchard collection atlas. Run with Pillow from the repository root."""

import json
import math
import sys
from pathlib import Path

from PIL import Image, ImageColor, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from learning_calendar.assistant_home import CATALOG
from learning_calendar.room_furniture import ROOM_COLLECTIONS

SIZE = 72
COLUMNS = 18
ASSETS = ROOT / "desktop" / "src" / "assets"

# Each column is a piece in the order of FORMS. Each recipe picks its silhouette,
# dimensions and trim. The set palette supplies the materials and themed props.
FORMS = ("arch", "clock", "shelf", "mirror", "lamp", "teapot", "planter", "terrarium",
         "armchair", "daybed", "tea-table", "stool", "mosaic")
SET_ART = {
    "apple-blossom":     ("3010210462045", "#b95b72", "#edc195", "#8bad81", "blossom"),
    "lemon-tea":         ("1503521704302", "#d1a952", "#fff0a9", "#648e76", "lemon"),
    "plum-jam":          ("4626133556714", "#9c567d", "#fab09b", "#7873a6", "plum"),
    "cozy-cocoa":        ("6204762315027", "#986552", "#e8b178", "#7b3e48", "cocoa"),
    "butter-toast":      ("0442315021451", "#bd8358", "#ffe0a6", "#ad6954", "toast"),
    "cotton-cloud":      ("7137056043263", "#8aabd0", "#eaf0ff", "#e9aeca", "cloud"),
    "clover-yard":       ("5701647137435", "#7b9b61", "#ecce87", "#83c3a5", "clover"),
    "fox-picnic":        ("2056402574656", "#bc6a44", "#ffe0a7", "#5f887c", "fox"),
    "milk-glass":        ("5637540010567", "#a1a6cf", "#fff5e9", "#b57494", "milk"),
    "honey-drawer":      ("4361665741400", "#cc8d42", "#ffe3a0", "#a27650", "honey"),
    "ribbon-post":       ("1265117362374", "#bc7498", "#f8cbbd", "#7298ae", "ribbon"),
    "berry-night":       ("6744173656145", "#8d618d", "#ffa696", "#6f9cad", "berry"),
    "raindrop-station":  ("3172474213622", "#587c9c", "#b7e6ee", "#dfae6c", "rain"),
    "moonriver-cafe":    ("7530701660153", "#569a91", "#c5e5d0", "#d4aa72", "wave"),
    "dusk-bookshop":     ("2625363434701", "#9f7457", "#efc28b", "#577f76", "book"),
    "summit-birdsong":   ("5473257025516", "#78917a", "#e4cc91", "#9aaecd", "swallow"),
    "white-lotus":       ("0326620151070", "#7ca7ad", "#f8ebdc", "#d9a7bf", "lotus"),
    "comet-atelier":     ("7061035376247", "#7b73b1", "#edd0ac", "#e8949b", "comet"),
    "stained-aurora":    ("3657576723564", "#569c9c", "#bef3de", "#c49cdb", "aurora"),
    "star-archive":      ("6714457567736", "#625b9b", "#ffe0a0", "#9abcec", "star"),
}

REGIONS = {
    "orchard": "apple-blossom", "city": "comet-atelier", "commute": "raindrop-station",
    "river": "moonriver-cafe", "library": "dusk-bookshop", "overlook": "summit-birdsong",
}

REGIONAL_ART = {
    "vine-moon": ("moon-hanging", (0, 4, 2, 6, 3, 1)),
    "bunny-portrait": ("portrait", (0, 6, 3, 2, 7, 5)),
    "jam-shelf": ("shelf", (0, 6, 2, 5, 7, 4)),
    "bellflower-lamp": ("lamp", (0, 6, 4, 1, 5, 3)),
    "teacup-garden": ("cup-garden", (0, 7, 4, 3, 1, 5)),
    "heart-music-box": ("music-box", (0, 6, 4, 2, 7, 5)),
    "puff-stool": ("stool", (0, 6, 3, 5, 4, 7)),
    "pet-canopy": ("canopy", (0, 6, 7, 5, 4, 2)),
    "toy-basket": ("basket", (0, 6, 4, 5, 7, 2)),
    "sleepy-cat-rug": ("cat-rug", (0, 6, 7, 5, 4, 3)),
    "petal-rug": ("petal-rug", (0, 7, 3, 2, 4, 6)),
    "butterfly-rug": ("butterfly-rug", (0, 6, 5, 7, 2, 3)),
    "sugar-wand": ("wand", (0, 6, 5, 4, 2, 3)),
    "acorn-mallet": ("mallet", (0, 6, 4, 5, 7, 2)),
    "leaf-lyre": ("lyre", (0, 6, 7, 5, 3, 4)),
    "winged-bag": ("satchel", (0, 6, 3, 5, 7, 2)),
    "wish-charm": ("pendant", (0, 6, 4, 5, 2, 7)),
    "petal-bonnet": ("flower-light", (0, 6, 4, 2, 5, 3)),
    "berry-glasses": ("mirror", (0, 6, 2, 3, 4, 5)),
    "acorn-beret": ("acorn-stool", (0, 6, 7, 3, 4, 2)),
    "sailor-collar": ("bow-banner", (0, 6, 4, 5, 7, 2)),
    "moon-capelet": ("moon-rug", (0, 6, 2, 5, 4, 7)),
}

KEEPSAKES = {
    "pink-bow": ("portrait", "apple-blossom", 3),
    "cocoa-beret": ("acorn-stool", "cozy-cocoa", 5),
    "acorn-hood": ("flower-light", "honey-drawer", 6),
    "knit-muffler": ("mosaic", "milk-glass", 5),
    "strawberry-pin": ("planter", "berry-night", 3),
    "cocoa-cape": ("mosaic", "cozy-cocoa", 1),
    "moon-hairpin": ("moon-hanging", "cotton-cloud", 5),
    "clover-scarf": ("mosaic", "clover-yard", 7),
    "velvet-bow": ("knot-stool", "comet-atelier", 5),
    "librarian-hat": ("lamp", "dusk-bookshop", 7),
    "luminous-crown": ("moon-hanging", "star-archive", 7),
    "night-mantle": ("moon-rug", "star-archive", 3),
    "cloud-clip": ("moon-hanging", "cotton-cloud", 3),
    "library-cape": ("bow-banner", "dusk-bookshop", 3),
}

FURNISHING_ROWS = (
    ("arch", ("apple-blossom", "ribbon-post", "raindrop-station", "comet-atelier", "stained-aurora"), "34657"),
    ("clock", ("apple-blossom", "clover-yard", "cozy-cocoa", "raindrop-station", "star-archive"), "57324"),
    ("shelf", ("clover-yard", "lemon-tea", "cozy-cocoa", "dusk-bookshop", "star-archive"), "36357"),
    ("flower-light", ("apple-blossom", "milk-glass", "cotton-cloud", "moonriver-cafe", "stained-aurora"), "25637"),
    ("teapot", ("apple-blossom", "lemon-tea", "raindrop-station", "moonriver-cafe", "plum-jam"), "35427"),
    ("planter", ("clover-yard", "ribbon-post", "apple-blossom", "white-lotus", "comet-atelier"), "37561"),
    ("armchair", ("plum-jam", "honey-drawer", "cozy-cocoa", "dusk-bookshop", "stained-aurora"), "24657"),
    ("daybed", ("ribbon-post", "honey-drawer", "apple-blossom", "cotton-cloud", "moonriver-cafe"), "67245"),
    ("tea-table", ("lemon-tea", "butter-toast", "comet-atelier", "moonriver-cafe", "star-archive"), "24167"),
    ("mosaic", ("apple-blossom", "honey-drawer", "raindrop-station", "moonriver-cafe", "star-archive"), "36247"),
)

SPECIAL_PIECES = {
    "pear-window": ("arch", "apple-blossom", 0),
    "orchard-berry-glasses": ("mirror", "apple-blossom", 7),
    "apricot-daybed": ("daybed", "apple-blossom", 5),
    "bunny-rug": ("bunny-mat", "apple-blossom", 3),
    "cocoa-cape": ("patchwork", "cozy-cocoa", 1),
    "biscuit-table": ("tea-table", "butter-toast", 2),
    "cuckoo-clock": ("cuckoo-clock", "clover-yard", 7),
    "bear-armchair": ("bear-chair", "honey-drawer", 4),
    "honeycomb-rug": ("honeycomb", "honey-drawer", 6),
    "bunny-planter": ("bunny-planter", "ribbon-post", 7),
    "strawberry-pin": ("planter", "berry-night", 6),
    "commute-berry-glasses": ("mirror", "raindrop-station", 4),
    "commute-bellflower-lamp": ("lamp", "raindrop-station", 7),
    "rain-rug": ("rain-mat", "raindrop-station", 2),
    "river-puff-stool": ("stool", "moonriver-cafe", 4),
    "river-petal-rug": ("petal-rug", "moonriver-cafe", 6),
    "city-jam-shelf": ("shelf", "comet-atelier", 7),
    "lunar-globe-table": ("globe-table", "star-archive", 7),
    "library-cape": ("curtain", "dusk-bookshop", 3),
    "overlook-petal-bonnet": ("flower-light", "summit-birdsong", 7),
}


def blend(a, b, ratio):
    return tuple(round(x * (1 - ratio) + y * ratio) for x, y in zip(a, b))


class Sprite:
    def __init__(self, theme):
        _, body, gold, tint, self.emblem = SET_ART[theme]
        body, gold, tint = map(ImageColor.getrgb, (body, gold, tint))
        self.image = Image.new("RGBA", (SIZE, SIZE))
        self.draw = ImageDraw.Draw(self.image)
        self.ink = blend(body, (33, 20, 35), .81)
        self.dark = blend(body, self.ink, .50)
        self.body = body
        self.light = blend(body, gold, .54)
        self.gold = gold
        self.tint = tint
        self.shade = blend(tint, self.ink, .53)
        self.pale = blend(gold, (255, 251, 234), .58)

    def polygon(self, coords, fill, outline=True):
        self.draw.polygon(coords, fill=fill, outline=self.ink if outline else None)

    def oval(self, box, fill, outline=True):
        self.draw.ellipse(box, fill=fill, outline=self.ink if outline else None)

    def rect(self, box, fill, outline=True):
        self.draw.rectangle(box, fill=fill, outline=self.ink if outline else None)

    def box(self, box, fill, radius=4):
        self.draw.rounded_rectangle(box, radius=radius, fill=fill, outline=self.ink)

    def line(self, coords, fill, w=1):
        self.draw.line(coords, fill=fill, width=w)

    def studs(self, x1, y, x2, step=5):
        for x in range(x1, x2 + 1, step):
            self.rect((x, y, x + 1, y + 1), self.gold, False)

    def glint(self, x, y, radius=3):
        self.polygon([(x, y-radius), (x+1, y-1), (x+radius, y), (x+1, y+1),
                      (x, y+radius), (x-1, y+1), (x-radius, y), (x-1, y-1)], self.pale, False)

    def floral(self, x, y, size, color=None):
        color = color or self.pale
        r = max(2, size // 2)
        for dx, dy in ((-r, 0), (r, 0), (0, -r), (0, r)):
            self.oval((x+dx-r, y+dy-r, x+dx+r, y+dy+r), color)
        self.oval((x-r+1, y-r+1, x+r-1, y+r-1), self.gold, False)

    def mark(self, x, y, size):
        s = size
        theme = self.emblem
        if theme in ("blossom", "clover", "lotus"):
            self.floral(x, y, s, self.tint if theme == "clover" else self.pale)
        elif theme in ("rain", "lemon", "plum", "berry"):
            if theme == "rain":
                self.polygon([(x, y-s), (x+s-1, y+2), (x+s-2, y+s), (x-s+2, y+s),
                              (x-s+1, y+2)], self.tint)
                self.line((x-2, y+1, x-2, y+3), self.pale)
            else:
                self.oval((x-s, y-s+2, x+s, y+s), self.gold if theme == "lemon" else self.tint)
                self.polygon([(x, y-s+1), (x+2, y-s-3), (x+s, y-s-4), (x+s-2, y-s)], self.shade)
                self.line((x-s+2, y, x-s+3, y-1), self.pale)
        elif theme in ("cloud", "fox", "swallow"):
            if theme == "cloud":
                self.oval((x-s, y-1, x+s, y+s-1), self.pale)
                self.oval((x-2, y-s, x+s-1, y+3), self.pale)
                self.rect((x-s+2, y+1, x+s-2, y+2), self.pale, False)
            else:
                self.polygon([(x-s, y-s), (x, y-2), (x+s, y-s), (x+s-1, y+1),
                              (x, y+s), (x-s+1, y+1)], self.gold)
                self.line((x-2, y+2, x+2, y+2), self.ink)
        elif theme in ("comet", "star", "aurora", "wave"):
            self.line((x-s, y+3, x-2, y+1, x+1, y-3, x+s, y-4), self.tint, 2)
            self.glint(x+1, y-2, s//2+1)
            self.glint(x-s+1, y+3, 2)
        elif theme == "ribbon":
            self.polygon([(x-s, y-s+1), (x, y-1), (x+s, y-s+1), (x+s, y+s-1),
                          (x, y+1), (x-s, y+s-1)], self.pale)
            self.oval((x-2,y-2,x+2,y+2), self.tint)
        else:
            self.box((x-s, y-s, x+s, y+s), self.gold, 2)
            self.line((x, y-s+1, x, y+s-1), self.dark)
            self.line((x-s+2, y-1, x+s-2, y-1), self.pale)

    def legs(self, left, right, top, bottom, variant):
        for x, slope in ((left, -1), (right, 1)):
            foot = x + (slope * (2 if variant % 2 else 0))
            self.polygon([(x-3, top), (x+4, top), (foot+3, bottom), (foot-2, bottom)], self.dark)
            self.line((x-2, top+2, foot-1, bottom-2), self.light)
            self.rect((foot-3, bottom-1, foot+3, bottom+1), self.gold if variant >= 4 else self.dark)

    def wood(self, x1, top, x2, depth=7, radius=3):
        self.box((x1, top, x2, top+depth), self.body, radius)
        self.line((x1+radius, top+1, x2-radius, top+1), self.light, 2)
        self.line((x1+radius, top+depth-1, x2-radius, top+depth-1), self.dark)

    def glass(self, box, variant):
        x, y, right, low = box
        self.box(box, self.ink, 4)
        self.box((x+2, y+2, right-2, low-2), self.shade, 3)
        for i in range(3):
            self.line((x+5, low-5-i*3, right-4, y+4+i*4), self.tint if i == 1 else self.body)
        self.glint(right-8, y+9, 4)
        if variant >= 4:
            self.glint(x+9, low-9, 2)


def lattice(s, variant):
    outer = (
        [(12,55),(12,30),(19,18),(28,14),(43,14),(53,20),(59,32),(59,55)],
        [(10,58),(10,29),(19,19),(35,9),(51,19),(61,29),(61,58)],
        [(8,52),(8,23),(14,16),(57,16),(63,23),(63,52)],
        [(14,58),(14,38),(20,24),(29,17),(35,9),(43,17),(53,24),(57,40),(57,58)],
    )[variant % 4]
    s.polygon(outer, s.body)
    glass = (16, 28, 55, 52) if variant % 4 != 3 else (19, 33, 52, 55)
    s.glass(glass, variant)
    x, y, right, low = glass
    s.rect((34, y, 37, low), s.gold)
    s.line((x+1, (y+low)//2, right-1, (y+low)//2), s.light, 2)
    s.wood(x-4, low+1, right+4, 6)
    s.mark(36, y-8, 5)
    for pos in (x, right):
        s.line((pos, low+6, pos-3, low+10), s.dark, 2)


def clock(s, v, cuckoo=False):
    x = 35 + (v % 3 - 1) * 3
    cy = 32 if v in (0, 2, 4, 5) else 26
    if v in (1, 3, 6, 7):
        s.polygon([(15, 52), (15, 22), (24, 13), (x, 6), (51, 15), (57, 24),
                   (57, 52), (47, 56), (x, 66), (24, 56)], s.body)
        s.box((25, 39, 46, 58), s.shade, 5)
        s.line((x, 41, x, 51), s.gold, 2)
        s.oval((x-3, 50, x+3, 56), s.light)
    else:
        s.oval((11, 12, 59, 58), s.body)
        s.oval((16, 17, 54, 53), s.gold)
        s.mark(x, 13, 5)
    s.oval((x-15, cy-14, x+15, cy+14), s.gold)
    s.oval((x-12, cy-11, x+12, cy+11), s.pale)
    for dx, dy in ((0, -9), (-9, 0), (9, 0), (0, 9)):
        s.rect((x+dx, cy+dy, x+dx+1, cy+dy+1), s.shade, False)
    s.line((x-5, cy-6, x, cy, x+6, cy-3+(v%3)), s.ink, 2)
    if cuckoo:
        s.box((x-6,8,x+6,17),s.ink,3)
        s.polygon([(x-4,14),(x+2,11),(x+7,13),(x+3,15),(x-3,16)],s.pale)


def shelf(s, v):
    left, right = 9+v%3*3, 63-v%2*3
    if v in (1, 2, 4, 6, 7):
        s.box((left, 17-v%3*3, right, 62), s.dark, 5 if v != 4 else 9)
        s.box((left+5, 21, right-5, 55), s.shade, 3)
        s.line((left+3, 24, left+3, 55), s.light, 2)
    if v in (0, 2, 3, 5, 7):
        s.wood(left, 33, right, 5)
        for j, x in enumerate(range(left+5, right-5, 8)):
            high = 7+(j+v)%3*3
            if v in (3, 7):
                s.rect((x, 33-high, x+5, 33), [s.tint,s.gold,s.light][j%3])
                s.line((x+2, 31-high, x+2, 31), s.pale)
            else:
                s.box((x, 34-high, x+6, 33), [s.body,s.tint,s.light][j%3], 2)
                s.rect((x+1, 34-high, x+5, 36-high), s.gold)
    s.wood(left, 53, right)
    if v in (1, 2, 4, 6, 7):
        for x in range(left+6, right-6, 13):
            s.box((x, 42, x+10, 52), s.body, 2)
            s.rect((x+4, 45, x+6, 46), s.gold, False)
    else:
        for x in (left+9,right-9):
            s.polygon([(x-5,59),(x+2,59),(x-3,67)], s.dark)
        s.mark(36, 45, 5)


def mirror(s, v):
    x, y = (14 if v % 2 else 18), 10 + v % 3 * 3
    right, low = 71-x, 61 - v % 2 * 4
    if v in (2,4,6):
        s.polygon([(x,y+9),(x+8,y),(right-8,y),(right,y+9),(right,low-7),
                   (right-8,low),(x+8,low),(x,low-7)], s.gold)
        s.glass((x+5,y+7,right-5,low-6), v)
    else:
        s.oval((x,y,right,low), s.body)
        s.oval((x+4,y+4,right-4,low-4), s.gold)
        s.oval((x+7,y+7,right-7,low-7), s.shade)
        s.line((x+11,low-13,right-11,y+13), s.tint, 3)
        s.line((x+10,low-20,right-16,y+11), s.light)
        s.glint(right-13,y+17,3)
    s.mark(36, y+2 if v in (1,3,7) else low-1, 6)


def lamp(s, v, floral=False):
    x = 36 + (v % 3 - 1) * 5
    top = 11 + v % 3 * 4
    s.oval((x-16,55,x+17,66), s.dark)
    s.oval((x-14,54,x+15,62), s.gold)
    s.line((x,56,x,top+11), s.ink, 5)
    s.line((x-1,57,x-1,top+10), s.gold, 2)
    if v in (2,5,6):
        s.line((x,46,x-12,38,x-9,top+5,x+5,top+3), s.ink, 5)
        s.line((x,46,x-12,38,x-9,top+5,x+5,top+3), s.light, 2)
    if floral or v in (1,3):
        s.mark(x, top+6, 12)
        s.oval((x-10,top+11,x+10,top+19), s.gold)
        s.line((x-5,top+15,x+5,top+15), s.pale, 2)
    elif v in (2,6,7):
        s.polygon([(x-8,top),(x+8,top),(x+17,top+15),(x+12,top+20),(x-15,top+20),
                   (x-20,top+15)], s.tint)
        s.polygon([(x-4,top+2),(x+6,top+2),(x+11,top+16),(x-11,top+16)], s.pale, False)
        s.line((x+14,top+18,x+14,top+26), s.gold, 2)
    else:
        s.oval((x-15,top,x+15,top+24), s.body)
        s.oval((x-11,top+3,x+12,top+21), s.pale)
        s.mark(x,top+11,5)
    if v >= 5:
        s.glint(x+18,top+9,3)


def teapot(s, v):
    x, y = 36, 18+v%3*4
    if v in (0,2,3,7):
        s.oval((43,y+8,65,y+31), s.dark)
        s.draw.ellipse((47,y+11,60,y+26), fill=(0,0,0,0))
    else:
        s.line((18,y+18,17,y+9,25,y+3,46,y+3,55,y+13,52,y+20), s.ink, 5)
        s.line((18,y+18,17,y+9,25,y+3,46,y+3,55,y+13,52,y+20), s.gold, 2)
    s.polygon([(20,y+14),(10,y+14),(5,y+9),(6,y+20),(10,y+29),(25,y+31)], s.dark)
    s.line((7,y+12,11,y+20,19,y+22), s.light, 2)
    if v in (1,3,6,7):
        s.polygon([(20,y+12),(44,y+12),(54,y+22),(53,y+35),(46,y+42),
                   (24,y+42),(16,y+36),(15,y+22)], s.body)
    else:
        s.oval((15,y+10,56,y+42), s.body)
    s.oval((21,y+9,50,y+17), s.gold)
    s.box((31,y+5,40,y+11), s.tint, 2)
    s.line((19,y+31,23,y+37,44,y+37,50,y+31), s.dark, 2)
    s.line((20,y+27,25,y+22), s.pale, 2)
    s.mark(x, y+30, 6)


def plants(s, x, bottom, v):
    for i, (dx, dy) in enumerate(((-12, -19), (0, -29), (12, -23), (6, -12))):
        dx += (v%3-1)*i
        dy += (v+i)%4
        s.line((x,bottom,x+dx,bottom+dy), s.shade, 2)
        s.polygon([(x+dx,bottom+dy+3),(x+dx-6,bottom+dy-1),
                   (x+dx-6,bottom+dy-5),(x+dx+1,bottom+dy-5)], s.tint)
        if (v+i) % 3 == 1:
            s.floral(x+dx, bottom+dy-4, 4)
        elif i==1 and v>=5:
            s.glint(x+dx+1,bottom+dy-5,4)


def planter(s, v, cup=False, bunny=False):
    x, bottom = 36+v%3-1, 42+v%2*3
    if not cup and v in (1,3,6,7):
        s.wood(x-24,bottom+19,x+23,4)
    plants(s,x,bottom+4,v)
    if cup or v in (1,5,6):
        s.oval((x+12,bottom+1,x+26,bottom+16), s.body)
        s.draw.ellipse((x+15,bottom+4,x+22,bottom+12), fill=(0,0,0,0))
        s.oval((x-17,bottom+2,x+18,bottom+20), s.body)
    else:
        s.polygon([(x-19,bottom),(x+19,bottom),(x+15,bottom+19),
                   (x-14,bottom+19)], s.body)
    s.oval((x-20,bottom-3,x+20,bottom+6), s.gold)
    s.oval((x-16,bottom-1,x+16,bottom+4), s.dark)
    s.line((x,bottom+4,x-1,bottom-7), s.shade, 2)
    s.mark(x,bottom+12,5)
    if bunny:
        for ear in (x-10,x+4):
            s.oval((ear,bottom-10,ear+7,bottom+3),s.pale)
            s.oval((ear+2,bottom-7,ear+5,bottom),s.tint,False)
        for eye in (x-8,x+8):
            s.oval((eye,bottom+11,eye+2,bottom+13),s.ink,False)


def terrarium(s, v):
    x, top, low = 36, 12+v%3*3, 57
    if v in (0,3,5):
        s.oval((12,top,60,low+2), s.shade)
        s.oval((15,top+2,57,low), s.tint)
        s.oval((17,top+4,55,low-2), s.shade)
    else:
        s.polygon([(12,low),(12,top+17),(x,top),(59,top+17),(59,low)], s.gold)
        s.polygon([(15,low-3),(15,top+18),(x,top+4),(56,top+18),(56,low-3)], s.shade)
    s.oval((17,low-15,54,low), s.body)
    plants(s,x,low-1,v)
    s.line((17,top+18,20,top+14,25,top+10), s.pale, 2)
    if v in (2,4,6,7):
        s.line((x,top+3,x,low), s.tint)
        s.glint(48,top+23,3)
    s.wood(11,low,61,6)


def armchair(s, v, bear=False):
    left, right, top = 11-v%2*2, 59+v%3, 18-v%3*3
    if v in (1,4,6):
        s.oval((left+2,top,left+17,top+13), s.dark)
        s.oval((right-17,top,right-2,top+13), s.dark)
    s.legs(left+9,right-9,54,65,v)
    s.box((left+5,top+3,right-5,54), s.body, 10 if v in (0,1,4,6) else 4)
    s.box((left+9,top+8,right-9,48), s.light, 8)
    for y in range(top+14,44,7):
        s.studs(left+12+((y-top)%2)*2,y,right-12,8)
    s.box((left,38,left+12,55), s.body, 5)
    s.box((right-12,36,right,55), s.body, 5)
    s.polygon([(left+9,46),(right-8,45),(right-6,54),(left+8,57)], s.tint)
    s.line((left+10,53,right-8,51), s.light, 2)
    s.box((31,top+12,43,top+24), s.shade, 3)
    s.mark(37,top+18,4)
    if bear:
        s.oval((left+5,top+2,left+15,top+11),s.gold)
        s.oval((right-15,top+2,right-5,top+11),s.gold)
        s.oval((29,top+11,45,top+26),s.gold)
        s.rect((33,top+15,34,top+16),s.ink,False)
        s.rect((40,top+15,41,top+16),s.ink,False)
        s.oval((35,top+19,39,top+22),s.ink,False)


def daybed(s, v, canopy=False):
    y = 44-v%3
    s.legs(14,56,y+9,63,v)
    if v in (1,3,4,7) or canopy:
        s.line((14,56,14,19,21,12,55,13,60,17,60,54), s.ink, 5)
        s.line((14,56,14,19,21,12,55,13,60,17,60,54), s.gold, 2)
        if canopy or v in (3,7):
            s.polygon([(12,23),(19,12),(56,12),(63,22),(54,28),(43,25),(30,28),(19,26)], s.tint)
            s.line((14,22,28,23,45,21,59,21), s.pale, 2)
    else:
        s.box((9,y-20,24,y+11), s.body, 6)
        s.line((14,y-15,14,y+2), s.light, 3)
    s.polygon([(12,y),(51,y-5),(63,y+3),(62,y+13),(12,y+15)], s.dark)
    s.polygon([(13,y),(51,y-5),(61,y+2),(21,y+8)], s.pale)
    s.box((15,y-6,29,y+2), s.gold, 3)
    s.polygon([(29,y-3),(52,y-5),(61,y+2),(60,y+12),(30,y+14)], s.body)
    s.line((31,y+9,57,y+7), s.light)
    s.mark(45,y+3,5)


def tea_table(s, v, globe=False):
    y = 39+v%3*3
    if v in (0,2,5,7):
        s.legs(16,55,y+2,64,v)
        s.legs(26,48,y+1,56,v)
    else:
        s.rect((31,y+1,40,60), s.dark)
        s.oval((22,57,49,65), s.body)
    if v in (1,2,4,6,7):
        s.polygon([(8,y-5),(22,y-14),(51,y-14),(64,y-6),(64,y+3),
                   (51,y+9),(18,y+9),(8,y+3)], s.body)
    else:
        s.oval((7,y-12,65,y+9), s.body)
    s.oval((10,y-12,62,y+4), s.light)
    s.line((14,y-5,23,y-9,47,y-9,57,y-6), s.gold)
    if globe:
        s.oval((23,y-31,47,y-6),s.gold)
        s.oval((26,y-29,45,y-9),s.tint)
        s.line((26,y-12,32,y-13,39,y-24,44,y-25),s.pale,2)
        s.glint(31,y-23,3)
        s.wood(29,y-8,44,4,2)
    elif v in (1,4,7):
        s.mark(35,y-6,6)
    else:
        s.oval((29,y-11,44,y-6), s.tint)
        s.box((31,y-18,42,y-7), s.pale, 3)
        s.line((34,y-16,39,y-16), s.dark)


def stool(s, v, acorn=False, knot=False):
    left, right, y = 13+v%3*2, 59-v%2*4, 34+v%3*3
    if not knot and v not in (3,5,7):
        s.legs(left+8,right-8,y+5,63,v)
        if v >= 4:
            s.wood(left+8,y+19,right-8,4)
    if knot:
        s.oval((left,y-9,right,y+24), s.body)
        s.line((left+4,y+10,36,y+1,right-4,y+11), s.light, 5)
        s.line((left+5,y,right-6,y+17), s.tint, 6)
    elif acorn or v in (3,5,7):
        s.oval((left+4,y-1,right-4,y+24), s.dark)
        s.oval((left,y-10,right,y+9), s.body)
        for line in range(0,11,4):
            s.studs(left+5+(line%3),y-4+line,right-6,5)
    else:
        s.box((left,y-4,right,y+10), s.body, 7)
        s.oval((left+1,y-10,right-1,y+4), s.light)
        s.line((left+6,y-4,right-6,y-4), s.pale)
    s.mark(35,y-5,6)


def carpet(s, v, shape="mosaic"):
    if shape == "butterfly-rug":
        for x in (22,49):
            s.oval((x-15,16,x+14,45), s.body)
            s.oval((x-11,38,x+11,56), s.light)
            s.oval((x-9,23,x+9,43), s.tint)
            s.mark(x,35,6)
        s.oval((30,22,40,53), s.dark)
        return
    if shape == "cat-rug":
        s.oval((11,29,53,59), s.light)
        s.line((50,51,59,49,64,40,62,34), s.ink, 7)
        s.line((50,51,59,49,64,40,62,34), s.tint, 4)
        s.polygon([(12,43),(13,24),(22,29),(33,26),(36,40),(31,51),(19,52)], s.body)
        s.line((17,41,20,43,23,41), s.ink)
        s.line((25,40,29,42,30,40), s.ink)
        s.mark(40,46,6)
        return
    if shape == "moon-rug":
        s.oval((8,23,64,55), s.dark)
        s.oval((12,25,59,51), s.gold)
        s.oval((28,25,62,46), s.body)
        s.glint(46,35,5)
        s.glint(54,40,2)
        return
    if shape == "bunny-mat":
        s.oval((16,24,55,58),s.body)
        for x in (21,38):
            s.oval((x,10,x+12,35),s.body)
            s.oval((x+3,14,x+9,29),s.tint)
        s.oval((20,29,51,54),s.pale,False)
        for x in (28,43):
            s.oval((x,39,x+2,41),s.ink,False)
        s.line((34,44,36,46,39,44),s.dark)
        return
    if shape == "honeycomb":
        for x,y in ((23,26),(48,26),(36,37),(23,49),(48,49)):
            s.polygon([(x-12,y),(x-7,y-10),(x+6,y-10),(x+12,y),
                       (x+6,y+10),(x-7,y+10)],s.body)
            s.polygon([(x-8,y),(x-4,y-7),(x+4,y-7),(x+8,y),
                       (x+4,y+7),(x-4,y+7)],s.gold,False)
        return
    if shape == "rain-mat":
        for x,y,r in ((14,39,8),(51,30,13),(34,43,25)):
            s.oval((x-r,y-r//3,x+r,y+r//3),s.tint)
            s.oval((x-r+3,y-r//3+2,x+r-3,y+r//3-2),s.shade)
        s.mark(32,34,7)
        return
    if shape == "patchwork":
        s.box((6,22,65,52),s.dark,3)
        for i in range(4):
            for j in range(2):
                x,y=9+i*14,25+j*12
                s.rect((x,y,x+13,y+11),(s.gold,s.body,s.tint)[(i+j*2)%3])
                s.line((x+2,y+7,x+6,y+3,x+10,y+7),s.light)
        s.studs(11,53,59,3)
        return
    if shape == "petal-rug" or v in (3,5):
        petals = ((20,36),(28,23),(44,23),(51,36),(44,48),(29,48)) if v%2 else (
            (18,38),(23,27),(36,23),(50,27),(54,39),(42,49),(29,49))
        for x,y in petals:
            s.oval((x-13,y-10,x+13,y+10),s.body)
            s.oval((x-10,y-7,x+10,y+7),s.light)
        s.oval((22,27,49,48),s.tint)
    elif v in (0,2,6):
        s.polygon([(6,39),(17,21),(52,21),(66,36),(54,56),(18,56)],s.dark)
        s.polygon([(10,39),(20,25),(50,25),(62,37),(51,52),(20,52)],s.body)
        s.polygon([(15,39),(22,28),(48,28),(56,37),(49,49),(22,49)],s.light)
    else:
        s.box((9,23,63,55),s.dark,8 if v!=4 else 2)
        s.box((12,26,60,52),s.light,6 if v!=4 else 1)
        for x in range(15,61,5):
            s.line((x,22,x,19),s.gold)
            s.line((x,56,x,59),s.gold)
    for x in (22,34,46):
        s.mark(x,37+(x%3),5)
    s.studs(20,47,51,5)


def hanging(s, v, bow=False):
    if bow:
        s.line((19,17,35,9,53,17),s.dark,2)
        s.wood(13,17,59,5)
        s.polygon([(18,22),(54,22),(54,59),(47,54),(37,61),(23,54),(18,57)],s.body)
        s.line((22,27,22,50),s.gold,2)
        s.line((50,27,50,50),s.gold,2)
        s.mark(36,36,10)
        s.studs(26,48,49,5)
        return
    s.line((36,6,36,18),s.gold,2)
    s.oval((23,12,46,35),s.body)
    s.oval((24,12,43,32),s.gold)
    s.draw.ellipse((31,10,49,28),fill=(0,0,0,0))
    for i,x in enumerate(range(15,63,10)):
        y=36+(i*3+v)%4*5
        s.line((36 if v%2 else 26,25,x,y),s.tint)
        if v in (0,2,3,5):
            s.mark(x,y+3,4)
        else:
            s.glint(x,y+4,4+i%2)


def curtain(s):
    s.wood(10,16,61,5)
    for left,right in ((14,33),(39,58)):
        s.polygon([(left,20),(right,20),(right-4,38),(right+3,58),(left,59)],s.body)
        for x in range(left+3,right-1,4):
            s.line((x,22,x+1,35,x-1,55),s.light,2)
        s.line((left,41,right-2,39),s.gold,2)
        s.mark((left+right)//2,51,4)


def portrait(s, v):
    s.line((19,19,36,9,52,19),s.dark,2)
    if v in (2,4,5,7):
        s.oval((11,16,60,61),s.body)
        s.oval((14,19,57,58),s.gold)
        s.oval((18,22,53,55),s.tint)
    else:
        s.box((10,17,62,60),s.body,6)
        s.box((14,21,58,56),s.gold,4)
        s.box((18,25,54,52),s.tint,2)
    if v==3:
        s.mark(36,38,12)
    else:
        s.oval((29,26,35,43),s.pale)
        s.oval((38,25,44,42),s.pale)
        s.oval((27,35,46,51),s.pale)
        s.rect((32,41,33,42),s.ink,False)
        s.rect((41,41,42,42),s.ink,False)
        s.mark(20,48,3)
        s.mark(51,48,3)


def music_box(s, v):
    s.polygon([(13,28),(12,12),(19,8),(57,14),(57,30),(48,35)],s.dark)
    s.polygon([(17,27),(16,14),(21,12),(52,17),(53,29)],s.tint)
    s.mark(35,22,6)
    s.polygon([(10,46),(22,34),(53,34),(63,42),(63,58),(11,58)],s.body)
    s.polygon([(11,45),(23,34),(54,34),(61,42),(52,50),(23,52)],s.gold)
    s.box((22,39,52,46),s.ink,2)
    s.line((25,42,48,42),s.tint,2)
    s.mark(35,55,3)
    if v>=4:
        s.glint(59,25,4)


def basket(s, v):
    s.oval((17,9,57,44),s.dark)
    s.draw.ellipse((21,12,53,40),fill=(0,0,0,0))
    s.oval((10,31,63,52),s.dark)
    for x,y in ((23,33),(36,28),(49,35)):
        s.mark(x,y,7 if v%2 else 6)
    s.polygon([(9,39),(62,39),(56,62),(14,62)],s.body)
    for row in range(43,61,4):
        s.studs(16+row%3,row,57-row%2,5)
    s.wood(9,37,62,5)
    s.mark(35,51,5)


def accessory(s, shape, v):
    if shape in ("wand","mallet"):
        s.line((14,59,51,23),s.ink,9 if shape=="mallet" else 7)
        s.line((14,58,50,23),s.gold,3)
        for x,y in ((18,54),(23,48),(28,43)):
            s.line((x-3,y-3,x+2,y+2),s.tint,2)
        if shape=="mallet":
            s.oval((36,11,65,39),s.body)
            s.oval((37,10,65,27),s.tint)
            s.studs(40,18,59,5)
        s.mark(51,22,11)
        if v>=4:
            s.glint(63,8,3)
    elif shape=="lyre":
        s.polygon([(10,15),(24,20),(32,40),(46,23),(60,12),(62,28),(50,48),
                   (45,61),(25,63),(16,52),(14,33)],s.body)
        s.polygon([(17,22),(27,34),(33,45),(51,25),(55,20),(49,43),(38,53),(26,54)],s.shade)
        for i,x in enumerate(range(23,54,6)):
            s.line((x,24+i%3,x-7,54-i),s.gold)
        s.mark(35,54,6)
    elif shape=="satchel":
        s.oval((21,11,51,49),s.dark)
        s.draw.ellipse((25,15,47,43),fill=(0,0,0,0))
        for x in (16,55):
            s.oval((x-10,24,x+10,52),s.tint)
            s.line((x-5,29,x+4,43),s.pale,2)
        s.box((16,25,56,61),s.body,8)
        s.box((17,25,55,42),s.light,7)
        s.mark(36,41,7)
    else:
        for y in range(8,31,4):
            s.oval((34+(y%3),y,39+(y%3),y+5),s.gold)
        s.polygon([(36,25),(51,34),(52,47),(36,62),(20,47),(20,34)],s.body)
        s.polygon([(36,29),(47,36),(47,46),(36,57),(25,46),(25,36)],s.tint)
        s.mark(36,43,9)


def art(shape, theme, variant):
    s = Sprite(theme)
    painters = {
        "arch": lattice, "clock": clock, "shelf": shelf, "mirror": mirror, "lamp": lamp,
        "teapot": teapot, "planter": planter, "terrarium": terrarium,
        "armchair": armchair, "daybed": daybed, "tea-table": tea_table, "stool": stool,
        "moon-hanging": hanging, "portrait": portrait, "music-box": music_box, "basket": basket,
    }
    if shape in painters:
        painters[shape](s, variant)
    elif shape in ("mosaic", "moon-rug", "cat-rug", "petal-rug", "butterfly-rug",
                   "bunny-mat", "honeycomb", "rain-mat", "patchwork"):
        carpet(s, variant, shape)
    elif shape == "flower-light":
        lamp(s, variant, floral=True)
    elif shape == "cup-garden":
        planter(s, variant, cup=True)
    elif shape == "canopy":
        daybed(s, variant, canopy=True)
    elif shape in ("acorn-stool", "knot-stool"):
        stool(s, variant, acorn=shape=="acorn-stool", knot=shape=="knot-stool")
    elif shape == "bow-banner":
        hanging(s, variant, bow=True)
    elif shape == "curtain":
        curtain(s)
    elif shape == "cuckoo-clock":
        clock(s, variant, cuckoo=True)
    elif shape == "bunny-planter":
        planter(s, variant, bunny=True)
    elif shape == "bear-chair":
        armchair(s, variant, bear=True)
    elif shape == "globe-table":
        tea_table(s, variant, globe=True)
    else:
        assert shape in ("wand", "mallet", "lyre", "satchel", "pendant"), shape
        accessory(s, shape, variant)
    return s.image


def design_recipes():
    recipes = {}
    for theme, (variants, *_colors) in SET_ART.items():
        for shape, v in zip(FORMS, variants, strict=True):
            recipes[f"atelier-{theme}-{shape}"] = shape, theme, int(v)
    recipes.update(KEEPSAKES)
    for index, (region, theme) in enumerate(REGIONS.items()):
        for name, (shape, variants) in REGIONAL_ART.items():
            # The original Bloom Jam set already has individually illustrated decor.
            if index == 0 and name in (
                "vine-moon","bunny-portrait","jam-shelf","bellflower-lamp","teacup-garden",
                "heart-music-box","puff-stool","pet-canopy","toy-basket","sleepy-cat-rug",
                "petal-rug","butterfly-rug","sugar-wand","acorn-mallet","leaf-lyre","winged-bag","wish-charm",
            ):
                continue
            recipes[f"{region}-{name}"] = shape, theme, variants[index]
    for item in CATALOG:
        if "furniture" in item:
            row, column = divmod(item["furniture"], 5)
            shape, themes, variants = FURNISHING_ROWS[row]
            recipes[item["id"]] = shape, themes[column], int(variants[column])
    assert set(recipes).intersection(item["id"] for item in ROOM_COLLECTIONS) == {
        item["id"] for item in ROOM_COLLECTIONS if "furnishing" in item
    }
    assert set(SPECIAL_PIECES).issubset(recipes)
    recipes.update(SPECIAL_PIECES)
    expected = {item["id"] for item in CATALOG if "furniture" in item or "furnishing" in item
                or item.get("art", {}).get("hue", 0)}
    assert set(recipes) == expected, (expected-recipes.keys(), recipes.keys()-expected)
    return recipes


def main():
    recipes = design_recipes()
    rows = math.ceil(len(recipes) / COLUMNS)
    sheet = Image.new("RGBA", (SIZE*COLUMNS, SIZE*rows))
    cells = {}
    unique = {}
    for index, (item_id, recipe) in enumerate(recipes.items()):
        image = art(*recipe)
        bounds = image.getbbox()
        assert bounds and 0 < bounds[0] < bounds[2] < SIZE and 0 < bounds[1] < bounds[3] < SIZE, item_id
        bitmap = image.tobytes()
        assert bitmap not in unique, (item_id,unique.get(bitmap))
        unique[bitmap] = item_id
        cells[item_id] = index
        sheet.paste(image, (index%COLUMNS*SIZE,index//COLUMNS*SIZE))
    sheet.save(ASSETS / "orchard-furniture-v2.webp", lossless=True, method=6)
    (ASSETS / "orchard-furniture-v2.json").write_text(
        json.dumps({"columns":COLUMNS,"rows":rows,"cells":cells}, ensure_ascii=False, indent=2)+"\n", encoding="utf-8",
    )
    print(f"{len(cells)} designs on a {COLUMNS} × {rows} atlas")


if __name__ == "__main__":
    main()
