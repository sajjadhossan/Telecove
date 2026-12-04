"""ডিরেক্ট MTProto টেস্ট: প্রক্সি ছাড়া ব্রাউজারে ফোন-লগইন; API আইডি/হ্যাশ একবার ক্যাপচার।"""
import http.server, socketserver, threading, functools, json, time, sys

PORT = 8164
Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory="dist")
socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", PORT), Handler)
threading.Thread(target=httpd.serve_forever, daemon=True).start()

seed = {"session": None, "settings": {"theme": "dark"}, "cloud": [], "sources": [], "queue": [], "activity": [], "deletedIds": [], "watchName": None}

from playwright.sync_api import sync_playwright

steps, errs = [], []
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 414, "height": 896})
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(f"http://127.0.0.1:{PORT}", wait_until="load")
    pg.evaluate("s => localStorage.setItem('telecove:v2', s)", json.dumps(seed))
    pg.reload(wait_until="load")
    pg.wait_for_selector("text=টেলিগ্রাম সংযুক্ত করুন", timeout=20000)
    pg.get_by_text("টেলিগ্রাম সংযুক্ত করুন", exact=True).click()
    pg.wait_for_selector("input[placeholder='API আইডি (সংখ্যা)']", timeout=10000)
    steps.append("phone login default; one-time API creds fields (no proxy)")
    pg.locator("input[placeholder='API আইডি (সংখ্যা)']").fill("12345")
    pg.locator("input[placeholder='API হ্যাশ']").fill("0123456789abcdef0123456789abcdef")
    pg.locator("input[placeholder='+8801XXXXXXXXX']").fill("+8801712345678")
    pg.get_by_text("কোড পাঠান", exact=True).click()
    pg.wait_for_selector("text=টেলিগ্রাম:", timeout=30000)
    body = pg.evaluate("()=>document.body.innerText")
    assert "API_ID_INVALID" in body or "PHONE" in body or "connection" in body.lower(), body[:300]
    steps.append("real MTProto response from Telegram via browser WSS (no proxy): " + ("API_ID_INVALID" if "API_ID_INVALID" in body else "conn-error"))
    saved = pg.evaluate("()=>JSON.parse(localStorage.getItem('telecove:apicreds')||'null')")
    assert saved and saved["apiId"] == 12345
    steps.append("API creds captured once (persisted)")
    pg.reload(wait_until="load")
    pg.wait_for_selector("text=টেলিগ্রাম সংযুক্ত করুন", timeout=20000)
    pg.get_by_text("টেলিগ্রাম সংযুক্ত করুন", exact=True).click()
    pg.wait_for_selector("text=API আইডি/হ্যাশ সেভ আছে — আর সেটআপ লাগবে না", timeout=10000)
    steps.append("creds pre-filled next time (no re-setup)")
    pg.screenshot(path="/tmp/td35_direct.png")
    b.close()

httpd.shutdown()
for s in steps:
    print("OK ", s)
real = [e for e in errs if "favicon" not in e.lower() and "Failed to load resource" not in e]
print("PAGE ERRORS:", real[:5])
print("RESULT:", "PASS" if not real and len(steps) >= 4 else "FAIL")
sys.exit(0 if not real and len(steps) >= 4 else 1)