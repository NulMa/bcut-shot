# 팀원 로고(Logo_00.webp) → 레이어별 webp + 위치 메타 (logo_meta.js)
# - 붙어 있는 조각(알파 연결 성분) 단위로 나누고, 붙어서 나온 "끗하면" 은 글자 사이 가장 얇은 세로줄에서 자른다
# - 작은 털 부스러기는 가까운 레이어에 붙이고, 우하단 제미나이 별은 지운다
# 사용: py tools/logo-layers.py <Logo_00.webp> <out_dir> <meta.js> [<full_png_dir>]
import sys, json, numpy as np
from PIL import Image
from scipy import ndimage as nd
SRC, OUT, META = sys.argv[1], sys.argv[2], sys.argv[3]; FULL = sys.argv[4] if len(sys.argv) > 4 else None
im = Image.open(SRC).convert('RGBA'); A = np.asarray(im).copy(); a = A[..., 3]
lab, n = nd.label(nd.binary_closing(a > 40, iterations=2))
H, W = a.shape; yy, xx = np.mgrid[0:H, 0:W]
def comp_at(x, y): return lab[y, x]
# 이름 붙일 큰 조각: 대표 좌표로 찾는다 (원본 1344×756 기준)
SEEDS = {
  'corner_tl': (270, 110), 'corner_tr': (1075, 110), 'corner_bl': (270, 640), 'corner_br': (1075, 640),
  'dot': (287, 155), 'star_r': (1095, 247), 'star_l': (275, 522),
  'g_bbi': (410, 270), 'g_merged': (800, 280), 'g_B': (420, 520), 'g_cut': (610, 510),
}
GEMINI = (1224, 636)
ids = {}
for k, (x, y) in SEEDS.items():
    r = lab[max(0, y - 25):y + 25, max(0, x - 25):x + 25]; v = np.bincount(r[r > 0]).argmax() if (r > 0).any() else 0
    assert v, k; ids[k] = v
gem = lab[GEMINI[1], GEMINI[0]] or np.bincount(lab[612:660, 1200:1248][lab[612:660, 1200:1248] > 0]).argmax()
owner = np.zeros_like(lab)          # 픽셀 → 레이어 번호
names = []
def put(mask, name): names.append(name); owner[mask] = len(names)
for k in ['corner_tl', 'corner_tr', 'corner_bl', 'corner_br', 'dot', 'star_r', 'star_l', 'g_bbi', 'g_B', 'g_cut']: put(lab == ids[k], k)
m = lab == ids['g_merged']
put(m & (xx < 697), 'g_kkeut'); put(m & (xx >= 697) & (xx < 869), 'g_ha'); put(m & (xx >= 869), 'g_myeon')
# B 옆 흔들림 줄 (큰 조각이 아닌 것 중 B 근처)
big = set(ids.values()) | {gem}
shake = np.zeros_like(m)
for i in range(1, n + 1):
    if i in big: continue
    cm = lab == i; ys, xs = np.where(cm)
    if 300 < xs.mean() < 530 and 400 < ys.mean() < 645 and cm.sum() > 120: shake |= cm
put(shake, 'shake_B')
# 남은 털 부스러기: 40px 안의 가장 가까운 레이어에 붙이고, 아니면 버린다. 제미나이는 버린다
rest = (a > 0) & (owner == 0) & (lab != gem)
dist, (iy, ix) = nd.distance_transform_edt(owner == 0, return_indices=True)
near = rest & (dist < 40); owner[near] = owner[iy[near], ix[near]]
A[(owner == 0)] = 0   # 제미나이·먼 부스러기 제거
# 레이어 저장: 잘라 낸 webp + 원본 좌표
ys, xs = np.where(owner > 0); X0, Y0, X1, Y1 = xs.min() - 4, ys.min() - 4, xs.max() + 5, ys.max() + 5
meta = {'w': int(X1 - X0), 'h': int(Y1 - Y0), 'layers': []}
for li, name in enumerate(names, 1):
    lm = owner == li; ly, lx = np.where(lm); x0, y0, x1, y1 = lx.min(), ly.min(), lx.max() + 1, ly.max() + 1
    L = np.zeros_like(A); L[lm] = A[lm]
    Image.fromarray(L[y0:y1, x0:x1]).save(f'{OUT}/{name}.webp', lossless=False, quality=90, method=6)
    if FULL: Image.fromarray(L).save(f'{FULL}/{li:02d}_{name}.png')
    meta['layers'].append({'id': name, 'x': int(x0 - X0), 'y': int(y0 - Y0), 'w': int(x1 - x0), 'h': int(y1 - y0)})
if FULL: Image.fromarray(A).save(f'{FULL}/00_합본_제미나이제거.png')
open(META, 'w', encoding='utf-8').write('// 자동 생성(tools/logo-layers.py): 로고 레이어 위치 (로고 영역 기준 px)\nexport const LOGO = ' + json.dumps(meta, ensure_ascii=False) + ';\n')
print(meta['w'], meta['h'], [l['id'] for l in meta['layers']])
