import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKSPACE = ROOT.parent.parent  # /workspace

def merge_tamna():
    ratings_path = WORKSPACE / "downloads" / "tamna-food-naver-ratings.json"
    tamna_path = ROOT / "web" / "tamna.json"
    if not ratings_path.exists():
        print("No tamna-food-naver-ratings.json found, skipping tamna.")
        return 0
    ratings = json.loads(ratings_path.read_text(encoding="utf-8"))
    data = json.loads(tamna_path.read_text(encoding="utf-8"))
    items = data["items"]
    updated = 0
    for k, v in ratings.items():
        idx = int(k)
        if 0 <= idx < len(items):
            row = items[idx]
            r = v.get("rating")
            rev = v.get("reviews")
            if r is not None or rev is not None:
                base = row[:8]
                while len(base) < 8:
                    base.append(None)
                items[idx] = base + [r, rev]
                updated += 1
    tamna_path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Merged {updated} Tamna ratings into {tamna_path}")
    return updated

def merge_goodprice():
    ratings_path = WORKSPACE / "downloads" / "goodprice-naver-ratings.json"
    good_path = ROOT / "web" / "goodprice.json"
    if not ratings_path.exists():
        print("No goodprice-naver-ratings.json found, skipping goodprice.")
        return 0
    ratings = json.loads(ratings_path.read_text(encoding="utf-8"))
    data = json.loads(good_path.read_text(encoding="utf-8"))
    updated = 0
    for shop in data["shops"]:
        info = ratings.get(shop["id"])
        if info:
            if info.get("rating") is not None:
                shop["rating"] = info["rating"]
            else:
                shop.pop("rating", None)
            if info.get("reviews") is not None:
                shop["reviews"] = info["reviews"]
            else:
                shop.pop("reviews", None)
            if info.get("rating") is not None or info.get("reviews") is not None:
                updated += 1
    good_path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Merged {updated} Goodprice ratings into {good_path}")
    return updated

if __name__ == "__main__":
    merge_tamna()
    merge_goodprice()
