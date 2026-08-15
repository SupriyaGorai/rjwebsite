import sqlite3
import json
import os
import base64

DB = '/workspace/ranjit-electronics/vyb_extracted/ranjit electronics1628002371603.vyp'
OUT_JSON = '/workspace/ranjit-electronics/products_raw.json'
IMG_DIR = '/workspace/ranjit-electronics/assets/product-images'

os.makedirs(IMG_DIR, exist_ok=True)

conn = sqlite3.connect(DB)
conn.row_factory = sqlite3.Row
cur = conn.cursor()

# ── 1. Build category map (item_category_id / item_category_name) ─────────────
cur.execute('SELECT item_category_id, item_category_name FROM kb_item_categories')
categories = {}
for row in cur.fetchall():
    categories[row['item_category_id']] = row['item_category_name']
print(f"Categories loaded: {len(categories)}")
for k, v in categories.items():
    print(f"  {k}: {v}")

# ── 2. Build item→category map ────────────────────────────────────────────────
cur.execute('SELECT item_id, category_id FROM kb_item_categories_mapping')
item_cat_map = {}
for row in cur.fetchall():
    item_cat_map.setdefault(row['item_id'], []).append(row['category_id'])
print(f"\nItems with category: {len(item_cat_map)}")

# ── 3. Extract and save images ────────────────────────────────────────────────
cur.execute('SELECT item_id, item_image_bitmap FROM kb_item_images')
item_img_map = {}
saved = 0
for row in cur.fetchall():
    item_id = row['item_id']
    blob = row['item_image_bitmap']
    if not blob or not item_id:
        continue
    img_filename = f"item_{item_id}.jpg"
    img_filepath = os.path.join(IMG_DIR, img_filename)
    try:
        if isinstance(blob, (bytes, bytearray)):
            with open(img_filepath, 'wb') as f:
                f.write(blob)
        else:
            raw = base64.b64decode(blob)
            with open(img_filepath, 'wb') as f:
                f.write(raw)
        # Only store first image per item
        if item_id not in item_img_map:
            item_img_map[item_id] = f"assets/product-images/{img_filename}"
        saved += 1
    except Exception as e:
        pass
print(f"Images saved: {saved}, unique items with image: {len(item_img_map)}")

# ── 4. Extract all items ──────────────────────────────────────────────────────
cur.execute('SELECT * FROM kb_items')
all_rows = cur.fetchall()
print(f"\nTotal rows in kb_items: {len(all_rows)}")

products = []
for row in all_rows:
    d = dict(row)

    item_id   = d.get('item_id')
    name      = (d.get('item_name') or '').strip()
    if not name:
        continue

    # Skip inactive
    if d.get('item_is_active') == 0:
        continue

    price     = float(d.get('item_sale_unit_price') or 0)
    mrp       = float(d.get('item_mrp') or 0)
    if mrp < price:
        mrp = price
    purchase  = float(d.get('item_purchase_unit_price') or 0)
    stock     = float(d.get('item_stock_quantity') or 0)
    desc      = (d.get('item_description') or '').strip()
    code      = (d.get('item_code') or '').strip()
    hsn       = (d.get('item_hsn_sac_code') or '').strip()
    location  = (d.get('item_location') or '').strip()
    wholesale = float(d.get('item_wholesale_price') or 0)
    min_stock = float(d.get('item_min_stock_quantity') or 0)

    # Tax ID → rate lookup
    tax_id = d.get('item_tax_id')

    # Category
    cat_ids   = item_cat_map.get(item_id, [])
    cat_names = [categories[cid] for cid in cat_ids if cid in categories]
    category  = cat_names[0] if cat_names else 'General'

    # Image
    image = item_img_map.get(item_id, '')

    products.append({
        'id':             item_id,
        'name':           name,
        'price':          price,
        'mrp':            mrp,
        'purchase_price': purchase,
        'wholesale_price': wholesale,
        'stock':          stock,
        'min_stock':      min_stock,
        'description':    desc,
        'code':           code,
        'hsn':            hsn,
        'location':       location,
        'category':       category,
        'all_categories': cat_names,
        'image':          image,
    })

print(f"Active products extracted: {len(products)}")

# ── 5. Category summary ───────────────────────────────────────────────────────
from collections import Counter
cat_counts = Counter(p['category'] for p in products)
print("\n=== Products per category ===")
for cat, count in sorted(cat_counts.items(), key=lambda x: -x[1]):
    print(f"  {cat}: {count}")

# ── 6. Price stats ────────────────────────────────────────────────────────────
prices = [p['price'] for p in products if p['price'] > 0]
print(f"\nProducts with price > 0: {len(prices)}")
print(f"Products with price = 0: {len(products) - len(prices)}")
if prices:
    print(f"Price range: Rs.{min(prices):.0f} - Rs.{max(prices):.0f}")

# ── 7. Sample products ────────────────────────────────────────────────────────
print("\n=== Sample products (first 5 per category) ===")
shown = {}
for p in products:
    cat = p['category']
    if shown.get(cat, 0) < 3:
        print(f"  [{p['id']}] {p['name']} | Rs.{p['price']} | {cat} | loc:{p['location']} | img:{bool(p['image'])}")
        shown[cat] = shown.get(cat, 0) + 1

# ── 8. Save JSON ──────────────────────────────────────────────────────────────
with open(OUT_JSON, 'w', encoding='utf-8') as f:
    json.dump({
        'categories': categories,
        'products': products
    }, f, ensure_ascii=False, indent=2)
print(f"\nJSON saved: {OUT_JSON}")
print(f"Total products: {len(products)}")
print(f"Total categories: {len(categories)}")
print(f"Total images: {len(item_img_map)}")

conn.close()
print("Done.")