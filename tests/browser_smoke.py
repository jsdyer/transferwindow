"""Exercise the built tool at a project subpath in Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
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
                browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
                page = browser.new_page(viewport={"width": 1280, "height": 1000})
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.clock.set_fixed_time("2026-12-17T07:10:00Z")
                page.goto(f"http://127.0.0.1:{server.server_port}/transferwindow/")
                page.locator("#date[min]").wait_for(state="attached")
                bounds = page.locator("#date").evaluate("el => [el.min, el.max]")
                if bounds[0] <= "2026-12-17" <= bounds[1]:
                    assert page.locator("#date").input_value() == "2026-12-17"

                page.locator("#rows tr").first.wait_for()
                assert "connect at" in page.locator("#finding").inner_text()
                assert page.locator("#journey").is_visible()
                assert page.locator("#incoming #upper-deck").is_visible()
                assert page.locator('#double-decker use[href="#wheel"]').count() == 3
                assert page.locator("#outgoing #bus-shape").is_visible()
                assert page.locator('#bus-shape use[href="#wheel"]').count() == 2
                assert page.locator("#bus-sign").text_content() == "501"
                assert page.locator("#train-shape").is_hidden()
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
                # A one-minute miss and an exact tie use the same real departure.
                page.emulate_media(reduced_motion="reduce")
                target = page.locator("#target-sim").inner_text()
                page.click("#miss")
                assert page.locator("#decision").inner_text() == "Missed by 1 min"
                assert page.locator("#target-sim").inner_text() == target
                assert page.locator("#scrub").input_value() == "0"
                page.locator("#scrub").fill("1000")
                assert "Missed" in page.locator("#scene-phase").inner_text()
                page.click("#catch")
                assert page.locator("#decision").inner_text() == "Just made it!"
                page.locator("#scrub").fill("1000")
                assert page.locator("#scene-phase").inner_text() == "On board"
                page.click("#run")
                page.wait_for_function("Number(document.querySelector('#scrub').value)>0 && document.querySelector('#run').textContent.includes('Pause')")
                page.click("#run")
                assert "Resume" in page.locator("#run").inner_text()
                page.locator("#late").fill("4")
                page.locator("#cross").fill("6")
                page.click("#inspect")
                assert page.locator("#delay").input_value() == "4"
                assert page.locator("#walk").input_value() == "6"
                assert page.locator("#arrival").inner_text() == page.locator("#scene-trip option:checked").inner_text().split(" → ")[0]
                page.goto(f"http://127.0.0.1:{server.server_port}/transferwindow/?embed=1#play")
                page.locator("#run").wait_for()
                assert page.locator("#planner").is_hidden()
                assert page.locator(".full").is_visible()
                page.select_option("#scene-route",page.locator("#scene-route option",has_text="Lougheed").first.get_attribute("value"))
                assert page.locator("#scene-hub").text_content() == "Lougheed"
                assert page.locator("#train-shape").is_visible()
                assert page.locator("#bus-shape").is_hidden()
                assert page.locator("#route-sign").text_content() in ("Expo", "M")
                page.click("#miss")
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
                page.screenshot(path=str(screenshots / "replay.png"),full_page=True)
                assert not errors, errors
                browser.close()
            print("Browser checks passed: source data, filters and mobile layout")
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
