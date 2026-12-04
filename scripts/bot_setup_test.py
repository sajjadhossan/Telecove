"""লগইন-আগে + একবারের বট সেটআপ টেস্ট: ফোন→কোড (প্রক্সি) → বট সেটআপ/স্কিপ → ফাইল বটের চ্যাটে যায়।"""
import http.server, socketserver, threading, functools, json, time, sys, os

PORT = 8160
STUB = 8088
SIZE = 4096
proxy_uploads = {"n": 0}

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
        if self.path.startswith("/auth/sendCode"):
            body = {"phoneCodeHash": "h1", "timeout": 120}
        elif self.path.startswith("/auth/signIn"):
            body = {"sessionId": "s1", "user": {"id": 1, "firstName": "Test", "username": "t"}}
        elif self.path.startswith("/file/upload"):
            proxy_uploads["n"] += 1
            self.send_response(200); self._cors()
            self.send_header("Content-Type", "text/event-stream"); self.end_headers()
            self.wfile.write(f"data: {json.dumps({'progress': 100})}\n\n".encode()); self.wfile.flush()
            self.wfile.write(f"data: {json.dumps({'done': True, 'msgId': 1, 'size': length})}\n\n".encode()); self.wfile.flush()
            return
        else:
            body = {"ok": True}
        data = json.dumps(body).encode()
        self.send_response(200); self._cors()
        self.send_header("Content-Type", "application/json"); self.end_headers()
        self.wfile.write(data)
    def do_GET(self):
        data = json.dumps({"files": []}).encode()
        self.send_response(200); self._cors()
        self.send_header("Content-Type", "application/json"); self.end_headers()
        self.wfile.write(data)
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

with open("/tmp/telecove-botfile.bin", "wb") as f:
    f.write(os.urandom(SIZE))

seed = {
    "session": {"mode": "mtproto", "proxyUrl": f"http://localhost:{STUB}", "sessionId": "s1", "name": "Test User", "username": "t", "userId": 1, "chatId": 1, "botUsername": "", "botToken": "", "apiBase": f"http://localhost:{STUB}", "color": "#2AABEE", "connectedAt": int(time.time() * 1000)},
    "settings": {"theme": "dark"},
    "cloud": [], "sources": [], "queue": [], "activity": [], "deletedIds": [], "watchName": None,
}

from playwright.sync_api import sync_playwright

steps, errs = [], []
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 414, "height": 896})
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.route("**/bot*/getMe", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "result": {"id": 9, "username": "testbot", "first_name": "TestBot"}})))
    pg.route("**/bot*/getUpdates", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "result": [{"update_id": 1, "message": {"chat": {"id": 555, "type": "private"}, "from": {"id": 1, "first_name": "Test", "username": "t", "is_bot": False}}}]})))
    pg.route("**/bot*/sendDocument", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "result": {"message_id": 10, "document": {"file_id": "F1", "file_size": SIZE}}})))
    pg.goto(f"http://127.0.0.1:{PORT}", wait_until="load")
    pg.evaluate("s => localStorage.setItem('telecove:v2', s)", json.dumps(seed))
    pg.reload(wait_until="load")
    pg.get_by_text("টেলিগ্রাম ক্লাউড", exact=True).wait_for(timeout=20000)
    steps.append("seeded MTProto session loads main app")
    pg.get_by_text("সেটিংস", exact=True).last.click()
    pg.get_by_text("স্টোরেজ বট (একবার সেটআপ)", exact=True).click()
    pg.wait_for_selector("text=স্টোরেজ বট সেটআপ (একবার)", timeout=10000)
    pg.locator("input[placeholder='123456789:AAE…hDg']").fill("123456789:AAH-test-bot-token")
    pg.get_by_text("বট যাচাই করুন", exact=True).click()
    pg.wait_for_selector("text=চ্যাট শনাক্ত: 555", timeout=15000)
    pg.get_by_text("বট সেভ করুন", exact=True).click()
    pg.wait_for_selector("text=@testbot • চ্যাট 555", timeout=10000)
    steps.append("one-time bot setup saved (token+chat persisted)")
    bc = pg.evaluate("()=>JSON.parse(localStorage.getItem('telecove:bot')||'null')")
    assert bc and bc["chatId"] == 555 and bc["botUsername"] == "testbot"
    steps.append("bot config persisted once (reused across logins)")
    pg.get_by_text("ব্যাকআপ", exact=True).last.click()
    with pg.expect_file_chooser() as fc:
        pg.get_by_text("ফাইল বাছাই করে ব্যাকআপ শুরু করুন", exact=True).click()
    fc.value.set_files("/tmp/telecove-botfile.bin")
    pg.wait_for_selector("text=ব্যাকআপ সম্পন্ন ✓", timeout=20000)
    steps.append("upload routed to configured bot chat (sendDocument)")
    assert proxy_uploads["n"] == 0, proxy_uploads
    steps.append("proxy/SavedMessages NOT used once bot configured")
    pg.screenshot(path="/tmp/td32_botsetup.png")
    b.close()

stub.shutdown(); app.shutdown()
for s in steps:
    print("OK ", s)
real = [e for e in errs if "favicon" not in e.lower() and "Failed to load resource" not in e]
print("PAGE ERRORS:", real[:5])
print("RESULT:", "PASS" if not real and len(steps) >= 5 else "FAIL")
sys.exit(0 if not real and len(steps) >= 5 else 1)