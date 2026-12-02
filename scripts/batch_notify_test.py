"""ব্যাচ-সারাংশ নোটিফিকেশন টেস্ট: ব্যাচ শেষে ঠিক একটি নোটিফিকেশন (সফল/ব্যর্থ + সাইজ)।"""
import http.server, socketserver, threading, functools, json, time, sys, os

PORT = 8139
STUB = 8097

class Stub(http.server.BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
    def do_OPTIONS(self):
        self.send_response(204); self._cors(); self.end_headers()
    def do_POST(self):
        if self.path.startswith("/file/upload"):
            self.send_response(200); self._cors()
            self.send_header("Content-Type", "text/event-stream"); self.end_headers()
            for ev in [{"progress": 40}, {"progress": 100}, {"done": True, "msgId": 777}]:
                self.wfile.write(f"data: {json.dumps(ev)}\n\n".encode()); self.wfile.flush()
                time.sleep(0.3)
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

with open("/tmp/telecove-batch-test.bin", "wb") as f:
    f.write(os.urandom(80 * 1024))

seed = {
    "session": {"mode": "mtproto", "proxyUrl": f"http://localhost:{STUB}", "sessionId": "s-batch", "name": "Test User", "username": "t", "userId": 1, "chatId": 1, "botUsername": "", "botToken": "", "apiBase": f"http://localhost:{STUB}", "color": "#2AABEE", "connectedAt": int(time.time() * 1000)},
    "settings": {"theme": "dark", "notifications": True},
    "cloud": [], "sources": [], "queue": [], "activity": [], "deletedIds": [], "watchName": None,
}

from playwright.sync_api import sync_playwright

steps, errs = [], []
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 414, "height": 896})
    ctx.add_init_script("""
      window.__notes = [];
      class N { constructor(t, o) { window.__notes.push({ t, body: (o && o.body) || '' }); } }
      N.permission = 'granted';
      N.requestPermission = () => Promise.resolve('granted');
      window.Notification = N;
    """)
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(f"http://127.0.0.1:{PORT}", wait_until="load")
    pg.evaluate("s => localStorage.setItem('telecove:v2', s)", json.dumps(seed))
    pg.reload(wait_until="load")
    pg.wait_for_selector("text=টেলিগ্রাম ক্লাউড", timeout=20000)
    pg.get_by_text("ব্যাকআপ", exact=True).last.click()
    with pg.expect_file_chooser() as fc:
        pg.get_by_text("ফাইল বাছাই করে ব্যাকআপ শুরু করুন", exact=True).click()
    fc.value.set_files("/tmp/telecove-batch-test.bin")
    pg.wait_for_selector("text=ব্যাকআপ সম্পন্ন ✓", timeout=20000)
    steps.append("batch upload completed")
    pg.wait_for_function("() => (window.__notes || []).length >= 1", timeout=15000)
    notes = pg.evaluate("() => window.__notes")
    assert len(notes) == 1, f"expected exactly 1 notification, got {len(notes)}"
    steps.append("exactly ONE batch notification (no per-file spam)")
    assert "1টি সফল" in notes[0]["body"] and "0টি ব্যর্থ" in notes[0]["body"], notes[0]
    steps.append("summary has success/fail counts: " + notes[0]["body"])
    pg.get_by_text("অ্যাক্টিভিটি", exact=True).last.click()
    pg.wait_for_selector("text=ব্যাচ সারাংশ: 1টি সফল, 0টি ব্যর্থ", timeout=10000)
    steps.append("batch summary also in activity log")
    pg.screenshot(path="/tmp/td11_batch.png")
    b.close()

stub.shutdown(); app.shutdown()
for s in steps:
    print("OK ", s)
real = [e for e in errs if "favicon" not in e.lower() and "Failed to load resource" not in e]
print("PAGE ERRORS:", real[:5])
print("RESULT:", "PASS" if not real and len(steps) >= 4 else "FAIL")
sys.exit(0 if not real and len(steps) >= 4 else 1)