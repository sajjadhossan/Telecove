"""তারিখ-রেঞ্জ ফিল্টার টেস্ট: আজ / গত ৭ দিন / সব + টাইপ-ফিল্টারের সাথে কম্বিনেশন।"""
import http.server, socketserver, threading, functools, json, time, sys

PORT = 8149
Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory="dist")
socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", PORT), Handler)
threading.Thread(target=httpd.serve_forever, daemon=True).start()

now = int(time.time() * 1000)
DAY = 86400000
seed = {
    "session": {"mode": "bot", "name": "Test User", "username": "t", "userId": 1, "chatId": 1, "botUsername": "b", "botToken": "123456789:AAH-invalid-range", "apiBase": "https://api.telegram.org", "color": "#2AABEE", "connectedAt": now},
    "settings": {"theme": "dark"},
    "cloud": [], "sources": [], "queue": [],
    "activity": [
        {"id": "r1", "type": "backup", "title": "r-today-1.jpg", "size": 1000, "at": now - 3600000},
        {"id": "r2", "type": "restore", "title": "r-today-2.jpg", "size": 1000, "at": now - 7200000},
        {"id": "r3", "type": "backup", "title": "r-3d.jpg", "size": 1000, "at": now - 3 * DAY},
        {"id": "r4", "type": "system", "title": "r-10d", "at": now - 10 * DAY},
    ],
    "deletedIds": [], "watchName": None,
}

from playwright.sync_api import sync_playwright

steps, errs = [], []
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 414, "height": 896})
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(f"http://127.0.0.1:{PORT}", wait_until="load")
    pg.evaluate("s => localStorage.setItem('telecove:v2', s)", json.dumps(seed))
    pg.reload(wait_until="load")
    pg.wait_for_selector("text=টেলিগ্রাম ক্লাউড", timeout=20000)
    pg.get_by_text("অ্যাক্টিভিটি", exact=True).last.click()
    pg.wait_for_selector("text=4টি ঘটনা", timeout=10000)
    steps.append("default 'সব' shows all 4")
    pg.get_by_text("আজ", exact=True).first.click()
    pg.wait_for_selector("text=2টি ঘটনা", timeout=10000)
    steps.append("'আজ' range narrows to today's 2")
    pg.get_by_text("গত ৭ দিন", exact=True).click()
    pg.wait_for_selector("text=3টি ঘটনা", timeout=10000)
    steps.append("'গত ৭ দিন' shows 3")
    pg.get_by_text("ব্যাকআপ", exact=True).first.click()
    pg.wait_for_selector("text=2টি ঘটনা", timeout=10000)
    vis = pg.evaluate("()=>[...document.querySelectorAll('div')].filter(d=>d.textContent==='r-today-2.jpg' && d.getBoundingClientRect().top>=0 && d.getBoundingClientRect().top<896).length")
    assert vis == 0, vis
    steps.append("range + type filter combine (backup within 7d = 2)")
    pg.get_by_text("সব", exact=True).last.click()
    pg.wait_for_timeout(700)
    assert pg.get_by_text("2টি ঘটনা").count() >= 1
    steps.append("range 'সব' keeps type filter (2 backups, system/restore excluded)")
    pg.screenshot(path="/tmp/td21_range.png")
    b.close()

httpd.shutdown()
for s in steps:
    print("OK ", s)
real = [e for e in errs if "favicon" not in e.lower() and "Failed to load resource" not in e]
print("PAGE ERRORS:", real[:5])
print("RESULT:", "PASS" if not real and len(steps) >= 5 else "FAIL")
sys.exit(0 if not real and len(steps) >= 5 else 1)