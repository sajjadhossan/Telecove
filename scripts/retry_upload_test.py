"""ব্যর্থ ফাইল পুনরায় আপলোড টেস্ট: তালিকা + per-file ও সব পুনরায় আপলোড।"""
import http.server, socketserver, threading, functools, json, time, sys

PORT = 8152
Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory="dist")
socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", PORT), Handler)
threading.Thread(target=httpd.serve_forever, daemon=True).start()

now = int(time.time() * 1000)
seed = {
    "session": {"mode": "bot", "name": "Test User", "username": "t", "userId": 1, "chatId": 1, "botUsername": "b", "botToken": "123456789:AAH-invalid-ru", "apiBase": "https://api.telegram.org", "color": "#2AABEE", "connectedAt": now},
    "settings": {"theme": "dark"},
    "sources": [{"id": "s1", "name": "fail.jpg", "category": "photos", "size": 1000, "createdAt": now, "lastModified": now, "source": "pick", "path": "/sdcard/DCIM/fail.jpg"}],
    "cloud": [],
    "queue": [{"id": "q1", "sourceId": "s1", "name": "fail.jpg", "category": "photos", "size": 1000, "progress": 0, "speed": 0, "status": "error", "mode": "manual", "direction": "backup", "error": "Unauthorized", "retries": 4}],
    "activity": [], "deletedIds": [], "watchName": None,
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
    pg.wait_for_selector("text=ব্যর্থ ফাইল পুনরায় আপলোড", timeout=10000)
    pg.get_by_text("/sdcard/DCIM/fail.jpg", exact=True).first.wait_for(timeout=10000)
    steps.append("failed list shows name, path, reason")
    pg.get_by_text("পুনরায় আপলোড", exact=True).first.click()
    pg.wait_for_selector("text=অ্যাক্সেসযোগ্য নেই", timeout=15000)
    steps.append("per-file re-upload ran (reason refreshed to real cause)")
    assert pg.get_by_text("Unauthorized", exact=True).count() == 0
    steps.append("stale failure reason replaced after re-upload")
    pg.get_by_text("সব পুনরায় আপলোড (1)", exact=True).wait_for(timeout=10000)
    pg.get_by_text("সব পুনরায় আপলোড (1)", exact=True).click()
    pg.wait_for_selector("text=সব ব্যর্থ ফাইল আবার কিউতে যুক্ত হয়েছে", timeout=10000)
    steps.append("retry-all button works")
    pg.screenshot(path="/tmp/td24_retryupload.png")
    b.close()

httpd.shutdown()
for s in steps:
    print("OK ", s)
real = [e for e in errs if "favicon" not in e.lower() and "Failed to load resource" not in e]
print("PAGE ERRORS:", real[:5])
print("RESULT:", "PASS" if not real and len(steps) >= 4 else "FAIL")
sys.exit(0 if not real and len(steps) >= 4 else 1)