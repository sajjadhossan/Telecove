"""লাইভ স্পিড + ETA টেস্ট: ধীর SSE আপলোডের সময় হোম হিরোতে MB/s ও ETA দেখায়।"""
import http.server, socketserver, threading, functools, json, time, sys, os

PORT = 8143
STUB = 8096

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
        if self.path.startswith("/file/upload"):
            self.send_response(200); self._cors()
            self.send_header("Content-Type", "text/event-stream"); self.end_headers()
            for pct in [10, 30, 50, 70, 90]:
                self.wfile.write(f"data: {json.dumps({'progress': pct})}\n\n".encode()); self.wfile.flush()
                time.sleep(0.5)
            self.wfile.write(f"data: {json.dumps({'done': True, 'msgId': 555})}\n\n".encode()); self.wfile.flush()
        else:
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

with open("/tmp/telecove-speed-test.bin", "wb") as f:
    f.write(os.urandom(4 * 1024 * 1024))

seed = {
    "session": {"mode": "mtproto", "proxyUrl": f"http://localhost:{STUB}", "sessionId": "s-speed", "name": "Test User", "username": "t", "userId": 1, "chatId": 1, "botUsername": "", "botToken": "", "apiBase": f"http://localhost:{STUB}", "color": "#2AABEE", "connectedAt": int(time.time() * 1000)},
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
    pg.get_by_text("ব্যাকআপ", exact=True).last.click()
    with pg.expect_file_chooser() as fc:
        pg.get_by_text("ফাইল বাছাই করে ব্যাকআপ শুরু করুন", exact=True).click()
    fc.value.set_files("/tmp/telecove-speed-test.bin")
    pg.get_by_text("হোম", exact=True).last.click()
    pg.wait_for_selector("text=MB/s • ETA", timeout=15000)
    steps.append("hero shows live aggregate MB/s + ETA during upload")
    txt = pg.evaluate("()=>document.body.innerText")
    import re
    m = re.search(r"([\d.]+) MB/s • ETA ([^\n]+)", txt)
    assert m and float(m.group(1)) > 0, txt[:200]
    steps.append(f"speed/ETA real values: {m.group(0)}")
    pg.screenshot(path="/tmp/td15_speed.png")
    pg.wait_for_selector("text=সবকিছু ব্যাকআপ করা আছে", timeout=20000)
    steps.append("batch completes after measured transfer")
    b.close()

stub.shutdown(); app.shutdown()
for s in steps:
    print("OK ", s)
real = [e for e in errs if "favicon" not in e.lower() and "Failed to load resource" not in e]
print("PAGE ERRORS:", real[:5])
print("RESULT:", "PASS" if not real and len(steps) >= 3 else "FAIL")
sys.exit(0 if not real and len(steps) >= 3 else 1)