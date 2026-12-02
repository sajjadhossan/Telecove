"""ব্যাকআপ থেকে ফেরত আনা start — end-to-end: এক ট্যাপে সব রিস্টোর কিউ → আসল ডাউনলোড → সম্পন্ন।"""
import http.server, socketserver, threading, functools, json, time, sys, os

PORT = 8133
STUB = 8098
PAYLOAD = os.urandom(64 * 1024)

class Stub(http.server.BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
    def do_OPTIONS(self):
        self.send_response(204); self._cors(); self.end_headers()
    def do_GET(self):
        if self.path.startswith("/file/download"):
            time.sleep(0.9)  # বাস্তবসম্মত লেটেন্সি — uploading স্টেট দৃশ্যমান হয়
            self.send_response(200); self._cors()
            self.send_header("Content-Type", "application/octet-stream")
            self.send_header("Content-Length", str(len(PAYLOAD))); self.end_headers()
            self.wfile.write(PAYLOAD)
        else:
            self.send_response(404); self._cors(); self.end_headers()
    def do_POST(self):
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
    "session": {"mode": "mtproto", "proxyUrl": f"http://localhost:{STUB}", "sessionId": "s-rest", "name": "Test User", "username": "t", "userId": 1, "chatId": 1, "botUsername": "", "botToken": "", "apiBase": f"http://localhost:{STUB}", "color": "#2AABEE", "connectedAt": now},
    "settings": {"theme": "dark"},
    "cloud": [
        {"id": "c1", "sourceId": "tg:901", "name": "old-photo.jpg", "category": "photos", "size": len(PAYLOAD), "uploadedAt": now - 86400000, "msgId": 901, "fileId": "901"},
        {"id": "c2", "sourceId": "tg:902", "name": "old-doc.pdf", "category": "documents", "size": len(PAYLOAD), "uploadedAt": now - 172800000, "msgId": 902, "fileId": "902"},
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
    pg.get_by_text("ব্যাকআপ", exact=True).last.click()
    pg.wait_for_selector("text=সব ফাইল ফেরত আনুন (2টি)", timeout=10000)
    steps.append("restore start button live with count")
    pg.get_by_text("সব ফাইল ফেরত আনুন (2টি)", exact=True).click()
    pg.wait_for_selector("text=রিস্টোর হচ্ছে…", timeout=15000)
    steps.append("RESTORE STARTED: queue downloading")
    pg.wait_for_selector("text=রিস্টোর সম্পন্ন ✓", timeout=20000)
    steps.append("restore completed via real proxy download")
    pg.wait_for_selector("text=সব ফাইল ফেরত আনা হয়েছে ✓", timeout=15000)
    steps.append("button reflects completion (no duplicate start)")
    pg.screenshot(path="/tmp/td7_restore.png")
    b.close()

stub.shutdown(); app.shutdown()
for s in steps:
    print("OK ", s)
real = [e for e in errs if "favicon" not in e.lower() and "Failed to load resource" not in e]
print("PAGE ERRORS:", real[:5])
print("RESULT:", "PASS" if not real and len(steps) >= 4 else "FAIL")
sys.exit(0 if not real and len(steps) >= 4 else 1)