"""Saved Messages ইনডেক্স রিফ্রেশ টেস্ট: টেস্ট-ফিক্সচার প্রক্সি stub → অটো-রিফ্রেশ → ড্রাইভে ফাইল → রিস্টোর।"""
import http.server, socketserver, threading, functools, json, time, sys, os

PORT = 8132
STUB = 8099
FILES = [
    {"msgId": 901, "name": "old-photo.jpg", "size": 123456, "date": int(time.time() * 1000) - 86400000},
    {"msgId": 902, "name": "old-doc.pdf", "size": 2222, "date": int(time.time() * 1000) - 172800000},
]
PAYLOAD = os.urandom(123456)

class Stub(http.server.BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
    def do_OPTIONS(self):
        self.send_response(204); self._cors(); self.end_headers()
    def do_GET(self):
        if self.path.startswith("/file/list"):
            body = json.dumps({"files": FILES}).encode()
            self.send_response(200); self._cors()
            self.send_header("Content-Type", "application/json"); self.end_headers()
            self.wfile.write(body)
        elif self.path.startswith("/file/download"):
            self.send_response(200); self._cors()
            self.send_header("Content-Type", "application/octet-stream")
            self.send_header("Content-Length", str(len(PAYLOAD))); self.end_headers()
            self.wfile.write(PAYLOAD)
        else:
            self.send_response(404); self._cors(); self.end_headers()
    def log_message(self, *a):
        pass

class App(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory="dist", **kw)
    def log_message(self, *a):
        pass

socketserver.TCPServer.allow_reuse_address = True
stub = socketserver.TCPServer(("127.0.0.1", STUB), Stub)
threading.Thread(target=stub.serve_forever, daemon=True).start()
app = socketserver.TCPServer(("127.0.0.1", PORT), App)
threading.Thread(target=app.serve_forever, daemon=True).start()

seed = {
    "session": {"mode": "mtproto", "proxyUrl": f"http://localhost:{STUB}", "sessionId": "s-test", "name": "Test User", "username": "t", "userId": 1, "chatId": 1, "botUsername": "", "botToken": "", "apiBase": f"http://localhost:{STUB}", "color": "#2AABEE", "connectedAt": int(time.time() * 1000)},
    "settings": {"theme": "dark"},
    "cloud": [], "sources": [], "queue": [], "activity": [], "deletedIds": [], "watchName": None,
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
    pg.wait_for_selector("text=রিফ্রেশ সম্পন্ন", timeout=15000)
    steps.append("auto index refresh after MTProto login (toast)")

    pg.get_by_text("ড্রাইভ", exact=True).last.click()
    pg.get_by_text("সব ফাইল", exact=True).first.click()
    pg.wait_for_selector("text=old-photo.jpg", timeout=10000)
    pg.wait_for_selector("text=old-doc.pdf", timeout=10000)
    steps.append("pre-existing Telegram files visible in drive")

    pg.get_by_text("old-photo.jpg", exact=True).last.click()
    pg.wait_for_selector("text=ফাইল ডিটেইল", timeout=10000)
    pg.get_by_text("ডিভাইসে রিস্টোর করুন", exact=True).click()
    pg.wait_for_selector("text=ডিভাইসে রিস্টোর করা", timeout=20000)
    steps.append("restore of pre-existing file completed via proxy download")
    pg.screenshot(path="/tmp/td6_refresh.png")
    pg.locator('[aria-label="বন্ধ করুন"]').first.click()
    pg.wait_for_timeout(400)
    pg.locator('[aria-label="ফিরে যান"]').first.click()
    pg.wait_for_timeout(400)

    pg.get_by_text("সেটিংস", exact=True).last.click()
    pg.get_by_text("ইনডেক্স রিফ্রেশ (Saved Messages)", exact=True).click()
    pg.wait_for_selector("text=ইনডেক্স আপ টু ডেট", timeout=15000)
    steps.append("manual refresh dedupes (no duplicates)")
    b.close()

stub.shutdown(); app.shutdown()
for s in steps:
    print("OK ", s)
real = [e for e in errs if "favicon" not in e.lower() and "Failed to load resource" not in e]
print("PAGE ERRORS:", real[:5])
print("RESULT:", "PASS" if not real and len(steps) >= 4 else "FAIL")
sys.exit(0 if not real and len(steps) >= 4 else 1)