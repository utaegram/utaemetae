#!/usr/bin/env python3
"""탐나는전 가맹점 명세(web/tamna.json)에 좌표를 붙인다.

입력
  web/tamna.json                    — 제주특별자치도 CSV에서 만든 목록 {updated, cats, items:[[name,addr,ci,cash,qr,child],...]}
  ../..//downloads/tamna-coords.json — 한국조폐공사 OpenAPI에서 받은 좌표 [{n,a,la,lo,e,k,s},...]

출력
  web/tamna.json — items 각 행 뒤에 [.., lat, lng] (좌표 없으면 생략)

매칭 규칙
  1) 가맹점명 + 도로명주소(괄호 앞까지) 정규화 일치
  2) 실패 시 가맹점명이 좌표 자료에서 유일하면 그 좌표 사용
  3) 그래도 실패하면 좌표 없음
"""
import json, os, re, sys, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TAMNA = os.path.join(ROOT, 'web', 'tamna.json')
COORDS = sys.argv[1] if len(sys.argv) > 1 else '/workspace/downloads/tamna-coords.json'


def norm(s):
    s = unicodedata.normalize('NFKC', s or '')
    s = re.sub(r'\(.*?\)', '', s)          # 괄호 안 상세주소 제거
    s = re.sub(r'제주특별자치도|제주특별자치도 |제주 ', '', s)
    s = re.sub(r'[\s\-.,·]', '', s)
    return s.lower()


def road(s):
    s = re.sub(r'\(.*?\)', '', s or '')
    s = re.sub(r'제주특별자치도|제주 ', '', s)
    return s.strip()


def main():
    d = json.load(open(TAMNA, encoding='utf-8'))
    coords = json.load(open(COORDS, encoding='utf-8'))

    by_key, by_name = {}, {}
    for c in coords:
        la, lo = c.get('la'), c.get('lo')
        if not la or not lo:
            continue
        by_key.setdefault(norm(c['n']) + '|' + norm(road(c['a'])), []).append((la, lo))
        by_name.setdefault(norm(c['n']), []).append((la, lo))

    items, hit, miss = [], 0, 0
    for row in d['items']:
        name, addr = row[0], row[1]
        cands = by_key.get(norm(name) + '|' + norm(road(addr)))
        if not cands:
            n = by_name.get(norm(name))
            cands = n if n and len(n) == 1 else None
        if cands:
            la, lo = cands[0]
            row = row + [round(la, 5), round(lo, 5)]
            hit += 1
        else:
            miss += 1
        items.append(row)

    d['items'] = items
    d['coordSource'] = '한국조폐공사_통합_가맹점기본정보(공공데이터포털)'
    body = json.dumps(d, ensure_ascii=False, separators=(',', ':'))
    with open(TAMNA, 'w', encoding='utf-8') as f:
        f.write(body)
    total = len(items)
    print(f'{total:,}곳 중 좌표 붙음 {hit:,} ({hit/total*100:.1f}%), 못 붙음 {miss:,}')
    print(f'{TAMNA} ({len(body.encode()):,} bytes)')


if __name__ == '__main__':
    main()
