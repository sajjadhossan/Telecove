"""ignore ফিল্টার টেস্ট: .tmp বাদ, .jpg রেজিস্টার; সেটিংসে প্যাটার্ন যোগ/বিয়োগ।"""
import http.server, socketserver, threading, functools, json, time, sys, os

PORT = 8146
Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory="dist")
socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", PORT), Handler)
threading.Thread(target=httpd.serve_forever, daemon=True).start()

with open("/tmp/ig-a.tmp", "wb") as f:
    f.write(os.urandom(4096))
with open("/tmp/ig-b.jpg", "wb") as f:
    f.write(os.urandom(8192))

seed = {
    "session": {"mode": "bot", "name": "Test User", "username": "t", "userId": 1, "chatId": 1, "botUsername": "b", "botToken": "123456789:AAH-invalid-ignore", "apiBase": "https://api.telegram.org", "color": "#2AABEE", "connectedAt": int(time.time() * 1000)},
    "settings": {"theme": "dark", "ignore": [".tmp", "Cache"]},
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
    fc.value.set_files(["/tmp/ig-a.tmp", "/tmp/ig-b.jpg"])
    pg.wait_for_selector("text=ig-b.jpg", timeout=10000)
    steps.append("allowed file registered/queued")
    assert pg.get_by_text("ig-a.tmp").count() == 0
    steps.append(".tmp file filtered out (never queued)")
    pg.get_by_text("সেটিংস", exact=True).last.click()
    pg.wait_for_selector("text=ব্যাকআপ ignore ফিল্টার", timeout=10000)
    pg.locator("input[placeholder='.tmp অথবা Cache']").fill(".log")
    pg.get_by_text("যোগ", exact=True).click()
    pg.wait_for_selector("text=.log", timeout=10000)
    steps.append("pattern add via settings UI")
    pg.locator("div[role='button']", has_text=".log").first.click() if pg.locator("div[role='button']", has_text=".log").count() else pg.get_by_text(".log", exact=True).first.click()
    pg.wait_for_timeout(600)
    assert pg.get_by_text(".log", exact=True).count() == 0
    steps.append("pattern remove via chip tap")
    pg.screenshot(path="/tmp/td18_ignore.png")
    b.close()

httpd.shutdown()
for s in steps:
    print("OK ", s)
real = [e for e in errs if "favicon" not in e.lower() and "Failed to load resource" not in e]
print("PAGE ERRORS:", real[:5])
print("RESULT:", "PASS" if not real and len(steps) >= 4 else "FAIL")
sys.exit(0 if not real and len(steps) >= 4 else 1)