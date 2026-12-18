# 팀원 의상×포즈 그림 30장 → 게임용 webp + 메타(JS)
# - 의상 안에서는 가장 큰 그림에 맞춰 키를 맞춘다(PDF 붉은 선). 키 = 머리 꼭대기(몸통 위, 들어 올린 손 제외) ~ 디딘 발 끝
# - 발 끝을 같은 바닥선에, 몸통 가운데를 캔버스 가운데에 → 포즈가 바뀌어도 몸이 튀지 않고, 좌우 반전도 제자리
import sys, json, numpy as np
from PIL import Image
SRC, OUT, META = sys.argv[1], sys.argv[2], sys.argv[3]   # 예: py tools/girl2d-prep.py "../docs/Teammate_/B컷 모음" assets/girl2d girl2d_meta.js
OUTFITS = [('santa', '산타걸'), ('reindeer', '루돌프'), ('mustang', '무스탕'), ('coat', '코트'), ('mori', '목도리')]
POSES = ['think', 'v', 'fheart', 'flower', 'cheek', 'smile']
NAMES = ['고민', '브이', '손하트', '꽃받침', '볼하트', '미소']
def measure(a):
    ys, xs = np.where(a > 40); bottom = ys.max(); top = ys.min(); h = bottom - top
    band = (ys > top + 0.35 * h) & (ys < top + 0.6 * h); cx = np.median(xs[band])
    near = np.abs(xs - cx) < 0.11 * a.shape[1]; head = ys[near].min()
    return dict(bottom=int(bottom), head=int(head), cx=float(cx))
imgs = {}
for oid, oname in OUTFITS:
    for pi, (pid, pn) in enumerate(zip(POSES, NAMES)):
        im = Image.open(f'{SRC}/{oname}{pi} - {pn}.png').convert('RGBA'); a = np.asarray(im)[..., 3]
        imgs[(oid, pid)] = (im, measure(a))
BASE, MIDX, S = 1180, 416, 1.0   # 832×1216 원본 좌표계 기준 바닥선·가운데
placed = {}
for oid, _ in OUTFITS:
    ref = max(m['bottom'] - m['head'] for (o, p), (im, m) in imgs.items() if o == oid)
    for pid in POSES:
        im, m = imgs[(oid, pid)]; s = ref / (m['bottom'] - m['head'])
        W, H = round(im.width * s), round(im.height * s)
        r = im.resize((W, H), Image.LANCZOS)
        ox, oy = round(MIDX - m['cx'] * s), round(BASE - m['bottom'] * s)
        placed[(oid, pid)] = (r, ox, oy, m, s)
# 30장 공통 캔버스: 전체 합집합 경계 + 여백
x0 = min(ox + int(np.where(np.asarray(r)[..., 3] > 20)[1].min()) for r, ox, oy, m, s in placed.values()) - 8
x1 = max(ox + int(np.where(np.asarray(r)[..., 3] > 20)[1].max()) for r, ox, oy, m, s in placed.values()) + 8
y0 = min(oy + int(np.where(np.asarray(r)[..., 3] > 20)[0].min()) for r, ox, oy, m, s in placed.values()) - 8
y1 = BASE + 6
# 가운데 대칭(좌우 반전 시 제자리) — 가운데에서 더 먼 쪽에 맞춘다
half = max(MIDX - x0, x1 - MIDX); x0, x1 = MIDX - half, MIDX + half
CW, CH = x1 - x0, y1 - y0
OUTH = 760; k = OUTH / CH; OW = round(CW * k)
meta = {'w': OW, 'h': OUTH, 'base': round((BASE - y0) * k) / OUTH, 'img': {}}
for (oid, pid), (r, ox, oy, m, s) in placed.items():
    c = Image.new('RGBA', (CW, CH), (0, 0, 0, 0)); c.alpha_composite(r, (ox - x0, oy - y0))
    c = c.resize((OW, OUTH), Image.LANCZOS)
    a = np.asarray(c)[..., 3]; ys, xs = np.where(a > 60)
    c.save(f'{OUT}/{oid}_{pid}.webp', quality=88, method=6)
    # 얼굴 가운데: 머리 꼭대기 아래 키의 0~22% 줄, 몸 가운데 ±9% 안의 살색 픽셀 무게중심 (귀·뿔 장식은 살색이 아니라 빠진다)
    rgb = np.asarray(c)[..., :3].astype(int); R, G, B = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    top = (oy - y0 + m['head'] * s) * k; fh = (m['bottom'] - m['head']) * s * k
    yy, xx = np.mgrid[0:OUTH, 0:OW]
    skin = (a > 200) & (R > 170) & (R > G + 12) & (G > B) & (R - B > 30) & (R - B < 120) & (yy > top) & (yy < top + 0.22 * fh) & (np.abs(xx - OW / 2) < 0.09 * OW)
    hy = yy[skin].mean() if skin.sum() > 50 else top + 0.12 * fh; hx = xx[skin].mean() if skin.sum() > 50 else OW / 2
    meta['img'][f'{oid}_{pid}'] = {'bb': [round(xs.min() / OW, 4), round(ys.min() / OUTH, 4), round(xs.max() / OW, 4), round(ys.max() / OUTH, 4)], 'head': [round(hx / OW, 4), round(hy / OUTH, 4)]}
# 키(머리~발) 기준: 모리(머리 장식 없음) 브이 포즈
mm = placed[('mori', 'v')]; meta['figH'] = round((mm[3]['bottom'] - mm[3]['head']) * mm[4] * k / OUTH, 4)
open(META, 'w', encoding='utf-8').write('// 자동 생성(tools/girl2d-prep.py): 2D 여자친구 그림 메타. bb=불투명 경계(0~1), head=얼굴 가운데(0~1), base=발 바닥선, figH=모리 키 비율\nexport const G2D = ' + json.dumps(meta, ensure_ascii=False) + ';\n')
print('canvas', OW, OUTH, 'base', meta['base'], 'figH', meta['figH'])
