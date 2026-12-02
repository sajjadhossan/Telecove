"""ম্যানুয়াল ব্যাকআপ start — end-to-end টেস্ট: পিকার → কিউ → আপলোড শুরু → আসল টেলিগ্রাম উত্তর।"""
import http.server, socketserver, threading, functools, json, time, os, sys

PORT = 8131
Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory="dist")
socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", PORT), Handler)
threading.Thread(target=httpd.serve_forever, daemon=True).start()

# টেস্ট ফাইল (আসল বাইট)
with open("/tmp/telecove-manual-test.bin", "wb") as f:
    f.write(os.urandom(300 * 1024))

seed = {
    "session": {"mode": "bot", "name": "Test User", "username": "t", "userId": 1, "chatId": 1, "botUsername": "b", "botToken": "123456789:AAH-invalid-manual-test", "apiBase": "https://api.telegram.org", "color": "#2AABEE", "connectedAt": int(time.time() * 1000)},
    "settings": {"theme": "dark", "wifiOnly": False},
    "cloud": [], "sources": [], "queue": [], "activity": [], "deletedIds": [], "watchName": None,
}

from playwright.sync_api import sync_playwright

steps = []
errs = []
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 414, "height": 896})
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(f"http://127.0.0.1:{PORT}", wait_until="load")
    pg.evaluate("s => localStorage.setItem('telecove:v2', s)", json.dumps(seed))
    pg.reload(wait_until="load")
    pg.wait_for_selector("text=টেলিগ্রাম ক্লাউড", timeout=20000)
    steps.append("session seeded -> Main")

    pg.get_by_text("ব্যাকআপ", exact=True).last.click()
    pg.wait_for_selector("text=ফাইল বাছাই করে ব্যাকআপ শুরু করুন", timeout=10000)
    steps.append("manual button live (not dead) when no sources")

    with pg.expect_file_chooser() as fc:
        pg.get_by_text("ফাইল বাছাই করে ব্যাকআপ শুরু করুন", exact=True).click()
    fc.value.set_files("/tmp/telecove-manual-test.bin")
    steps.append("file picked via real picker")

    pg.wait_for_selector("text=আপলোড হচ্ছে…", timeout=15000)
    steps.append("MANUAL BACKUP STARTED: queue item uploading")
    pg.wait_for_selector("text=MB/s", timeout=15000)
    steps.append("real upload progress/speed visible")
    pg.wait_for_selector("text=Unauthorized", timeout=20000)
    steps.append("real Telegram API answered (invalid test token -> Unauthorized): engine live")
    pg.screenshot(path="/tmp/td5_manual.png")
    b.close()

httpd.shutdown()
for s in steps:
    print("OK ", s)
real = [e for e in errs if "favicon" not in e.lower() and "Failed to load resource" not in e]
print("PAGE ERRORS:", real[:5])
print("RESULT:", "PASS" if not real and len(steps) >= 6 else "FAIL")
sys.exit(0 if not real and len(steps) >= 6 else 1)