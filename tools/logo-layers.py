# 팀원 로고 → 레이어별 webp + 위치 메타 (logo_meta.js)
# - 붙어 있는 조각(알파 연결 성분) 단위로 나누고, 붙어 나온 글자 줄은 글자 사이 가장 얇은 세로줄에서 자른다
# - 작은 부스러기는 가까운 레이어에 붙이고, 우하단 제미나이 별은 지운다
# 사용: py tools/logo-layers.py <로고.webp> <out_dir> <meta.js> [<원본크기_png_dir>]
# 로고가 바뀌면 아래 CFG 에 조각 대표 좌표와 자르는 x 를 적는다 (원본 1344×756 기준)
import sys, os, json, numpy as np
from PIL import Image
from scipy import ndimage as nd
SRC, OUT, META = sys.argv[1], sys.argv[2], sys.argv[3]; FULL = sys.argv[4] if len(sys.argv) > 4 else None
CFG = {
  'Logo_01.webp': {
    'parts': {   # 이름: 대표 좌표 (여러 개면 합친다)
      'corner_tl': [(110, 220)], 'corner_tr': [(1234, 220)], 'corner_bl': [(110, 536)], 'corner_br': [(1234, 536)],
      'dot': [(155, 260)], 'rec_txt': [(198, 260), (231, 260)],
      'snow_1': [(846, 249)], 'snow_2': [(111, 354)], 'snow_3': [(1229, 426)], 'snow_4': [(250, 522)],
    },
    'rows': [   # 붙은 글자 줄: 대표 좌표, 자르는 x, 글자 이름
      ((230, 380), [318, 483, 652], ['g_bbi', 'g_kkeut', 'g_ha', 'g_myeon']),
      ((930, 390), [1008], ['g_B', 'g_cut']),
    ],
    'gemini': (1224, 636),
  },
}
cfg = CFG[os.path.basename(SRC)]
A = np.asarray(Image.open(SRC).convert('RGBA')).copy(); a = A[..., 3]
lab, n = nd.label(nd.binary_closing(a > 40, iterations=2))
H, W = a.shape; xx = np.mgrid[0:H, 0:W][1]
def comp(x, y):
    r = lab[max(0, y - 12):y + 12, max(0, x - 12):x + 12]; assert (r > 0).any(), (x, y)
    return np.bincount(r[r > 0]).argmax()
owner = np.zeros_like(lab); names = []
def put(mask, name): names.append(name); owner[mask & (owner == 0)] = len(names)
used = set()
for name, pts in cfg['parts'].items():
    m = np.zeros_like(a, bool)
    for p in pts: c = comp(*p); used.add(c); m |= lab == c
    put(m, name)
for seed, cuts, gl in cfg['rows']:
    c = comp(*seed); used.add(c); m = lab == c; edges = [-1] + cuts + [W + 1]
    for i, g in enumerate(gl): put(m & (xx >= edges[i]) & (xx < edges[i + 1]), g)
gem = comp(*cfg['gemini']); used.add(gem)
rest = (a > 0) & (owner == 0) & (lab != gem)
dist, (iy, ix) = nd.distance_transform_edt(owner == 0, return_indices=True)
near = rest & (dist < 40); owner[near] = owner[iy[near], ix[near]]
A[owner == 0] = 0
ys, xs = np.where(owner > 0); X0, Y0, X1, Y1 = xs.min() - 4, ys.min() - 4, xs.max() + 5, ys.max() + 5
meta = {'w': int(X1 - X0), 'h': int(Y1 - Y0), 'layers': []}
for f in os.listdir(OUT):
    if f.endswith('.webp'): os.remove(os.path.join(OUT, f))
for li, name in enumerate(names, 1):
    lm = owner == li; ly, lx = np.where(lm); x0, y0, x1, y1 = lx.min(), ly.min(), lx.max() + 1, ly.max() + 1
    L = np.zeros_like(A); L[lm] = A[lm]
    Image.fromarray(L[y0:y1, x0:x1]).save(f'{OUT}/{name}.webp', quality=92, method=6)
    if FULL: Image.fromarray(L).save(f'{FULL}/{li:02d}_{name}.png')
    meta['layers'].append({'id': name, 'x': int(x0 - X0), 'y': int(y0 - Y0), 'w': int(x1 - x0), 'h': int(y1 - y0)})
if FULL: Image.fromarray(A).save(f'{FULL}/00_합본_제미나이제거.png')
open(META, 'w', encoding='utf-8', newline='\n').write('// 자동 생성(tools/logo-layers.py): 로고 레이어 위치 (로고 영역 기준 px)\nexport const LOGO = ' + json.dumps(meta, ensure_ascii=False) + ';\n')
print(meta['w'], meta['h'], [l['id'] for l in meta['layers']])
