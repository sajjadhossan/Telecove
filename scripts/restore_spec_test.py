"""রিস্টোর স্পেক টেস্ট: সেটিংস (স্থান+কনফ্লিক্ট নীতি), মাল্টি-রিস্টোর, ব্যর্থ রিস্টোরের কারণ+পুনরায় চেষ্টা।"""
import http.server, socketserver, threading, functools, json, time, sys, os

PORT = 8153
STUB = 8092
calls = {"n": 0}
PAYLOAD = os.urandom(32 * 1024)

class Stub(http.server.BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
    def do_OPTIONS(self):
        self.send_response(204); self._cors(); self.end_headers()
    def do_GET(self):
        if self.path.startswith("/file/download"):
            calls["n"] += 1
            if calls["n"] == 1:
                self.send_response(500); self._cors()
                self.send_header("Content-Type", "application/json"); self.end_headers()
                self.wfile.write(json.dumps({"error": "সার্ভার ত্রুটি (পরীক্ষা)"}).encode())
            else:
                self.send_response(200); self._cors()
                self.send_header("Content-Type", "application/octet-stream")
                self.send_header("Content-Length", str(len(PAYLOAD))); self.end_headers()
                self.wfile.write(PAYLOAD)
        else:
            self.send_response(404); self._cors(); self.end_headers()
    def do_POST(self):
        length = int(self.headers.get("Content-Length") or 0)
        if length:
            self.rfile.read(length)
        body = json.dumps({"ok": True}).encode()
        self.send_response(200); self._cors()
        self.send_header("Content-Type", "application/json"); self.end_headers()
        self.wfile.write(body)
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

now = int(time.time() * 1000)
seed = {
    "session": {"mode": "mtproto", "proxyUrl": f"http://localhost:{STUB}", "sessionId": "s-rs", "name": "Test User", "username": "t", "userId": 1, "chatId": 1, "botUsername": "", "botToken": "", "apiBase": f"http://localhost:{STUB}", "color": "#2AABEE", "connectedAt": now},
    "settings": {"theme": "dark"},
    "cloud": [
        {"id": "c1", "sourceId": "s1", "name": "r1.jpg", "category": "photos", "size": len(PAYLOAD), "uploadedAt": now, "msgId": 1, "fileId": "1"},
        {"id": "c2", "sourceId": "s2", "name": "r2.jpg", "category": "photos", "size": len(PAYLOAD), "uploadedAt": now, "msgId": 2, "fileId": "2"},
    ],
    "sources": [], "queue": [], "activity": [], "deletedIds": [], "watchName": None,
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
    pg.get_by_text("সেটিংস", exact=True).last.click()
    pg.wait_for_selector("text=রিস্টোর সেটিংস", timeout=10000)
    pg.wait_for_selector("text=একই নামের ফাইল থাকলে", timeout=10000)
    steps.append("restore settings: destination + conflict policy")
    pg.get_by_text("নাম বদলে", exact=True).last.click()
    pg.wait_for_timeout(700)
    saved = pg.evaluate("()=>JSON.parse(localStorage.getItem('telecove:v2')).settings.restoreConflict")
    assert saved == "rename", saved
    steps.append("conflict policy persists (rename)")
    pg.get_by_text("ড্রাইভ", exact=True).last.click()
    pg.get_by_text("সব ফাইল", exact=True).first.click()
    pg.get_by_text("r1.jpg", exact=True).last.click(delay=600)
    pg.wait_for_selector("text=সব নিন", timeout=10000)
    pg.get_by_text("সব নিন", exact=True).click()
    pg.locator('[aria-label="bulk-restore"]').click()
    pg.wait_for_timeout(600)
    pg.locator('[aria-label="ফিরে যান"]').first.click()
    pg.wait_for_timeout(600)
    pg.get_by_text("ব্যাকআপ", exact=True).last.click()
    pg.wait_for_selector("text=সার্ভার ত্রুটি (পরীক্ষা)", timeout=15000)
    steps.append("multi-restore: one failed with real reason, one done")
    pg.get_by_text("পুনরায় রিস্টোর", exact=True).first.click()
    pg.wait_for_selector("text=রিস্টোর সম্পন্ন ✓", timeout=20000)
    assert pg.get_by_text("রিস্টোর সম্পন্ন ✓").count() >= 2
    steps.append("failed restore retried successfully (both done)")
    pg.screenshot(path="/tmp/td25_restorespec.png")
    b.close()

stub.shutdown(); app.shutdown()
for s in steps:
    print("OK ", s)
real = [e for e in errs if "favicon" not in e.lower() and "Failed to load resource" not in e]
print("PAGE ERRORS:", real[:5])
print("RESULT:", "PASS" if not real and len(steps) >= 4 else "FAIL")
sys.exit(0 if not real and len(steps) >= 4 else 1)