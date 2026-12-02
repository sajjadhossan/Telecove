"""দৈনিক শিডিউল টেস্ট: মিস হওয়া রাত ২:০০ রান → ক্যাচ-আপ ট্রিগার + পারসিস্ট + UI লেবেল।"""
import http.server, socketserver, threading, functools, json, time, sys

PORT = 8137
Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory="dist")
socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", PORT), Handler)
threading.Thread(target=httpd.serve_forever, daemon=True).start()

now = int(time.time() * 1000)
d = time.localtime(now / 1000)
today2 = int(time.mktime((d.tm_year, d.tm_mon, d.tm_mday, 2, 0, 0, 0, 0, -1)) * 1000)
yesterday2 = today2 - 86400000

seed = {
    "session": {"mode": "bot", "name": "Test User", "username": "t", "userId": 1, "chatId": 1, "botUsername": "b", "botToken": "123456789:AAH-invalid-sched", "apiBase": "https://api.telegram.org", "color": "#2AABEE", "connectedAt": now},
    "settings": {"theme": "dark", "schedule": "daily", "autoBackup": True},
    "cloud": [], "sources": [], "queue": [], "activity": [], "deletedIds": [], "watchName": None,
    "lastDailyRun": yesterday2,  # গতকালের রান — আজকেরটা মিসড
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
    pg.wait_for_selector("text=দৈনিক ব্যাকআপ রান শুরু", timeout=15000)
    steps.append("missed 02:00 run caught up on wake (catch-up trigger)")
    pg.wait_for_timeout(800)
    saved = pg.evaluate("()=>JSON.parse(localStorage.getItem('telecove:v2')||'{}').lastDailyRun")
    assert saved and saved > yesterday2, "lastDailyRun not persisted"
    steps.append("lastDailyRun persisted (no double trigger)")
    pg.get_by_text("ব্যাকআপ", exact=True).last.click()
    pg.wait_for_selector("text=রাত ২:০০", timeout=10000)
    steps.append("schedule UI shows clock-based next run (রাত ২:০০)")
    pg.screenshot(path="/tmp/td9_schedule.png")
    b.close()

httpd.shutdown()
for s in steps:
    print("OK ", s)
real = [e for e in errs if "favicon" not in e.lower() and "Failed to load resource" not in e]
print("PAGE ERRORS:", real[:5])
print("RESULT:", "PASS" if not real and len(steps) >= 3 else "FAIL")
sys.exit(0 if not real and len(steps) >= 3 else 1)