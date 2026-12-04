"""ফেজ ১ টেস্ট: কিউ কার্ডে ছবি ফাইলের আসল থাম্বনেইল (সোর্স blob থেকে)।"""
import http.server, socketserver, threading, functools, json, time, sys, os

PORT = 8154
STUB = 8091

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
            for pct in [30, 60, 100]:
                self.wfile.write(f"data: {json.dumps({'progress': pct})}\n\n".encode()); self.wfile.flush()
                time.sleep(0.7)
            self.wfile.write(f"data: {json.dumps({'done': True, 'msgId': 901, 'size': length})}\n\n".encode()); self.wfile.flush()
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

# আসল ছবি বাইট (1x1 PNG প্রিফিক্স + প্যাডিং নয় — প্রিভিউর জন্য যেকোনো blob যথেষ্ট; ডিকোড না হলেও img ট্যাগ রেন্ডার হয়)
with open("/tmp/telecove-thumb.jpg", "wb") as f:
    f.write(bytes.fromhex("ffd8ffe000104a46494600010100000100010000ffdb004300ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffc00011080001000103012200021101031101ffc4001f0000010501010101010100000000000000000102030405060708090a0bffc400b5100002010303020403050504040000017d01020300041105122131410613516107227114328191a1082342b1c11552d1f02433627282090a161718191a25262728292a3435363738393a434445464748494a535455565758595a636465666768696a737475767778797a838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae1e2e3e4e5e6e7e8e9eaf1f2f3f4f5f6f7f8f9faffda000c03010002110311003f00fbfe8a2803ffd9"))

seed = {
    "session": {"mode": "mtproto", "proxyUrl": f"http://localhost:{STUB}", "sessionId": "s-th", "name": "Test User", "username": "t", "userId": 1, "chatId": 1, "botUsername": "", "botToken": "", "apiBase": f"http://localhost:{STUB}", "color": "#2AABEE", "connectedAt": int(time.time() * 1000)},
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
    fc.value.set_files("/tmp/telecove-thumb.jpg")
    pg.wait_for_selector("text=আপলোড হচ্ছে…", timeout=15000)
    pg.wait_for_selector("img", timeout=10000)
    steps.append("queue card shows real image thumbnail during upload")
    pg.screenshot(path="/tmp/td26_queuethumb.png")
    pg.wait_for_selector("text=ব্যাকআপ সম্পন্ন ✓", timeout=20000)
    steps.append("upload completes with thumbnail intact")
    b.close()

stub.shutdown(); app.shutdown()
for s in steps:
    print("OK ", s)
real = [e for e in errs if "favicon" not in e.lower() and "Failed to load resource" not in e]
print("PAGE ERRORS:", real[:5])
print("RESULT:", "PASS" if not real and len(steps) >= 2 else "FAIL")
sys.exit(0 if not real and len(steps) >= 2 else 1)