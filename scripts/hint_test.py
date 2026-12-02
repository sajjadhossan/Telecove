"""কারণ-ভিত্তিক হিন্ট টেস্ট: সীমা-এরর → সেটিংস/গাইড নেভিগেশন; টোকেন-এরর → সেটিংস বাটন।"""
import http.server, socketserver, threading, functools, json, time, sys

PORT = 8140
Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory="dist")
socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", PORT), Handler)
threading.Thread(target=httpd.serve_forever, daemon=True).start()

now = int(time.time() * 1000)
seed = {
    "session": {"mode": "bot", "name": "Test User", "username": "t", "userId": 1, "chatId": 1, "botUsername": "b", "botToken": "123456789:AAH-invalid-hint", "apiBase": "https://api.telegram.org", "color": "#2AABEE", "connectedAt": now},
    "settings": {"theme": "dark"},
    "cloud": [], "sources": [],
    "queue": [
        {"id": "q1", "sourceId": "s1", "name": "big-video.mp4", "category": "videos", "size": 60 * 1024 * 1024, "progress": 0, "speed": 0, "status": "error", "mode": "manual", "direction": "backup", "error": "টেলিগ্রাম সীমা: ৫০ MB-র বেশি আপলোড সম্ভব নয়। সেটিংসে Local Bot API Server যুক্ত করলে ২০০০ MB চলবে", "retries": 4},
        {"id": "q2", "sourceId": "s2", "name": "doc.pdf", "category": "documents", "size": 1024, "progress": 0, "speed": 0, "status": "error", "mode": "manual", "direction": "backup", "error": "Unauthorized", "retries": 4},
        {"id": "q3", "sourceId": "s3", "name": "mt.bin", "category": "other", "size": 2048, "progress": 0, "speed": 0, "status": "error", "mode": "manual", "direction": "backup", "error": "প্রক্সিতে পৌঁছানো যায়নি — server/proxy.mjs চালু আছে কিনা দেখুন", "retries": 4},
    ],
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
    pg.wait_for_selector("text=Bot API সীমা (৫০/২০ MB)", timeout=10000)
    steps.append("size-limit error shows cause hint")
    pg.wait_for_selector("text=বট টোকেন অবৈধ", timeout=10000)
    steps.append("token error shows cause hint")
    pg.locator('[aria-label="hint-settings"]').first.click()
    pg.wait_for_selector("text=টেলিগ্রাম সংযোগ", timeout=10000)
    steps.append("one-click hint navigates to Settings")
    pg.get_by_text("ব্যাকআপ", exact=True).last.click()
    pg.wait_for_selector("text=Bot API সীমা", timeout=10000)
    pg.locator('[aria-label="hint-devguide"]').first.click()
    pg.wait_for_selector("text=ডেভেলপার গাইড", timeout=10000)
    steps.append("proxy hint one-click to DevGuide")
    pg.screenshot(path="/tmp/td12_hints.png")
    b.close()

httpd.shutdown()
for s in steps:
    print("OK ", s)
real = [e for e in errs if "favicon" not in e.lower() and "Failed to load resource" not in e]
print("PAGE ERRORS:", real[:5])
print("RESULT:", "PASS" if not real and len(steps) >= 4 else "FAIL")
sys.exit(0 if not real and len(steps) >= 4 else 1)