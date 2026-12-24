"""Public demo and isolated temporary DB only. No personal browser, no external site."""
import tempfile
from daily94_ui import base, server, sync_playwright, expect, ROOT


def test():
    with tempfile.TemporaryDirectory() as tmp, server(tmp), sync_playwright() as pw:
        b = pw.chromium.launch(executable_path='/usr/bin/chromium')
        p = b.new_page(viewport={"width": 1410, "height": 930})
        errors, requests = [], []
        p.on("pageerror", lambda error: errors.append(str(error)))
        p.on("request", lambda r: requests.append(r.url) if r.url.endswith(("/act","/tab-agent")) else None)
        p.goto(base+"#browser")
        p.click("[data-br=demo]")
        box = p.locator(".tab-agent")
        expect(box).to_be_visible(timeout=30000)
        out = box.locator("output")
        task = box.locator("textarea")

        def run(text):
            task.fill(text)
            box.locator("[type=submit]").click()

        try:
            expect(p.locator("mango-artex")).to_have_count(1)
            mode=box.locator("[data-mode]")
            mode.select_option("guide")
            run("Нажми «Показать форматы»")
            expect(out).to_contain_text("Предпросмотр")
            expect(p.locator("[data-artex-guide]")).to_be_visible()
            assert not requests
            mode.select_option("plan")
            run("Нажми «Показать форматы»\nВниз")
            expect(box.locator("ol li")).to_have_count(2)
            assert not requests
            mode.select_option("drive")
            run("Вниз")
            expect(box.locator("[data-yes]")).to_be_visible()
            p.keyboard.press("Escape");p.keyboard.press("Escape")
            expect(out).to_contain_text("Остановлено")
            assert not [r for r in requests if r.endswith("/act")]
            mode.select_option("background")
            run("Вверх")
            expect(out).to_contain_text("выполнено 1",timeout=14000)
            mode.select_option("auto")
            run("Найди «Forma»")
            expect(out).to_contain_text("выполнено 2", timeout=14000)
            assert len(set(r.rsplit("/",1)[0] for r in requests)) == 1
            assert p.evaluate("current.result.docs[0].text.includes('Forma 3D') && !current.result.docs[0].text.includes('Steel Warden')")
            for width in (390,1410):
                p.set_viewport_size({"width":width,"height":920})
                assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
                p.wait_for_timeout(420)
                p.screenshot(path=str(ROOT/f"work/artex31/tabagent-{width}.png"))
            run("Покажи код страницы")
            expect(p.locator("#dt-html")).to_contain_text("Мастерская Mango")
            p.locator("#dt-close").click()
            run("Нажми «Удалить»")
            expect(out).to_contain_text("Только чтение")
            run("Нажми «форматы»\nВниз")
            expect(box.locator("[data-yes]")).to_be_visible()
            count = len(requests)
            box.locator("[data-stop]").click()
            expect(out).to_contain_text("Остановлено")
            assert len(requests) == count
            url = requests[0].rsplit("/",1)[0]
            stale = p.request.post(url+"/tab-agent", headers={"X-Mango":"1"}, data={"page":"https://example.com/","task":"Вниз"})
            assert stale.status == 400
            mismatch = p.request.post(url+"/act", headers={"X-Mango":"1"}, data={"page":"https://demo.mango.example/","op":"click","expected":"Показать форматы","id":"2","target":"https://example.com/"})
            assert mismatch.status == 400
            box.get_by_text("Пример с форматами").click()
            box.locator("[type=submit]").click()
            expect(out).to_contain_text("выполнено 2", timeout=225000)
            expect(box.locator("ol")).to_contain_text("GLB")
            assert len(p.context.pages) == 1 and not errors, errors
            print("Public search, confirmed actions, stop, stale URL/target and local AI response OK",box.locator("ol").inner_text()[:240],flush=True)
            p.screenshot(path=str(ROOT/"work/artex31/tabagent-answer.png"))
            run("Нажми «форматы»\nВниз")
            expect(box.locator("[data-yes]")).to_be_visible()
            count = len(requests)
            p.locator(".br-tabs [data-br=new]").click()
            expect(box).to_have_count(0)
            assert len(requests) == count
        except Exception:
            print(errors, out.all_text_contents(),flush=True)
            p.screenshot(path=str(ROOT/"work/artex31/tabagent-error.png"))
            raise
        finally:
            b.close()


if __name__ == "__main__":
    test()
