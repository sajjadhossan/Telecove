"""ড্রাইভ সার্চ ক্যাটাগরি ফিল্টার টেস্ট: চিপ + লাইভ ফলাফল কাউন্ট।"""
import http.server, socketserver, threading, functools, json, time, sys

PORT = 8148
Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory="dist")
socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", PORT), Handler)
threading.Thread(target=httpd.serve_forever, daemon=True).start()

now = int(time.time() * 1000)
seed = {
    "session": {"mode": "bot", "name": "Test User", "username": "t", "userId": 1, "chatId": 1, "botUsername": "b", "botToken": "123456789:AAH-invalid-sf", "apiBase": "https://api.telegram.org", "color": "#2AABEE", "connectedAt": now},
    "settings": {"theme": "dark"},
    "cloud": [
        {"id": "c1", "sourceId": "s1", "name": "photo-a.jpg", "category": "photos", "size": 1000, "uploadedAt": now - 1000, "msgId": 1, "fileId": "f1"},
        {"id": "c2", "sourceId": "s2", "name": "video-a.mp4", "category": "videos", "size": 2000, "uploadedAt": now - 2000, "msgId": 2, "fileId": "f2"},
        {"id": "c3", "sourceId": "s3", "name": "song-a.mp3", "category": "audio", "size": 3000, "uploadedAt": now - 3000, "msgId": 3, "fileId": "f3"},
        {"id": "c4", "sourceId": "s4", "name": "doc-a.pdf", "category": "documents", "size": 4000, "uploadedAt": now - 4000, "msgId": 4, "fileId": "f4"},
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
    pg.locator("input[placeholder='ক্লাউডে ফাইল খুঁজুন…']").fill("a")
    pg.wait_for_selector("text=4টি ফলাফল", timeout=10000)
    steps.append("live result count with query")
    pg.get_by_text("ভিডিও", exact=True).last.click()
    pg.wait_for_selector("text=1টি ফলাফল", timeout=10000)
    assert pg.get_by_text("video-a.mp4").count() >= 1 and pg.get_by_text("photo-a.jpg").count() == 0
    steps.append("category chip narrows results + count updates")
    pg.get_by_text("অডিও", exact=True).last.click()
    pg.wait_for_selector("text=song-a.mp3", timeout=10000)
    assert pg.get_by_text("video-a.mp4").count() == 0
    steps.append("switching chip swaps category")
    pg.get_by_text("সব", exact=True).last.click()
    pg.wait_for_selector("text=4টি ফলাফল", timeout=10000)
    steps.append("'সব' chip restores full results")
    pg.screenshot(path="/tmp/td20_searchfilter.png")
    b.close()

httpd.shutdown()
for s in steps:
    print("OK ", s)
real = [e for e in errs if "favicon" not in e.lower() and "Failed to load resource" not in e]
print("PAGE ERRORS:", real[:5])
print("RESULT:", "PASS" if not real and len(steps) >= 4 else "FAIL")
sys.exit(0 if not real and len(steps) >= 4 else 1)