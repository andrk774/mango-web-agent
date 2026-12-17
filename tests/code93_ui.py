"""Verify the local model can write a small file from a task. No execution of generated code."""
from playwright.sync_api import sync_playwright, expect
import ast
import os

base=os.environ.get('MANGO_LINKS_URL','http://127.0.0.1:3051/agent/')
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME_PATH','/usr/bin/chromium'),headless=True)
    try:
        page=browser.new_page(viewport={'width':1360,'height':880})
        page.set_default_timeout(12000)
        errors=[]
        page.on('pageerror',lambda err:errors.append(str(err)))
        page.goto(base+'#browser')
        page.click('#nav [data-a=editor]')
        page.wait_for_selector('#task7')
        assert page.url.endswith('#plugins/developer')
        page.uncheck('#auto7')
        page.fill('#src7','')
        page.click('#example7')
        page.click('#create7')
        page.wait_for_selector('#diff7 .new7',timeout=130000)
        code=page.inner_text('#diff7 .new7')
        print('Mango Code:',page.inner_text('#model7'),repr(code[:180]))
        assert not page.input_value('#src7')
        tree=ast.parse(code)
        assert any(isinstance(n,ast.FunctionDef) and n.name=='add' for n in ast.walk(tree))
        assert any(isinstance(n,ast.BinOp) and isinstance(n.op,ast.Add) for n in ast.walk(tree))
        page.click('#accept7')
        assert page.input_value('#src7').strip()==code.strip()
        page.click('#check7')
        expect(page.locator('#checkResult7')).to_contain_text('в порядке')
        page.click('#undo7')
        assert page.input_value('#src7')==''
        page.fill('#src7','def x(a')
        page.click('#check7')
        expect(page.locator('#checkResult7')).to_contain_text('Строка 1')
        page.set_viewport_size({'width':360,'height':840})
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not errors, errors
        print('Blank file, review, accept, syntax, undo, mobile OK')
    finally:browser.close()
