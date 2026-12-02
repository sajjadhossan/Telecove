"""অ্যাক্টিভিটি লগ এক্সপোর্ট/ইমপোর্ট টেস্ট: JSON ডাউনলোড + ইমপোর্ট মার্জ + ডিডুপ।"""
import http.server, socketserver, threading, functools, json, time, sys

PORT = 8142
Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory="dist")
socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", PORT), Handler)
threading.Thread(target=httpd.serve_forever, daemon=True).start()

now = int(time.time() * 1000)
seed = {
    "session": {"mode": "bot", "name": "Test User", "username": "t", "userId": 1, "chatId": 1, "botUsername": "b", "botToken": "123456789:AAH-invalid-log", "apiBase": "https://api.telegram.org", "color": "#2AABEE", "connectedAt": now},
    "settings": {"theme": "dark"},
    "cloud": [], "sources": [], "queue": [],
    "activity": [{"id": "e1", "type": "backup", "title": "existing-entry.jpg", "size": 1024, "at": now - 3600000}],
    "deletedIds": [], "watchName": None,
}
imp = {"app": "telecove", "kind": "activity-log", "version": 1, "exportedAt": now,
       "activity": [{"id": "imp1", "type": "system", "title": "ইমপোর্ট করা এন্ট্রি", "at": now - 7200000}]}
with open("/tmp/telecove-log-import.json", "w") as f:
    json.dump(imp, f, ensure_ascii=False)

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
    pg.get_by_text("অ্যাক্টিভিটি", exact=True).last.click()
    pg.wait_for_selector("text=existing-entry.jpg", timeout=10000)
    with pg.expect_download() as dl:
        pg.locator('[aria-label="log-export"]').click()
    path = dl.value.path()
    data = json.load(open(path))
    assert data["kind"] == "activity-log" and data["app"] == "telecove" and len(data["activity"]) >= 1
    steps.append("export downloads valid activity-log JSON")
    with pg.expect_file_chooser() as fc:
        pg.locator('[aria-label="log-import"]').click()
    fc.value.set_files("/tmp/telecove-log-import.json")
    pg.wait_for_selector("text=ইমপোর্ট করা এন্ট্রি", timeout=10000)
    steps.append("import merges entries into log")
    with pg.expect_file_chooser() as fc2:
        pg.locator('[aria-label="log-import"]').click()
    fc2.value.set_files("/tmp/telecove-log-import.json")
    pg.wait_for_selector("text=লগ আপ টু ডেট", timeout=10000)
    pg.wait_for_selector("text=4টি ঘটনা রেকর্ড", timeout=10000)  # e1 + imp1 + 2 import-system = 4, imp1 ডুপ্লিকেট হয়নি
    steps.append("re-import dedupes (no duplicate entries)")
    pg.screenshot(path="/tmp/td14_log.png")
    b.close()

httpd.shutdown()
for s in steps:
    print("OK ", s)
real = [e for e in errs if "favicon" not in e.lower() and "Failed to load resource" not in e]
print("PAGE ERRORS:", real[:5])
print("RESULT:", "PASS" if not real and len(steps) >= 3 else "FAIL")
sys.exit(0 if not real and len(steps) >= 3 else 1)