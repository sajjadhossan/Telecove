"""ফেজ ৫ টেস্ট: ব্রুট-ফোর্স কুলডাউন + নিষ্ক্রিয়তা টাইমআউট অটো-লক।"""
import http.server, socketserver, threading, functools, json, time, sys

PORT = 8158
Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory="dist")
socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", PORT), Handler)
threading.Thread(target=httpd.serve_forever, daemon=True).start()

now = int(time.time() * 1000)
seed = {
    "session": {"mode": "bot", "name": "Test User", "username": "t", "userId": 1, "chatId": 1, "botUsername": "b", "botToken": "123456789:AAH-invalid-lt", "apiBase": "https://api.telegram.org", "color": "#2AABEE", "connectedAt": now},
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
    pg.get_by_text("সেটিংস", exact=True).last.click()
    pg.get_by_text("অ্যাপ লক (PIN)", exact=True).click()
    pg.locator("input[placeholder='নতুন PIN (৪-৬ সংখ্যা)']").fill("1234")
    pg.locator("input[placeholder='নতুন PIN আবার']").fill("1234")
    pg.get_by_text("সেভ করুন", exact=True).click()
    pg.wait_for_selector("text=PIN সেট হয়েছে", timeout=10000)
    pg.get_by_text("সংরক্ষণ করেছি", exact=True).click()
    pg.wait_for_timeout(500)
    for _ in range(5):
        pg.get_by_text("১ মি", exact=True).click()
        pg.wait_for_timeout(700)
        if pg.evaluate("()=>(JSON.parse(localStorage.getItem('telecove:v2')||'{}').settings||{}).lockTimeout") == 1:
            break
    steps.append("PIN set + 1-min idle timeout selected")
    pg.reload(wait_until="load")
    pg.wait_for_selector("text=টেলিকোভ লকড", timeout=15000)
    for i in range(5):
        pg.locator("input[placeholder='••••']").fill("9999")
        pg.get_by_text("আনলক করুন", exact=True).click()
        pg.wait_for_timeout(400)
    pg.wait_for_selector("text=অনেকবার ভুল PIN", timeout=10000)
    pg.wait_for_selector("text=অপেক্ষা", timeout=10000)
    steps.append("5 wrong PINs trigger cooldown + disabled unlock")
    pg.wait_for_selector("text=আনলক করুন", timeout=40000)
    pg.locator("input[placeholder='••••']").fill("1234")
    pg.get_by_text("আনলক করুন", exact=True).click()
    pg.wait_for_selector("text=টেলিগ্রাম ক্লাউড", timeout=15000)
    steps.append("after cooldown correct PIN unlocks")
    pg.wait_for_selector("text=টেলিকোভ লকড", timeout=80000)
    steps.append("idle timeout auto-locked after ~1 min")
    pg.locator("input[placeholder='••••']").fill("1234")
    pg.get_by_text("আনলক করুন", exact=True).click()
    pg.wait_for_selector("text=টেলিগ্রাম ক্লাউড", timeout=15000)
    steps.append("unlock after idle lock")
    pg.screenshot(path="/tmp/td30_locktimeout.png")
    b.close()

httpd.shutdown()
for s in steps:
    print("OK ", s)
real = [e for e in errs if "favicon" not in e.lower() and "Failed to load resource" not in e]
print("PAGE ERRORS:", real[:5])
print("RESULT:", "PASS" if not real and len(steps) >= 5 else "FAIL")
sys.exit(0 if not real and len(steps) >= 5 else 1)