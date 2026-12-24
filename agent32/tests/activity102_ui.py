"""Personal history is never needed for this local UI test."""
import tempfile
from daily94_ui import base, server, sync_playwright, expect, ROOT


def test():
    with tempfile.TemporaryDirectory() as tmp, server(tmp), sync_playwright() as pw:
        b = pw.chromium.launch(executable_path='/usr/bin/chromium')
        p = b.new_page(viewport={"width": 1440,"height": 990})
        p.set_default_timeout(6500)
        errors, leaks = [], []
        p.on("pageerror", lambda e: errors.append(str(e)))
        def record(req):
            if 'activity-test' in req.url or 'activity-test' in (req.post_data or ''):
                leaks.append(req.url)
        p.on('request', record)
        p.goto(base + "#browser")
        p.wait_for_selector("#ya-toggle")
        def fit(width):
            p.set_viewport_size({"width":width,"height":960})
            p.wait_for_timeout(320)
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),width
            if width >= 876:
                p.wait_for_function("Math.abs(document.querySelector('#content').getBoundingClientRect().left-document.querySelector('#rail').getBoundingClientRect().right)<2")
            for name in ["#compose","#yt-links","#pt-card","#ya-panel"]:
                assert p.locator(name).evaluate("e=>e.hidden||e.scrollWidth<=e.clientWidth+2"),(name,width)
        def screen(name):
            p.wait_for_timeout(550)
            p.screenshot(path=str(ROOT/("work/"+name+".png")),full_page=True,animations='disabled')
        try:
            fit(1440)
            screen("browser102")
            p.evaluate("document.body.classList.add('dark')")
            screen("browser102-dark")
            p.evaluate("document.body.classList.remove('dark')")
            fit(390)
            screen("browser102-phone")
            for width in [320,360,412,700,820,880,1024,1200,1440]:
                fit(width)
            assert p.locator('#yt-links .ya-actions a').get_attribute('href')=='https://myactivity.google.com/product/youtube'
            p.locator("#yt-links summary").click()
            expect(p.locator("#yt-links nav")).to_be_visible()
            p.keyboard.press("Escape")
            expect(p.locator("#yt-links nav")).to_be_hidden()
            p.locator("#ya-toggle").click()
            assert p.url.endswith("#youtube")
            p.locator("#ya-demo").click()
            expect(p.locator("#ya-count")).to_have_text("5")
            p.locator("#ya-panel").screenshot(path=str(ROOT/"work/activity102.png"))
            p.locator("#ya-top button").first.click()
            expect(p.locator("#ya-count")).to_have_text("3")
            p.locator("#ya-reset").click()
            p.locator("#ya-day").select_option(label="Вчера")
            expect(p.locator("#ya-count")).to_have_text("3")
            p.locator("#ya-key").fill("Байкал")
            expect(p.locator("#ya-count")).to_have_text("1")
            for width in [320,390,880,1440]:
                fit(width)
            p.locator("#ya-again").click()
            expect(p.locator('#ya-text')).to_have_value("")
            p.fill("#ya-text","Вы искали JavaScript")
            p.click("#ya-run")
            expect(p.locator('#ya-message')).to_contain_text("не найдены")
            text = ("14 декабря 2026 г.\nYouTube\nПросмотрено видео Название <img src=activity-test>\nКанал А\n15:30 • Подробные сведения\n"
                    "YouTube\nВы искали музыка\n14:15 • Подробные сведения\nВчера\nYouTube\nПросмотрено видео\nДругое видео\nКанал Б\n15:45 • Подробные сведения\n"
                    "Yesterday\nYouTube\nWatched Example\nChannel 3\n16:55 • Details\n")
            p.fill("#ya-text",text*5)
            p.press("#ya-text","Control+Enter")
            expect(p.locator("#ya-day option")).to_have_count(4)
            expect(p.locator("#ya-count")).to_have_text("15")
            expect(p.locator("#ya-list li")).to_have_count(10)
            p.click("#ya-more")
            expect(p.locator("#ya-list li")).to_have_count(15)
            assert p.locator("#ya-list img").count()==0
            assert "activity-test" in p.locator("#ya-list").text_content()
            assert not p.evaluate("JSON.stringify([localStorage,sessionStorage]).includes('activity-test')")
            p.click("#ya-close")
            expect(p.locator("#ya-text")).to_have_value("")
            assert 'activity-test' not in p.locator("body").text_content()
            assert p.url.endswith("#browser")
            p.goto(base+"#youtube")
            p.reload()
            expect(p.locator("#ya-text")).to_be_visible()
            assert not errors and not leaks,(errors,leaks)
            print("Browser layouts, dark theme, Google links, YouTube analysis, repeated views, clear and privacy checks passed.")
        except Exception:
            print(errors,leaks,flush=True)
            screen('activity-error')
            raise
        finally:
            b.close()


if __name__ == '__main__':
    test()
