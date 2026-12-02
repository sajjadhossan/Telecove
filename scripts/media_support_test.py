"""অসমর্থিত ফরম্যাট বার্তা টেস্ট: mkv/amr/heic → পরিষ্কার বার্তা; mp4 → স্বাভাবিক প্রিভিউ-নেই চিপ।"""
import http.server, socketserver, threading, functools, json, time, sys

PORT = 8151
Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory="dist")
socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", PORT), Handler)
threading.Thread(target=httpd.serve_forever, daemon=True).start()

now = int(time.time() * 1000)
seed = {
    "session": {"mode": "bot", "name": "Test User", "username": "t", "userId": 1, "chatId": 1, "botUsername": "b", "botToken": "123456789:AAH-invalid-ms", "apiBase": "https://api.telegram.org", "color": "#2AABEE", "connectedAt": now},
    "settings": {"theme": "dark"},
    "cloud": [
        {"id": "v1", "sourceId": "sv1", "name": "clip.avi", "category": "videos", "size": 1000, "uploadedAt": now, "msgId": 1, "fileId": "f1"},
        {"id": "a1", "sourceId": "sa1", "name": "voice.amr", "category": "audio", "size": 1000, "uploadedAt": now, "msgId": 2, "fileId": "f2"},
        {"id": "p1", "sourceId": "sp1", "name": "photo.heic", "category": "photos", "size": 1000, "uploadedAt": now, "msgId": 3, "fileId": "f3"},
        {"id": "v2", "sourceId": "sv2", "name": "ok.mp4", "category": "videos", "size": 1000, "uploadedAt": now, "msgId": 4, "fileId": "f4"},
    ],
    "sources": [], "queue": [], "activity": [], "deletedIds": [], "watchName": None,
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
    pg.get_by_text("ড্রাইভ", exact=True).last.click()
    pg.get_by_text("সব ফাইল", exact=True).first.click()
    for name, expect_unsupported in [("clip.avi", True), ("voice.amr", True), ("photo.heic", True), ("ok.mp4", False)]:
        pg.get_by_text(name, exact=True).last.click()
        pg.wait_for_selector("text=ফাইল ডিটেইল", timeout=10000)
        if expect_unsupported:
            pg.wait_for_selector("text=এই ফরম্যাটটি এখানে চালানো যাচ্ছে না", timeout=10000)
            steps.append(f"{name}: clear unsupported-format message")
        else:
            pg.wait_for_selector("text=প্রিভিউ নেই", timeout=10000)
            assert pg.get_by_text("এই ফরম্যাটটি এখানে চালানো যাচ্ছে না").count() == 0
            steps.append(f"{name}: supported format, normal no-preview chip")
        pg.locator('[aria-label="বন্ধ করুন"]').first.click()
        pg.wait_for_timeout(500)
    pg.screenshot(path="/tmp/td23_mediasupport.png")
    b.close()

httpd.shutdown()
for s in steps:
    print("OK ", s)
real = [e for e in errs if "favicon" not in e.lower() and "Failed to load resource" not in e]
print("PAGE ERRORS:", real[:5])
print("RESULT:", "PASS" if not real and len(steps) >= 4 else "FAIL")
sys.exit(0 if not real and len(steps) >= 4 else 1)