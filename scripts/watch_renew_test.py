"""ওয়াচ অনুমতি নবায়ন UX টেস্ট: থেমে থাকা ওয়াচের স্ট্যাটাস + নবায়ন বাটন + হ্যান্ডেল-নেই ফলব্যাক।"""
import http.server, socketserver, threading, functools, json, time, sys

PORT = 8138
Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory="dist")
socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", PORT), Handler)
threading.Thread(target=httpd.serve_forever, daemon=True).start()

seed = {
    "session": {"mode": "bot", "name": "Test User", "username": "t", "userId": 1, "chatId": 1, "botUsername": "b", "botToken": "123456789:AAH-invalid-watch", "apiBase": "https://api.telegram.org", "color": "#2AABEE", "connectedAt": int(time.time() * 1000)},
    "settings": {"theme": "dark"},
    "cloud": [], "sources": [], "queue": [], "activity": [], "deletedIds": [],
    "watchName": None, "watchPending": "MyFolder",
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
    pg.wait_for_selector("text=ওয়াচ থেমে আছে: MyFolder", timeout=10000)
    steps.append("stopped watch shows status (not silent)")
    pg.wait_for_selector("text=ওয়াচ অনুমতি নবায়ন করুন", timeout=10000)
    steps.append("renew button visible")
    pg.get_by_text("ওয়াচ অনুমতি নবায়ন করুন", exact=True).click()
    pg.wait_for_selector("text=ফোল্ডার হ্যান্ডেল নেই", timeout=10000)
    steps.append("missing-handle fallback honest toast")
    pg.wait_for_selector("text=ওয়াচ থেমে আছে", state="detached", timeout=10000)
    steps.append("stale pending cleared after fallback")
    pg.screenshot(path="/tmp/td10_watch.png")
    b.close()

httpd.shutdown()
for s in steps:
    print("OK ", s)
real = [e for e in errs if "favicon" not in e.lower() and "Failed to load resource" not in e]
print("PAGE ERRORS:", real[:5])
print("RESULT:", "PASS" if not real and len(steps) >= 4 else "FAIL")
sys.exit(0 if not real and len(steps) >= 4 else 1)