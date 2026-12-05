"""Exercise the built tool at a project subpath in Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
import tempfile
import threading
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    screenshots = ROOT / "browser-checks"
    screenshots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temporary:
        shutil.copytree(ROOT / "dist", Path(temporary) / "transferwindow")
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=temporary))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch()
                page = browser.new_page(viewport={"width": 1280, "height": 1000})
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.goto(f"http://127.0.0.1:{server.server_port}/transferwindow/")
                page.locator("#rows tr").first.wait_for()
                assert "connect at" in page.locator("#finding").inner_text()
                assert page.locator("#journey").is_visible()
                assert page.locator("#arrival").inner_text() == page.locator("#rows tr th").first.inner_text()
                assert page.locator("#departure").inner_text() == page.locator("#rows tr td").nth(1).inner_text()
                assert sum(map(int, page.locator("#counts b").all_text_contents())) == page.locator("#rows tr").count()
                page.select_option("#duration", "120")
                assert page.locator("#impacts tr").count() == 5
                page.get_by_role("button", name="Apply a 20-minute arrival delay").click()
                assert page.locator("#delay").input_value() == "20"
                assert "20-minute" in page.locator("#outcome-title").inner_text()
                assert page.locator('#impacts [aria-pressed="true"]').evaluate("el => el === document.activeElement")
                assert "baseline" in page.locator("#window-summary").inner_text()
                page.select_option("#duration", "1440")
                page.select_option("#hub","Carvolth")
                page.select_option("#orientation","to555")
                assert "555" in page.locator("#out option:checked").inner_text()
                assert page.locator("#rows tr").count() > 0
                page.screenshot(path=str(screenshots / "desktop.png"), full_page=True)
                page.set_viewport_size({"width": 390, "height": 844})
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                page.screenshot(path=str(screenshots / "mobile.png"), full_page=True)
                page.set_viewport_size({"width": 320, "height": 730})
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                assert "555" in page.locator("#leaving").inner_text()
                page.fill("#date", "")
                assert page.locator("#journey").is_hidden()
                assert page.locator("#outcome").is_hidden()
                assert "Choose a date" in page.locator("#finding").inner_text()
                assert not errors, errors
                browser.close()
            print("Browser checks passed: source data, filters and mobile layout")
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
