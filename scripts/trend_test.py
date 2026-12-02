"""ব্যাকআপ ট্রেন্ড চার্ট টেস্ট: আসল অ্যাক্টিভিটি ডেটা থেকে ৭ দিনের বার চার্ট ও মোট।"""
import http.server, socketserver, threading, functools, json, time, sys

PORT = 8141
Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory="dist")
socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", PORT), Handler)
threading.Thread(target=httpd.serve_forever, daemon=True).start()

now = int(time.time() * 1000)
DAY = 86400000
MB = 1024 * 1024
act = [
    {"id": "a1", "type": "backup", "title": "x1.jpg", "size": 5 * MB, "at": now - 3600000},
    {"id": "a2", "type": "backup", "title": "x2.jpg", "size": 3 * MB, "at": now - 7200000},
    {"id": "a3", "type": "backup", "title": "y.mp4", "size": 4 * MB, "at": now - DAY - 3600000},
    {"id": "a4", "type": "backup", "title": "z.pdf", "size": 2 * MB, "at": now - 3 * DAY},
    {"id": "a5", "type": "restore", "title": "r.jpg", "size": 9 * MB, "at": now - 1800000},  # গণনায় আসবে না
]
seed = {
    "session": {"mode": "bot", "name": "Test User", "username": "t", "userId": 1, "chatId": 1, "botUsername": "b", "botToken": "123456789:AAH-invalid-trend", "apiBase": "https://api.telegram.org", "color": "#2AABEE", "connectedAt": now},
    "settings": {"theme": "dark"},
    "cloud": [], "sources": [], "queue": [], "activity": act, "deletedIds": [], "watchName": None,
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
    pg.wait_for_selector("text=ব্যাকআপ ট্রেন্ড (৭ দিন)", timeout=20000)
    steps.append("trend card rendered on home")
    pg.wait_for_selector("text=14 MB মোট", timeout=10000)
    steps.append("7-day total from real activity (5+3+4+2=14 MB, restore excluded)")
    pg.wait_for_selector("text=8.0 MB", timeout=10000)
    steps.append("today bar label (8.0 MB) visible")
    pg.screenshot(path="/tmp/td13_trend.png")
    b.close()

httpd.shutdown()
for s in steps:
    print("OK ", s)
real = [e for e in errs if "favicon" not in e.lower() and "Failed to load resource" not in e]
print("PAGE ERRORS:", real[:5])
print("RESULT:", "PASS" if not real and len(steps) >= 3 else "FAIL")
sys.exit(0 if not real and len(steps) >= 3 else 1)