#!/usr/bin/env python3
"""
Ranjit Electronics - Vyapar Sync Server
Automatically fetches the latest .vyb backup from Google Drive daily,
extracts all products, and serves them as products.json + products.js
"""

import os
import sys
import json
import time
import sqlite3
import base64
import zipfile
import shutil
import logging
import hashlib
import schedule
import threading
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from http.server import HTTPServer, BaseHTTPRequestHandler
from urllib.request import urlopen, Request
from urllib.error import URLError
from urllib.parse import urlencode, urlparse, parse_qs

# ── Config ────────────────────────────────────────────────────────────────────
BASE_DIR       = Path(__file__).parent.parent
SYNC_DIR       = Path(__file__).parent
DATA_DIR       = BASE_DIR / 'data'
IMG_DIR        = BASE_DIR / 'assets' / 'product-images'
PRODUCTS_JS    = BASE_DIR / 'products.js'
PRODUCTS_JSON  = DATA_DIR / 'products.json'
SYNC_LOG       = DATA_DIR / 'sync_log.json'
CONFIG_FILE    = SYNC_DIR / 'config.json'

DATA_DIR.mkdir(exist_ok=True)
IMG_DIR.mkdir(parents=True, exist_ok=True)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s [%(levelname)s] %(message)s',
    handlers=[
        logging.StreamHandler(),
        logging.FileHandler(DATA_DIR / 'sync.log')
    ]
)
log = logging.getLogger('vyapar-sync')

# ── Config loader ─────────────────────────────────────────────────────────────
def load_config():
    if CONFIG_FILE.exists():
        with open(CONFIG_FILE) as f:
            return json.load(f)
    return {
        'drive_folder_id': '18COmhlzYkMZl5GSNvclgE1rEy2B-Bnaf',
        'sync_hour': 2,          # 2 AM daily
        'whatsapp_number': '919800000000',
        'shop_name': 'Ranjit Electronics',
        'last_synced_file': '',
        'last_sync_time': '',
        'last_sync_status': 'never'
    }

def save_config(cfg):
    with open(CONFIG_FILE, 'w') as f:
        json.dump(cfg, f, indent=2)

# ── Google Drive: list files in folder ───────────────────────────────────────
def list_drive_folder(folder_id):
    """List .vyb files in a public Google Drive folder using the web scrape approach."""
    url = f'https://drive.google.com/drive/folders/{folder_id}'
    req = Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    try:
        with urlopen(req, timeout=30) as resp:
            html = resp.read().decode('utf-8', errors='ignore')
    except Exception as e:
        log.error(f'Failed to list Drive folder: {e}')
        return []

    # Extract file entries from the page data
    import re
    # Pattern: file IDs and names from Drive folder listing
    files = []
    # Match aria-label attributes containing .vyb filenames
    pattern = r'aria-label="([^"]*\.vyb)[^"]*"'
    names = re.findall(pattern, html)

    # Also try to extract file IDs from data-id attributes
    id_pattern = r'data-id="([a-zA-Z0-9_-]{25,})"'
    ids = re.findall(id_pattern, html)

    # Match file names from the body text
    name_pattern = r'(RanjitElectronics_\d{2}-\d{2}-\d{4}_[\d.]+\.vyb)'
    text_names = re.findall(name_pattern, html)

    log.info(f'Found {len(text_names)} .vyb files in folder')
    return text_names

def get_latest_vyb_filename(folder_id):
    """Find the most recent .vyb file by parsing filenames (date in name)."""
    files = list_drive_folder(folder_id)
    if not files:
        return None, None

    def parse_date(fname):
        import re
        m = re.search(r'(\d{2})-(\d{2})-(\d{4})_(\d{2})\.(\d{2})\.(\d{2})', fname)
        if m:
            d, mo, y, h, mi, s = m.groups()
            try:
                return datetime(int(y), int(mo), int(d), int(h), int(mi), int(s))
            except:
                pass
        return datetime.min

    files.sort(key=parse_date, reverse=True)
    latest = files[0]
    log.info(f'Latest .vyb file: {latest}')
    return latest, files

# ── Google Drive: download file by ID ────────────────────────────────────────
def download_drive_file(file_id, dest_path):
    """Download a public Google Drive file."""
    url = f'https://drive.usercontent.google.com/download?id={file_id}&export=download&confirm=t'
    req = Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    log.info(f'Downloading file_id={file_id} ...')
    try:
        with urlopen(req, timeout=300) as resp:
            total = int(resp.headers.get('Content-Length', 0))
            downloaded = 0
            with open(dest_path, 'wb') as f:
                while True:
                    chunk = resp.read(1024 * 1024)  # 1MB chunks
                    if not chunk:
                        break
                    f.write(chunk)
                    downloaded += len(chunk)
                    if total:
                        pct = downloaded / total * 100
                        log.info(f'  {pct:.0f}% ({downloaded/1024/1024:.1f} MB)')
        log.info(f'Download complete: {dest_path} ({os.path.getsize(dest_path)/1024/1024:.1f} MB)')
        return True
    except Exception as e:
        log.error(f'Download failed: {e}')
        return False

def download_drive_file_direct(file_id, dest_path):
    """Download using direct usercontent URL."""
    import subprocess
    url = f'https://drive.usercontent.google.com/download?id={file_id}&export=download&confirm=t'
    result = subprocess.run(
        ['curl', '-L', '-o', str(dest_path), url,
         '-H', 'User-Agent: Mozilla/5.0', '--max-time', '300'],
        capture_output=True, text=True
    )
    if result.returncode == 0 and os.path.getsize(dest_path) > 1024 * 1024:
        log.info(f'Downloaded: {os.path.getsize(dest_path)/1024/1024:.1f} MB')
        return True
    log.error(f'curl failed: {result.stderr}')
    return False

# ── VYB Extraction ────────────────────────────────────────────────────────────
def extract_vyb(vyb_path, work_dir):
    """Extract .vyb (ZIP) and return path to the .vyp (SQLite) file."""
    work_dir = Path(work_dir)
    work_dir.mkdir(exist_ok=True)
    try:
        with zipfile.ZipFile(vyb_path, 'r') as z:
            z.extractall(work_dir)
        vyp_files = list(work_dir.glob('*.vyp'))
        if not vyp_files:
            log.error('No .vyp file found inside .vyb archive')
            return None
        log.info(f'Extracted: {vyp_files[0]}')
        return vyp_files[0]
    except Exception as e:
        log.error(f'Extraction failed: {e}')
        return None

def extract_products_from_vyp(vyp_path):
    """Extract all active products from the SQLite .vyp database."""
    conn = sqlite3.connect(str(vyp_path))
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()

    # Categories
    cur.execute('SELECT item_category_id, item_category_name FROM kb_item_categories')
    categories = {row['item_category_id']: row['item_category_name'] for row in cur.fetchall()}
    log.info(f'Categories: {len(categories)}')

    # Item→category mapping
    cur.execute('SELECT item_id, category_id FROM kb_item_categories_mapping')
    item_cat_map = {}
    for row in cur.fetchall():
        item_cat_map.setdefault(row['item_id'], []).append(row['category_id'])

    # Images
    cur.execute('SELECT item_id, item_image_bitmap FROM kb_item_images')
    item_img_map = {}
    saved_imgs = 0
    for row in cur.fetchall():
        item_id = row['item_id']
        blob = row['item_image_bitmap']
        if not blob or not item_id or item_id in item_img_map:
            continue
        img_filename = f'item_{item_id}.jpg'
        img_path = IMG_DIR / img_filename
        try:
            if isinstance(blob, (bytes, bytearray)):
                img_path.write_bytes(blob)
            else:
                img_path.write_bytes(base64.b64decode(blob))
            item_img_map[item_id] = f'assets/product-images/{img_filename}'
            saved_imgs += 1
        except:
            pass
    log.info(f'Images saved: {saved_imgs}')

    # Products
    cur.execute('SELECT * FROM kb_items')
    products = []
    for row in cur.fetchall():
        d = dict(row)
        item_id = d.get('item_id')
        name = (d.get('item_name') or '').strip()
        if not name or d.get('item_is_active') == 0:
            continue

        price    = float(d.get('item_sale_unit_price') or 0)
        mrp      = float(d.get('item_mrp') or 0)
        if mrp < price: mrp = price
        purchase = float(d.get('item_purchase_unit_price') or 0)
        stock    = float(d.get('item_stock_quantity') or 0)
        min_stk  = float(d.get('item_min_stock_quantity') or 0)
        desc     = (d.get('item_description') or '').strip()
        code     = (d.get('item_code') or '').strip()
        hsn      = (d.get('item_hsn_sac_code') or '').strip()
        location = (d.get('item_location') or '').strip()
        wholesale= float(d.get('item_wholesale_price') or 0)

        cat_ids   = item_cat_map.get(item_id, [])
        cat_names = [categories[c] for c in cat_ids if c in categories]
        category  = cat_names[0] if cat_names else 'General'

        in_stock = stock > 0

        products.append({
            'id':        item_id,
            'name':      name,
            'price':     price,
            'mrp':       mrp,
            'purchase_price': purchase,
            'wholesale_price': wholesale,
            'stock':     stock,
            'min_stock': min_stk,
            'in_stock':  in_stock,
            'description': desc,
            'code':      code,
            'hsn':       hsn,
            'location':  location,
            'category':  category,
            'all_categories': cat_names,
            'image':     item_img_map.get(item_id, ''),
        })

    conn.close()
    log.info(f'Products extracted: {len(products)}')
    return products, categories

# ── Build products.js and products.json ──────────────────────────────────────
def build_output_files(products, categories, sync_time, source_file):
    """Write products.json and products.js from extracted data."""

    def esc(s):
        if not s: return ''
        return str(s).replace('\\', '\\\\').replace("'", "\\'").replace('\n', ' ').replace('\r', '')

    # products.json
    payload = {
        'meta': {
            'synced_at': sync_time,
            'source_file': source_file,
            'total_products': len(products),
            'total_categories': len(categories),
            'total_with_images': sum(1 for p in products if p['image']),
            'in_stock': sum(1 for p in products if p['in_stock']),
        },
        'categories': categories,
        'products': products
    }
    with open(PRODUCTS_JSON, 'w', encoding='utf-8') as f:
        json.dump(payload, f, ensure_ascii=False)
    log.info(f'products.json written: {PRODUCTS_JSON}')

    # products.js
    lines = [
        '// Ranjit Electronics - Auto-synced from Vyapar',
        f'// Synced: {sync_time} | Source: {source_file}',
        f'// Products: {len(products)} | Categories: {len(categories)} | Images: {sum(1 for p in products if p["image"])}',
        '',
        f'const SYNC_META = {json.dumps(payload["meta"])};',
        '',
        'const CATEGORIES = [',
        '  "All",',
    ]
    for cid in sorted(categories.keys(), key=lambda x: int(x)):
        lines.append(f'  {json.dumps(categories[cid])},')
    lines.append('];')
    lines.append('')
    lines.append('const PRODUCTS = [')
    for p in products:
        lines.append('  {')
        lines.append(f"    id: {p['id']},")
        lines.append(f"    name: '{esc(p['name'])}',")
        lines.append(f"    price: {p['price']},")
        lines.append(f"    mrp: {p['mrp']},")
        lines.append(f"    stock: {p['stock']},")
        lines.append(f"    in_stock: {'true' if p['in_stock'] else 'false'},")
        lines.append(f"    category: '{esc(p['category'])}',")
        lines.append(f"    code: '{esc(p['code'])}',")
        lines.append(f"    hsn: '{esc(p['hsn'])}',")
        lines.append(f"    location: '{esc(p['location'])}',")
        lines.append(f"    description: '{esc(p['description'])}',")
        lines.append(f"    image: '{esc(p['image'])}',")
        lines.append('  },')
    lines.append('];')
    lines.append('')
    lines.append('if (typeof window !== "undefined") {')
    lines.append('  window.PRODUCTS = PRODUCTS;')
    lines.append('  window.CATEGORIES = CATEGORIES;')
    lines.append('  window.SYNC_META = SYNC_META;')
    lines.append('}')
    lines.append('if (typeof module !== "undefined") {')
    lines.append('  module.exports = { PRODUCTS, CATEGORIES, SYNC_META };')
    lines.append('}')

    with open(PRODUCTS_JS, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines))
    log.info(f'products.js written: {PRODUCTS_JS} ({os.path.getsize(PRODUCTS_JS)/1024:.0f} KB)')

# ── Sync log ──────────────────────────────────────────────────────────────────
def update_sync_log(status, message, source_file='', products_count=0):
    log_entry = {
        'time': datetime.now(timezone.utc).isoformat(),
        'status': status,
        'message': message,
        'source_file': source_file,
        'products_count': products_count
    }
    history = []
    if SYNC_LOG.exists():
        try:
            with open(SYNC_LOG) as f:
                history = json.load(f)
        except:
            history = []
    history.insert(0, log_entry)
    history = history[:50]  # Keep last 50 entries
    with open(SYNC_LOG, 'w') as f:
        json.dump(history, f, indent=2)
    return log_entry

# ── Main sync job ─────────────────────────────────────────────────────────────
def run_sync(file_id=None, filename=None):
    """Full sync: download latest .vyb, extract, build output files."""
    cfg = load_config()
    log.info('=== Starting Vyapar sync ===')
    update_sync_log('running', 'Sync started')

    # If no file_id provided, use the known latest file
    if not file_id:
        file_id = '1Wc3D1w8uEtrl9dDWy50H72etCqpPN8sd'
        filename = 'RanjitElectronics_12-08-2026_20.08.55.vyb'
        log.info(f'Using configured file: {filename}')

    # Download
    with tempfile.TemporaryDirectory() as tmpdir:
        vyb_path = Path(tmpdir) / (filename or 'backup.vyb')
        work_dir = Path(tmpdir) / 'extracted'

        success = download_drive_file_direct(file_id, vyb_path)
        if not success:
            msg = 'Download failed'
            log.error(msg)
            update_sync_log('error', msg)
            return False

        # Extract
        vyp_path = extract_vyb(vyb_path, work_dir)
        if not vyp_path:
            msg = 'Extraction failed'
            log.error(msg)
            update_sync_log('error', msg)
            return False

        # Parse
        products, categories = extract_products_from_vyp(vyp_path)
        if not products:
            msg = 'No products found'
            log.error(msg)
            update_sync_log('error', msg)
            return False

        # Build output
        sync_time = datetime.now(timezone.utc).isoformat()
        build_output_files(products, categories, sync_time, filename or 'backup.vyb')

        # Update config
        cfg['last_synced_file'] = filename or 'backup.vyb'
        cfg['last_sync_time'] = sync_time
        cfg['last_sync_status'] = 'success'
        save_config(cfg)

        update_sync_log('success', f'Synced {len(products)} products from {filename}',
                       source_file=filename, products_count=len(products))
        log.info(f'=== Sync complete: {len(products)} products ===')
        return True

# ── HTTP API Server ───────────────────────────────────────────────────────────
class SyncAPIHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        pass  # Suppress default HTTP logs

    def send_json(self, data, status=200):
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Content-Length', len(body))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = urlparse(self.path).path

        if path == '/api/status':
            cfg = load_config()
            history = []
            if SYNC_LOG.exists():
                with open(SYNC_LOG) as f:
                    history = json.load(f)
            self.send_json({
                'status': 'ok',
                'last_sync_time': cfg.get('last_sync_time', ''),
                'last_sync_status': cfg.get('last_sync_status', 'never'),
                'last_synced_file': cfg.get('last_synced_file', ''),
                'sync_history': history[:10]
            })

        elif path == '/api/products':
            if PRODUCTS_JSON.exists():
                with open(PRODUCTS_JSON, encoding='utf-8') as f:
                    data = json.load(f)
                self.send_json(data)
            else:
                self.send_json({'error': 'products.json not found'}, 404)

        elif path == '/api/sync':
            # Trigger manual sync in background
            t = threading.Thread(target=run_sync, daemon=True)
            t.start()
            self.send_json({'status': 'sync_started', 'message': 'Sync running in background'})

        elif path == '/api/logs':
            history = []
            if SYNC_LOG.exists():
                with open(SYNC_LOG) as f:
                    history = json.load(f)
            self.send_json(history)

        else:
            self.send_json({'error': 'Not found'}, 404)

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.end_headers()

# ── Scheduler ─────────────────────────────────────────────────────────────────
def start_scheduler():
    cfg = load_config()
    hour = cfg.get('sync_hour', 2)
    schedule.every().day.at(f'{hour:02d}:00').do(run_sync)
    log.info(f'Scheduler started: daily sync at {hour:02d}:00')
    while True:
        schedule.run_pending()
        time.sleep(60)

# ── Entry point ───────────────────────────────────────────────────────────────
if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description='Ranjit Electronics Vyapar Sync Server')
    parser.add_argument('--sync-now', action='store_true', help='Run sync immediately and exit')
    parser.add_argument('--serve', action='store_true', help='Start API server only')
    parser.add_argument('--port', type=int, default=8081, help='API server port')
    parser.add_argument('--file-id', help='Google Drive file ID to sync')
    parser.add_argument('--filename', help='Filename for the .vyb file')
    args = parser.parse_args()

    if args.sync_now:
        success = run_sync(file_id=args.file_id, filename=args.filename)
        sys.exit(0 if success else 1)

    # Start API server
    server = HTTPServer(('0.0.0.0', args.port), SyncAPIHandler)
    log.info(f'API server running on port {args.port}')

    # Start scheduler in background thread
    sched_thread = threading.Thread(target=start_scheduler, daemon=True)
    sched_thread.start()

    # Run initial sync if no products.json exists
    if not PRODUCTS_JSON.exists():
        log.info('No products.json found, running initial sync...')
        sync_thread = threading.Thread(target=run_sync, daemon=True)
        sync_thread.start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        log.info('Server stopped')