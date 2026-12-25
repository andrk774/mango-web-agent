from pathlib import Path
from playwright.sync_api import sync_playwright
q=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    try:
        page=b.new_page()
        # Provide a fake active tab and navigation events. Run actual popup scripts in Chromium.
        js=(q/'TabReview/review.js').read_text()
        html=(q/'TabReview/review.html').read_text().replace('<script src="review.js"></script>','<div id="sample">Visible words</div>')
        page.route('**/*',lambda r:r.fulfill(body=html,content_type='text/html'))
        page.goto('https://example.org/article?private=1')
        page.evaluate("""()=>{window.testTab={id:2,url:location.href};window.nCalls=0;
        window.chrome={tabs:{query:async()=>[testTab],onUpdated:{addListener:fn=>window.change=fn},onActivated:{addListener:fn=>window.other=fn}},
        scripting:{executeScript:async({target,func,args})=>{if(target.tabId!==2||target.frameIds[0]!==0)throw Error('tab');nCalls++;return [{result:func(...args)}]}}}
        }""")
        page.add_script_tag(content=js)
        page.wait_for_function("!document.querySelector('#read').disabled")
        assert page.evaluate("""()=>!publicPage('file:///a')&&!publicPage('https://127.0.0.1')&&!publicPage('http://example.org')&&!publicPage('https://a.local')&&masked("Password: 4444")==='[скрыто]'""")
        page.evaluate("""()=>{const r=new Range();r.selectNodeContents(document.querySelector('#sample'));window.getSelection().addRange(r);document.querySelector('#read').click()}""")
        page.locator('#content').wait_for(timeout=5000)
        assert page.locator('#content').input_value()=='Visible words'
        assert page.locator('#site').inner_text()=='https://example.org'
        page.evaluate("()=>{testTab.url='https://elsewhere.org';change(2,{url:testTab.url})}")
        assert page.locator('#draft').is_hidden() and not page.locator('#content').input_value()
        assert page.evaluate("window.nCalls")==1
        print('MV3 popup, origin-only selection, redaction, navigation revoke OK (mock Chrome API)')
    finally:b.close()
