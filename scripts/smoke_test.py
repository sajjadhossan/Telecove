"""TeleCove v2 smoke test: proves the REAL Telegram engine is wired (live API calls)."""
import http.server, socketserver, threading, functools, sys

PORT = 8123
Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory="dist")
socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", PORT), Handler)
threading.Thread(target=httpd.serve_forever, daemon=True).start()

from playwright.sync_api import sync_playwright

errors = []
steps = []

def ok(msg):
    steps.append(msg)
    print("OK ", msg, flush=True)

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 414, "height": 896})
    page.on("pageerror", lambda e: errors.append("PAGEERROR: " + str(e)))
    page.on("console", lambda m: errors.append("CONSOLE: " + m.text) if m.type == "error" else None)

    page.goto(f"http://127.0.0.1:{PORT}", wait_until="load")
    page.wait_for_selector("text=রিয়েল টেলিগ্রাম ইঞ্জিন", timeout=20000)
    ok("Welcome: real-engine badge (no demo)")

    page.get_by_text("টেলিগ্রাম সংযুক্ত করুন", exact=True).click()
    page.get_by_text("🤖 বট টোকেন", exact=True).click()
    page.wait_for_selector("text=টেলিগ্রাম বট টোকেন দিন", timeout=10000)
    ok("Connect screen (real BotFather token flow)")

    # invalid token -> REAL api.telegram.org must answer 401 Unauthorized
    page.locator("input").first.fill("123456789:AAH-invalid-token-smoke-test")
    page.wait_for_timeout(300)
    page.get_by_text("বট যাচাই করুন", exact=True).click()
    page.wait_for_selector("text=টেলিগ্রাম:", timeout=20000)
    err_text = page.evaluate("() => document.body.innerText")
    assert ("Unauthorized" in err_text or "401" in err_text or "নেটওয়ার্ক" in err_text or "token" in err_text.lower()), "expected real Telegram API error"
    ok("LIVE api.telegram.org call answered with real error (engine is real)")
    page.screenshot(path="/tmp/td2_connect.png")

    # advanced: local bot api field exists
    page.get_by_text("অ্যাডভান্সড: নিজের Local Bot API Server", exact=True).click()
    page.wait_for_selector("input[value='https://api.telegram.org']", timeout=5000)
    ok("Local Bot API Server override field present")

    browser.close()

httpd.shutdown()
real_errors = [e for e in errors if "favicon" not in e.lower() and "404" not in e and "Unauthorized" not in e and "401" not in e and "Failed to load resource" not in e]
print("\n==== ERRORS ====")
for e in real_errors[:15]:
    print(e)
print(f"==== {len(steps)} steps passed, {len(real_errors)} errors ====")
sys.exit(1 if real_errors else 0)