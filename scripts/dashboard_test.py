"""স্ক্যান ও ড্যাশবোর্ড টেস্ট: ৬-স্ট্যাট, ফাইল/বাইট অগ্রগতি, সমস্যা-তালিকা, সব-ব্যর্থ রিট্রই, কন্টাক্ট স্ট্যাটাস।"""
import http.server, socketserver, threading, functools, json, time, sys

PORT = 8150
Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory="dist")
socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", PORT), Handler)
threading.Thread(target=httpd.serve_forever, daemon=True).start()

now = int(time.time() * 1000)
seed = {
    "session": {"mode": "bot", "name": "Test User", "username": "t", "userId": 1, "chatId": 1, "botUsername": "b", "botToken": "123456789:AAH-invalid-dash", "apiBase": "https://api.telegram.org", "color": "#2AABEE", "connectedAt": now},
    "settings": {"theme": "dark"},
    "sources": [
        {"id": "s1", "name": "a.jpg", "category": "photos", "size": 1000, "createdAt": now, "lastModified": now, "source": "pick", "path": "/sdcard/DCIM/a.jpg"},
        {"id": "s2", "name": "b.jpg", "category": "photos", "size": 2000, "createdAt": now, "lastModified": now, "source": "pick", "path": "/sdcard/DCIM/b.jpg"},
        {"id": "s3", "name": "c.jpg", "category": "photos", "size": 3000, "createdAt": now, "lastModified": now, "source": "pick", "path": "/sdcard/DCIM/c.jpg"},
        {"id": "s4", "name": "d.jpg", "category": "photos", "size": 4000, "createdAt": now, "lastModified": now, "source": "pick", "path": "/sdcard/DCIM/d.jpg"},
    ],
    "cloud": [
        {"id": "c1", "sourceId": "s1", "name": "a.jpg", "category": "photos", "size": 1000, "uploadedAt": now, "msgId": 1, "fileId": "f1"},
        {"id": "c2", "sourceId": "s2", "name": "b.jpg", "category": "photos", "size": 2000, "uploadedAt": now, "msgId": 2, "fileId": "f2"},
    ],
    "queue": [{"id": "q1", "sourceId": "s4", "name": "d.jpg", "category": "photos", "size": 4000, "progress": 0, "speed": 0, "status": "error", "mode": "manual", "direction": "backup", "error": "Unauthorized", "retries": 4}],
    "activity": [], "deletedIds": [], "watchName": None,
    "ignored": {"count": 2, "bytes": 500},
    "scan": {"inaccessible": [{"path": "/sdcard/Private", "reason": "অনুমতি নেই"}], "permissions": [{"label": "গ্যালারি", "granted": False, "note": "ওয়েবে অসমর্থিত"}], "at": now},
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
    pg.wait_for_selector("text=স্ক্যান ও ব্যাকআপ ড্যাশবোর্ড", timeout=10000)
    steps.append("dashboard card with 6 stats")
    pg.wait_for_selector("text=2/4", timeout=10000)
    pg.wait_for_selector("text=10 KB", timeout=10000)
    steps.append("file progress 2/4 + found bytes (incl. ignored)")
    pg.get_by_text("/sdcard/Private", exact=True).wait_for(timeout=10000)
    steps.append("inaccessible folder listed with reason")
    pg.get_by_text("সব ব্যর্থ রিট্রই (1)", exact=True).click()
    pg.wait_for_selector("text=সব ব্যর্থ ফাইল আবার কিউতে যুক্ত হয়েছে", timeout=10000)
    pg.wait_for_selector("text=অ্যাক্সেসযোগ্য নেই", timeout=15000)
    steps.append("retry-all-failed requeues; real reason surfaced for missing blob")
    pg.get_by_text("অসমর্থিত", exact=True).click()
    pg.wait_for_selector("text=ওয়েবে কন্টাক্ট অ্যাক্সেস নেই", timeout=10000)
    steps.append("contacts unsupported on web honestly reported")
    pg.get_by_text("হোম", exact=True).last.click()
    pg.wait_for_selector("text=2/4 ফাইল সম্পন্ন", timeout=10000)
    steps.append("hero shows file-count progress")
    pg.screenshot(path="/tmp/td22_dashboard.png")
    b.close()

httpd.shutdown()
for s in steps:
    print("OK ", s)
real = [e for e in errs if "favicon" not in e.lower() and "Failed to load resource" not in e]
print("PAGE ERRORS:", real[:5])
print("RESULT:", "PASS" if not real and len(steps) >= 6 else "FAIL")
sys.exit(0 if not real and len(steps) >= 6 else 1)