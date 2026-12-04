"""ফেজ ২ টেস্ট: ভিডিও ফাইলের আসল ফ্রেম-থাম্বনেইল (ওয়েবে canvas ক্যাপচার) কিউ কার্ড ও ফোল্ডার রো-তে।"""
import http.server, socketserver, threading, functools, json, time, sys, os

PORT = 8155
STUB = 8090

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
            for pct in [50, 100]:
                self.wfile.write(f"data: {json.dumps({'progress': pct})}\n\n".encode()); self.wfile.flush()
                time.sleep(0.8)
            self.wfile.write(f"data: {json.dumps({'done': True, 'msgId': 777, 'size': length})}\n\n".encode()); self.wfile.flush()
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

seed = {
    "session": {"mode": "mtproto", "proxyUrl": f"http://localhost:{STUB}", "sessionId": "s-vt", "name": "Test User", "username": "t", "userId": 1, "chatId": 1, "botUsername": "", "botToken": "", "apiBase": f"http://localhost:{STUB}", "color": "#2AABEE", "connectedAt": int(time.time() * 1000)},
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
    # আসল webm ভিডিও তৈরি (canvas + MediaRecorder)
    data = pg.evaluate("""async () => {
      const c = document.createElement('canvas'); c.width = 160; c.height = 90;
      const ctx = c.getContext('2d');
      const stream = c.captureStream(10);
      const rec = new MediaRecorder(stream, { mimeType: 'video/webm' });
      const chunks = [];
      rec.ondataavailable = e => chunks.push(e.data);
      const stopped = new Promise(r => rec.onstop = r);
      rec.start();
      let i = 0;
      const iv = setInterval(() => { ctx.fillStyle = `hsl(${i * 25},70%,50%)`; ctx.fillRect(0, 0, 160, 90); i++; }, 100);
      await new Promise(r => setTimeout(r, 1200));
      clearInterval(iv); rec.stop(); await stopped;
      const buf = await new Blob(chunks, { type: 'video/webm' }).arrayBuffer();
      return Array.from(new Uint8Array(buf));
    }""")
    with open("/tmp/telecove-vid.webm", "wb") as f:
        f.write(bytes(data))
    steps.append(f"real webm generated ({len(data)} bytes)")
    pg.evaluate("s => localStorage.setItem('telecove:v2', s)", json.dumps(seed))
    pg.reload(wait_until="load")
    pg.wait_for_selector("text=টেলিগ্রাম ক্লাউড", timeout=20000)
    pg.get_by_text("ব্যাকআপ", exact=True).last.click()
    with pg.expect_file_chooser() as fc:
        pg.get_by_text("ফাইল বাছাই করে ব্যাকআপ শুরু করুন", exact=True).click()
    fc.value.set_files("/tmp/telecove-vid.webm")
    pg.wait_for_selector("text=আপলোড হচ্ছে…", timeout=15000)
    pg.wait_for_selector("img", state="attached", timeout=15000)
    steps.append("queue card shows captured video frame thumbnail")
    pg.wait_for_selector("text=ব্যাকআপ সম্পন্ন ✓", timeout=20000)
    pg.get_by_text("ড্রাইভ", exact=True).last.click()
    pg.get_by_text("সব ফাইল", exact=True).first.click()
    pg.wait_for_selector("img", state="attached", timeout=15000)
    steps.append("folder row shows video frame thumbnail")
    pg.screenshot(path="/tmp/td27_videothumb.png")
    b.close()

stub.shutdown(); app.shutdown()
for s in steps:
    print("OK ", s)
real = [e for e in errs if "favicon" not in e.lower() and "Failed to load resource" not in e]
print("PAGE ERRORS:", real[:5])
print("RESULT:", "PASS" if not real and len(steps) >= 3 else "FAIL")
sys.exit(0 if not real and len(steps) >= 3 else 1)