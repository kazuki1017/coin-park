"""書体を、サイトで使っている字だけに縮める（台や文章を足して、新しい漢字が出たら、もう一度使う）
    pip install fonttools brotli
    python fonts/make.py <PottaOne-Regular.ttf> <YuseiMagic-Regular.ttf>
もとの書体は https://github.com/google/fonts の ofl/pottaone と ofl/yuseimagic（SIL Open Font License 1.1）。
変えたところ：字を減らした、数字の幅をそろえた、行の高さを変えた、名前を変えた。"""
import glob, os, sys
from fontTools import subset
from fontTools.ttLib import TTFont

here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here)
files = [f for f in glob.glob(root + '/*.js') if 'three.min' not in f] + [root + '/index.html', root + '/style.css']
chars = {ord(c) for f in files for c in open(f, encoding='utf-8').read()} | set(range(0x20, 0x7f)) | set(range(0x3041, 0x3100)) | {ord(c) for c in '　、。・「」『』！？％＋－×÷−…―ー〜～→←↑↓○●◎△▲▽▼□■☆★※℃０１２３４５６７８９'}

def make(src, out, name):
    f = TTFont(src); cm = f.getBestCmap(); h, g = f['hmtx'], f['glyf']; ds = [cm[ord(c)] for c in '0123456789']; w = max(h[d][0] for d in ds)
    for d in ds:                                       # 数字の幅をそろえる（枚数が増えるときに、揺れないように）
        a, l = h[d]; s = (w - a) // 2; gl = g[d]
        if s and gl.numberOfContours > 0: gl.coordinates.translate((s, 0)); gl.recalcBounds(g)
        h[d] = (w, l + s)
    f['hhea'].ascent = f['OS/2'].sTypoAscender = f['OS/2'].usWinAscent = 1040; f['hhea'].descent = f['OS/2'].sTypoDescender = -280; f['OS/2'].usWinDescent = 280; f['hhea'].lineGap = f['OS/2'].sTypoLineGap = 0
    for r in f['name'].names:
        if r.nameID in (1, 3, 4, 6, 16): r.string = name.replace(' ', '') if r.nameID == 6 else name
    o = subset.Options(); o.flavor = 'woff2'; o.hinting = False; o.layout_features = []; o.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    s = subset.Subsetter(o); s.populate(unicodes=chars); s.subset(f); f.flavor = 'woff2'; f.save(os.path.join(here, out)); print(out, os.path.getsize(os.path.join(here, out)), 'bytes', len(f.getBestCmap()), 'chars')

if __name__ == '__main__':
    make(sys.argv[1], 'sign.woff2', 'COIN PARK Sign'); make(sys.argv[2], 'pop.woff2', 'COIN PARK Pop')
