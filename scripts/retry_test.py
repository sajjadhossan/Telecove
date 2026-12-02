"""অটো-রিট্রই ব্যাকঅফ টেস্ট: ব্যর্থ আপলোড → ব্যাকঅফ কাউন্টডাউন → নিজে থেকে আবার চেষ্টা → চেষ্টা-কাউন্ট বাড়ে।"""
import http.server, socketserver, threading, functools, json, time, sys, os

PORT = 8134
Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory="dist")
socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", PORT), Handler)
threading.Thread(target=httpd.serve_forever, daemon=True).start()

with open("/tmp/telecove-retry-test.bin", "wb") as f:
    f.write(os.urandom(120 * 1024))

seed = {
    "session": {"mode": "bot", "name": "Test User", "username": "t", "userId": 1, "chatId": 1, "botUsername": "b", "botToken": "123456789:AAH-invalid-retry-test", "apiBase": "https://api.telegram.org", "color": "#2AABEE", "connectedAt": int(time.time() * 1000)},
    "settings": {"theme": "dark", "wifiOnly": False},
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
    fc.value.set_files("/tmp/telecove-retry-test.bin")
    pg.wait_for_selector("text=অটো-রিট্রই", timeout=20000)
    steps.append("failed upload scheduled auto-retry with backoff countdown")
    pg.wait_for_selector("text=চেষ্টা 1/4", timeout=25000)
    steps.append("AUTO-RETRY ran by itself (attempt 1/4 after backoff)")
    pg.screenshot(path="/tmp/td8_retry.png")
    b.close()

httpd.shutdown()
for s in steps:
    print("OK ", s)
real = [e for e in errs if "favicon" not in e.lower() and "Failed to load resource" not in e]
print("PAGE ERRORS:", real[:5])
print("RESULT:", "PASS" if not real and len(steps) >= 2 else "FAIL")
sys.exit(0 if not real and len(steps) >= 2 else 1)