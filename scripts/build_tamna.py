#!/usr/bin/env python3
"""제주 탐나는전 가맹점 CSV → web/tamna.json

원본: data/tamna_merchants.csv
  공공데이터포털 「제주특별자치도_탐나는전 가맹점 데이터」(연 1회 갱신)
  컬럼: 가맹점명, 가맹점 주소, 가맹점 업종, 캐시백 인센티브 가맹점 여부, QR 가맹점 여부, 2026년 아동건강체험활동비 사용 여부

출력 형식(용량을 줄이려고 배열로 압축):
  { "updated": "2026-03-31", "source": "...", "cats": [업종...],
    "items": [[이름, 주소, 업종index, 캐시백(0/1), QR(0/1), 아동체험비(0/1)], ...] }
"""
import csv, io, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'data', 'tamna_merchants.csv')
OUT = os.path.join(ROOT, 'web', 'tamna.json')
UPDATED = '2026-03-31'


def read_rows(path):
    raw = open(path, 'rb').read()
    for enc in ('utf-8-sig', 'cp949'):
        try:
            text = raw.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    else:
        sys.exit('CSV 인코딩을 읽지 못했습니다')
    return list(csv.reader(io.StringIO(text)))


def main():
    rows = read_rows(SRC)
    header = rows[0]
    idx = {name: i for i, name in enumerate(header)}
    need = ['가맹점명', '가맹점 주소', '가맹점 업종', '캐시백 인센티브 가맹점 여부', 'QR 가맹점 여부', '2026년 아동건강체험활동비 사용 여부']
    for n in need:
        if n not in idx:
            sys.exit(f'컬럼이 없습니다: {n} / 실제: {header}')

    cats, cat_i = [], {}
    items = []
    for r in rows[1:]:
        if len(r) < len(header):
            continue
        name = r[idx['가맹점명']].strip()
        addr = r[idx['가맹점 주소']].strip()
        cat = r[idx['가맹점 업종']].strip() or '기타'
        if not name:
            continue
        addr = addr.replace('제주특별자치도 ', '', 1).replace('제주특별자치도', '', 1).strip()
        if cat not in cat_i:
            cat_i[cat] = len(cats)
            cats.append(cat)
        bit = lambda v: 1 if v.strip().upper() == 'Y' else 0
        items.append([name, addr, cat_i[cat],
                      bit(r[idx['캐시백 인센티브 가맹점 여부']]),
                      bit(r[idx['QR 가맹점 여부']]),
                      bit(r[idx['2026년 아동건강체험활동비 사용 여부']])])

    data = {
        'updated': UPDATED,
        'source': '제주특별자치도_탐나는전 가맹점 데이터(공공데이터포털)',
        'cats': cats,
        'items': items,
    }
    body = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write(body)
    print(f'{len(items):,}곳 → {OUT} ({len(body.encode()):,} bytes)')


if __name__ == '__main__':
    main()
