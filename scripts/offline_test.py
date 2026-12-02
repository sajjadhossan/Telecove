"""অফলাইন-সচেতন ট্রান্সফার টেস্ট: offline ইভেন্টে অটো-পজ, online ইভেন্টে অটো-রিজিউম।"""
import http.server, socketserver, threading, functools, json, time, sys, os

PORT = 8144
STUB = 8095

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
            for pct in [20, 40, 60, 80, 100]:
                self.wfile.write(f"data: {json.dumps({'progress': pct})}\n\n".encode()); self.wfile.flush()
                time.sleep(0.6)
            self.wfile.write(f"data: {json.dumps({'done': True, 'msgId': 444})}\n\n".encode()); self.wfile.flush()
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

with open("/tmp/telecove-offline-test.bin", "wb") as f:
    f.write(os.urandom(2 * 1024 * 1024))

seed = {
    "session": {"mode": "mtproto", "proxyUrl": f"http://localhost:{STUB}", "sessionId": "s-off", "name": "Test User", "username": "t", "userId": 1, "chatId": 1, "botUsername": "", "botToken": "", "apiBase": f"http://localhost:{STUB}", "color": "#2AABEE", "connectedAt": int(time.time() * 1000)},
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
    fc.value.set_files("/tmp/telecove-offline-test.bin")
    pg.wait_for_selector("text=আপলোড হচ্ছে…", timeout=15000)
    steps.append("upload running")
    pg.evaluate("""() => {
      Object.defineProperty(navigator, 'onLine', { get: () => false, configurable: true });
      window.dispatchEvent(new Event('offline'));
    }""")
    pg.wait_for_selector("text=অফলাইনে অটো-পজ", timeout=10000)
    steps.append("offline event auto-paused running transfer")
    pg.evaluate("""() => {
      Object.defineProperty(navigator, 'onLine', { get: () => true, configurable: true });
      window.dispatchEvent(new Event('online'));
    }""")
    pg.wait_for_selector("text=নেটওয়ার্ক ফিরেছে", timeout=10000)
    steps.append("online event toast: auto-resume")
    pg.wait_for_selector("text=ব্যাকআপ সম্পন্ন ✓", timeout=25000)
    steps.append("transfer auto-resumed and completed")
    pg.screenshot(path="/tmp/td16_offline.png")
    b.close()

stub.shutdown(); app.shutdown()
for s in steps:
    print("OK ", s)
real = [e for e in errs if "favicon" not in e.lower() and "Failed to load resource" not in e]
print("PAGE ERRORS:", real[:5])
print("RESULT:", "PASS" if not real and len(steps) >= 4 else "FAIL")
sys.exit(0 if not real and len(steps) >= 4 else 1)