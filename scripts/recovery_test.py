"""ফেজ ৭ টেস্ট: PIN সেটে একবার-দেখানো রিকভারি কোড → ভুলে গেলে কোড দিয়ে PIN রিসেট → নতুন কোড একবার দেখানো।"""
import http.server, socketserver, threading, functools, json, time, sys, re

PORT = 8163
Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory="dist")
socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", PORT), Handler)
threading.Thread(target=httpd.serve_forever, daemon=True).start()

now = int(time.time() * 1000)
seed = {
    "session": {"mode": "bot", "name": "Test User", "username": "t", "userId": 1, "chatId": 1, "botUsername": "b", "botToken": "123456789:AAH-invalid-rec", "apiBase": "https://api.telegram.org", "color": "#2AABEE", "connectedAt": now},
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
    pg.wait_for_selector("text=রিকভারি কোড — একবারই দেখানো হচ্ছে", timeout=10000)
    body = pg.evaluate("()=>document.body.innerText")
    m = re.search(r"[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}", body)
    assert m, "recovery code not shown"
    code1 = m.group(0)
    steps.append(f"recovery code shown once at PIN set ({code1})")
    pg.get_by_text("সংরক্ষণ করেছি", exact=True).click()
    pg.wait_for_timeout(500)
    assert pg.get_by_text(code1, exact=False).count() == 0
    steps.append("code hidden after acknowledge (one-time)")
    pg.reload(wait_until="load")
    pg.wait_for_selector("text=টেলিকোভ লকড", timeout=15000)
    pg.get_by_text("PIN ভুলে গেছেন? রিকভারি কোড দিয়ে রিসেট", exact=True).click()
    pg.wait_for_selector("text=PIN রিসেট", timeout=10000)
    pg.locator("input[placeholder='রিকভারি কোড (XXXX-XXXX-XXXX)']").fill("AAAA-BBBB-CCCC")
    pg.locator("input[placeholder='নতুন PIN']").fill("4321")
    pg.locator("input[placeholder='নতুন PIN আবার']").fill("4321")
    pg.get_by_text("রিসেট করুন", exact=True).click()
    pg.wait_for_selector("text=ভুল রিকভারি কোড", timeout=10000)
    steps.append("wrong recovery code rejected")
    pg.locator("input[placeholder='রিকভারি কোড (XXXX-XXXX-XXXX)']").fill(code1)
    pg.locator("input[placeholder='নতুন PIN']").fill("4321")
    pg.locator("input[placeholder='নতুন PIN আবার']").fill("4321")
    pg.get_by_text("রিসেট করুন", exact=True).click()
    pg.wait_for_selector("text=নতুন রিকভারি কোড", timeout=10000)
    body2 = pg.evaluate("()=>document.body.innerText")
    m2 = re.search(r"[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}", body2)
    assert m2 and m2.group(0) != code1
    steps.append("reset via recovery code; NEW code shown once")
    pg.get_by_text("সংরক্ষণ করেছি — আনলক", exact=True).click()
    pg.wait_for_selector("text=টেলিগ্রাম ক্লাউড", timeout=15000)
    steps.append("unlocked with new PIN flow")
    pg.reload(wait_until="load")
    pg.wait_for_selector("text=টেলিকোভ লকড", timeout=15000)
    pg.locator("input[placeholder='••••']").fill("1234")
    pg.get_by_text("আনলক করুন", exact=True).click()
    pg.wait_for_selector("text=ভুল PIN", timeout=10000)
    steps.append("old PIN rejected after reset")
    pg.locator("input[placeholder='••••']").fill("4321")
    pg.get_by_text("আনলক করুন", exact=True).click()
    pg.wait_for_selector("text=টেলিগ্রাম ক্লাউড", timeout=15000)
    steps.append("new PIN works")
    pg.screenshot(path="/tmp/td34_recovery.png")
    b.close()

httpd.shutdown()
for s in steps:
    print("OK ", s)
real = [e for e in errs if "favicon" not in e.lower() and "Failed to load resource" not in e]
print("PAGE ERRORS:", real[:5])
print("RESULT:", "PASS" if not real and len(steps) >= 7 else "FAIL")
sys.exit(0 if not real and len(steps) >= 7 else 1)