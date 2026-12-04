"""ফেজ ৬ টেস্ট (ওয়েব প্ল্যাটফর্ম-সততা): বায়োমেট্রিক নেটিভ-অনলি — ওয়েবে লক স্ক্রিন PIN-only, সেটিংসে বায়োমেট্রিক রো নেই।"""
import http.server, socketserver, threading, functools, json, time, sys

PORT = 8159
Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory="dist")
socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", PORT), Handler)
threading.Thread(target=httpd.serve_forever, daemon=True).start()

now = int(time.time() * 1000)
seed = {
    "session": {"mode": "bot", "name": "Test User", "username": "t", "userId": 1, "chatId": 1, "botUsername": "b", "botToken": "123456789:AAH-invalid-bio", "apiBase": "https://api.telegram.org", "color": "#2AABEE", "connectedAt": now},
    "settings": {"theme": "dark", "biometric": True},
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
    pg.get_by_text("সেটিংস", exact=True).last.click()
    pg.get_by_text("অ্যাপ লক (PIN)", exact=True).click()
    pg.locator("input[placeholder='নতুন PIN (৪-৬ সংখ্যা)']").fill("1234")
    pg.locator("input[placeholder='নতুন PIN আবার']").fill("1234")
    pg.get_by_text("সেভ করুন", exact=True).click()
    pg.wait_for_selector("text=PIN সেট হয়েছে", timeout=10000)
    pg.wait_for_timeout(800)
    assert pg.get_by_text("বায়োমেট্রিক আনলক", exact=True).count() == 0
    steps.append("web: biometric row hidden (native-only, honest)")
    pg.reload(wait_until="load")
    pg.wait_for_selector("text=টেলিকোভ লকড", timeout=15000)
    pg.wait_for_timeout(800)
    assert pg.get_by_text("দিয়ে আনলক", exact=False).count() == 0
    steps.append("web: lock screen PIN-only, no biometric button")
    pg.locator("input[placeholder='••••']").fill("1234")
    pg.get_by_text("আনলক করুন", exact=True).click()
    pg.wait_for_selector("text=টেলিগ্রাম ক্লাউড", timeout=15000)
    steps.append("PIN unlock still works with biometric setting on")
    pg.screenshot(path="/tmp/td31_biometric.png")
    b.close()

httpd.shutdown()
for s in steps:
    print("OK ", s)
real = [e for e in errs if "favicon" not in e.lower() and "Failed to load resource" not in e]
print("PAGE ERRORS:", real[:5])
print("RESULT:", "PASS" if not real and len(steps) >= 3 else "FAIL")
sys.exit(0 if not real and len(steps) >= 3 else 1)