"""ডুপ্লিকেট শনাক্তকরণ টেস্ট: ব্যাজ, ফিল্টার চিপ, বাল্ক ডিলিটে ডুপ্লিকেট পরিষ্কার।"""
import http.server, socketserver, threading, functools, json, time, sys

PORT = 8147
STUB = 8093

class Stub(http.server.BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
    def do_OPTIONS(self):
        self.send_response(204); self._cors(); self.end_headers()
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

Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory="dist")
socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", PORT), Handler)
threading.Thread(target=httpd.serve_forever, daemon=True).start()
stub = socketserver.TCPServer(("127.0.0.1", STUB), Stub)
threading.Thread(target=stub.serve_forever, daemon=True).start()

now = int(time.time() * 1000)
seed = {
    "session": {"mode": "mtproto", "proxyUrl": f"http://localhost:{STUB}", "sessionId": "s-dup", "name": "Test User", "username": "t", "userId": 1, "chatId": 1, "botUsername": "", "botToken": "", "apiBase": f"http://localhost:{STUB}", "color": "#2AABEE", "connectedAt": now},
    "settings": {"theme": "dark"},
    "cloud": [
        {"id": "c1", "sourceId": "s1", "name": "same.jpg", "category": "photos", "size": 1000, "uploadedAt": now - 3600000, "msgId": 1, "fileId": "f1"},
        {"id": "c2", "sourceId": "s2", "name": "same.jpg", "category": "photos", "size": 1000, "uploadedAt": now - 7200000, "msgId": 2, "fileId": "f2"},
        {"id": "c3", "sourceId": "s3", "name": "unique.pdf", "category": "documents", "size": 2000, "uploadedAt": now - 1800000, "msgId": 3, "fileId": "f3"},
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
    pg.get_by_text("ড্রাইভ", exact=True).last.click()
    pg.get_by_text("সব ফাইল", exact=True).first.click()
    pg.wait_for_selector("text=ডুপ্লিকেট (2)", timeout=10000)
    steps.append("duplicate filter chip with count")
    assert pg.get_by_text("ডুপ্লিকেট", exact=True).count() >= 2
    steps.append("duplicate badges on both copies")
    pg.get_by_text("ডুপ্লিকেট (2)", exact=True).click()
    pg.wait_for_timeout(600)
    assert pg.get_by_text("unique.pdf").count() == 0
    steps.append("filter shows only duplicates")
    pg.get_by_text("same.jpg", exact=True).first.click(delay=600)
    pg.wait_for_selector("text=সব নিন", timeout=10000)
    pg.get_by_text("সব নিন", exact=True).click()
    pg.locator('[aria-label="bulk-delete"]').click()
    pg.get_by_text("ডিলিট করুন", exact=True).click()
    pg.wait_for_selector("text=unique.pdf", timeout=10000)
    steps.append("bulk delete removed duplicates, unique file remains")
    assert pg.get_by_text("ডুপ্লিকেট (", exact=False).count() == 0
    steps.append("chip auto-hidden when no duplicates left")
    pg.screenshot(path="/tmp/td19_dup.png")
    b.close()

httpd.shutdown(); stub.shutdown()
for s in steps:
    print("OK ", s)
real = [e for e in errs if "favicon" not in e.lower() and "Failed to load resource" not in e]
print("PAGE ERRORS:", real[:5])
print("RESULT:", "PASS" if not real and len(steps) >= 5 else "FAIL")
sys.exit(0 if not real and len(steps) >= 5 else 1)