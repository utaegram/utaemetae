"""행정안전부 착한가격업소 CSV → 천안시분 추출 + 주소 좌표 변환 → web/goodprice.json

사용: python -I scripts/build_goodprice.py data/goodprice_dl/goodprice.csv
좌표: 오픈스트리트맵 Nominatim (키 불필요, 초당 1회 제한 준수). 결과는 data/geocode_cache.json 에 저장해 재실행 시 재사용.
"""
import csv, json, os, re, sys, time, urllib.parse, urllib.request
from datetime import date

src = sys.argv[1]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
cache_f = os.path.join(ROOT, 'data', 'geocode_cache.json')
cache = json.load(open(cache_f, encoding='utf-8')) if os.path.exists(cache_f) else {}

def clean_addr(a):
    a = re.sub(r'\(.*?\)', ' ', a)                 # (신부동) 같은 괄호 제거
    m = re.match(r'(.*?(?:로|길)\s*\d+(?:-\d+)?)', a)  # 도로명 + 건물번호까지만
    return re.sub(r'\s+', ' ', (m.group(1) if m else a)).strip()

def geocode(addr):
    if addr in cache: return cache[addr]
    q = urllib.parse.urlencode({'q': addr, 'format': 'json', 'limit': 1, 'countrycodes': 'kr'})
    req = urllib.request.Request(f'https://nominatim.openstreetmap.org/search?{q}', headers={'User-Agent': 'cheonsa-oil-app/1.0'})
    try:
        r = json.loads(urllib.request.urlopen(req, timeout=20).read().decode('utf-8'))
        cache[addr] = [float(r[0]['lat']), float(r[0]['lon'])] if r else None
    except Exception as e:
        print('  오류', addr, e); return None
    time.sleep(1.1)
    return cache[addr]

rows = [r for r in csv.DictReader(open(src, encoding='utf-8-sig')) if '천안' in (r.get('시군') or '')]
out = []
for i, r in enumerate(rows):
    addr = r['주소'].strip()
    ca = clean_addr(addr)
    g = geocode(ca)
    if g and not (36.6 <= g[0] <= 37.0 and 127.0 <= g[1] <= 127.4): g = None  # 천안 밖으로 잡히면 버림
    menus = []
    for k in range(1, 5):
        m, p = (r.get(f'메뉴{k}') or '').strip(), (r.get(f'가격{k}') or '').strip()
        if m:
            try: p = int(float(p))
            except ValueError: p = None
            menus.append([m, p])
    out.append({'id': f'g{i}', 'name': r['업소명'].strip(), 'cat': r['업종'].strip(), 'addr': addr, 'nav_addr': ca,
                'lat': g and round(g[0], 6), 'lng': g and round(g[1], 6), 'menus': menus})
    if i % 20 == 0:
        print(f'{i}/{len(rows)}', flush=True)
        json.dump(cache, open(cache_f, 'w', encoding='utf-8'), ensure_ascii=False)
json.dump(cache, open(cache_f, 'w', encoding='utf-8'), ensure_ascii=False)
json.dump({'source': '행정안전부_착한가격업소 현황(2026-09-30 기준)', 'built': str(date.today()), 'shops': out},
          open(os.path.join(ROOT, 'web', 'goodprice.json'), 'w', encoding='utf-8'), ensure_ascii=False)
print('완료', len(out), '곳 / 좌표 있음', sum(1 for o in out if o['lat']), '곳')
