"""ফেজ ৩ টেস্ট: গন্তব্য অনুমতি নবায়ন UX — waiting কার্ডে নবায়ন বাটন, missing-হ্যান্ডেল ফলব্যাক, সেটিংস স্ট্যাটাস।"""
import http.server, socketserver, threading, functools, json, time, sys

PORT = 8156
Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory="dist")
socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", PORT), Handler)
threading.Thread(target=httpd.serve_forever, daemon=True).start()

now = int(time.time() * 1000)
seed = {
    "session": {"mode": "bot", "name": "Test User", "username": "t", "userId": 1, "chatId": 1, "botUsername": "b", "botToken": "123456789:AAH-invalid-dp", "apiBase": "https://api.telegram.org", "color": "#2AABEE", "connectedAt": now},
    "settings": {"theme": "dark", "restoreDest": "folder"},
    "sources": [{"id": "s1", "name": "p.jpg", "category": "photos", "size": 1000, "createdAt": now, "lastModified": now, "source": "pick", "path": "/sdcard/p.jpg"}],
    "cloud": [{"id": "c1", "sourceId": "s1", "name": "p.jpg", "category": "photos", "size": 1000, "uploadedAt": now, "msgId": 1, "fileId": "f1"}],
    "queue": [{"id": "q1", "sourceId": "s1", "name": "p.jpg", "category": "photos", "size": 1000, "progress": 0, "speed": 0, "status": "waiting", "mode": "manual", "direction": "restore", "fileId": "f1", "needsPermission": True, "waitReason": "গন্তব্য ফোল্ডারের অনুমতি নবায়ন করুন"}],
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
    pg.wait_for_selector("text=গন্তব্য ফোল্ডারের অনুমতি নবায়ন করুন", timeout=10000)
    pg.get_by_text("অনুমতি নবায়ন করুন", exact=True).wait_for(timeout=10000)
    steps.append("waiting restore card shows renew button + reason")
    pg.get_by_text("অনুমতি নবায়ন করুন", exact=True).click()
    pg.wait_for_selector("text=গন্তব্য ফোল্ডার নেই — সেটিংসে আবার বাছাই করুন", timeout=10000)
    steps.append("missing handle fallback honest toast")
    pg.wait_for_selector("text=গন্তব্য ফোল্ডার হ্যান্ডেল নেই", timeout=10000)
    steps.append("item moved to failed list with real reason (retryable)")
    pg.get_by_text("সেটিংস", exact=True).last.click()
    pg.wait_for_selector("text=রিস্টোর সেটিংস", timeout=10000)
    steps.append("restore settings card present")
    pg.screenshot(path="/tmp/td28_destperm.png")
    b.close()

httpd.shutdown()
for s in steps:
    print("OK ", s)
real = [e for e in errs if "favicon" not in e.lower() and "Failed to load resource" not in e]
print("PAGE ERRORS:", real[:5])
print("RESULT:", "PASS" if not real and len(steps) >= 4 else "FAIL")
sys.exit(0 if not real and len(steps) >= 4 else 1)