import json
import re

with open('/workspace/ranjit-electronics/products_raw.json', 'r', encoding='utf-8') as f:
    data = json.load(f)

products = data['products']
categories = data['categories']

def esc(s):
    """Escape a string for use in a JS single-quoted string."""
    if not s:
        return ''
    s = str(s)
    s = s.replace('\\', '\\\\')
    s = s.replace("'", "\\'")
    s = s.replace('\n', ' ')
    s = s.replace('\r', '')
    return s

lines = []
lines.append('// ============================================================')
lines.append('// RANJIT ELECTRONICS - Product Data')
lines.append('// Auto-generated from Vyapar backup: RanjitElectronics_12-08-2026.vyb')
lines.append('// Total products: {} | Categories: {} | Images: {}'.format(
    len(products), len(categories), sum(1 for p in products if p.get('image'))
))
lines.append('// ============================================================')
lines.append('')
lines.append('const CATEGORIES = [')
lines.append('  "All",')
# Sort categories by id (keys are strings from JSON)
for cid in sorted(categories.keys(), key=lambda x: int(x)):
    cname = categories[cid]
    lines.append('  {},'.format(json.dumps(cname)))
lines.append('];')
lines.append('')
lines.append('const PRODUCTS = [')

for p in products:
    price = p.get('price') or 0
    mrp   = p.get('mrp') or price
    if mrp < price:
        mrp = price
    stock = p.get('stock') or 0

    lines.append('  {')
    lines.append('    id: {},'.format(p['id']))
    lines.append("    name: '{}',".format(esc(p.get('name', ''))))
    lines.append('    price: {},'.format(price))
    lines.append('    mrp: {},'.format(mrp))
    lines.append('    stock: {},'.format(stock))
    lines.append("    category: '{}',".format(esc(p.get('category', 'General'))))
    lines.append("    code: '{}',".format(esc(p.get('code', ''))))
    lines.append("    hsn: '{}',".format(esc(p.get('hsn', ''))))
    lines.append("    location: '{}',".format(esc(p.get('location', ''))))
    lines.append("    description: '{}',".format(esc(p.get('description', ''))))
    lines.append("    image: '{}',".format(esc(p.get('image', ''))))
    lines.append('  },')

lines.append('];')
lines.append('')
lines.append('// Make available globally')
lines.append('if (typeof window !== "undefined") {')
lines.append('  window.PRODUCTS = PRODUCTS;')
lines.append('  window.CATEGORIES = CATEGORIES;')
lines.append('}')
lines.append('')
lines.append('if (typeof module !== "undefined") {')
lines.append('  module.exports = { PRODUCTS, CATEGORIES };')
lines.append('}')

output = '\n'.join(lines)
with open('/workspace/ranjit-electronics/products.js', 'w', encoding='utf-8') as f:
    f.write(output)

size_kb = len(output) / 1024
print('products.js written: {:.0f} KB, {} products, {} categories, {} with images'.format(
    size_kb, len(products), len(categories), sum(1 for p in products if p.get('image'))
))