"""Firefox + Selenium with Local running at 5180. All data uses a disposable profile.

The harness dispatches the image action and confirms the review in a test-only
copy. It checks the registered shortcut, not the browser's native key event.
"""
import os
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from selenium import webdriver
from selenium.webdriver.common.by import By
import tempfile
import shutil
from urllib.parse import unquote
from selenium.webdriver.support.ui import WebDriverWait

ROOT = Path(__file__).resolve().parents[1]
os.environ.setdefault('SE_CACHE_PATH', str(ROOT / '.runtime/firefox-test'))
os.environ.setdefault('SE_AVOID_STATS', 'true')


class Example(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.end_headers()
        self.wfile.write(b"""<title>Monitor 4K</title><body><img><script>
            const canvas=document.createElement('canvas');canvas.width=700;canvas.height=360;
            const g=canvas.getContext('2d');g.fillStyle='white';g.fillRect(0,0,700,360);
            g.fillStyle='black';g.font='bold 54px Arial';g.fillText('Monitor 4K',50,120);
            g.fillText('R$ 899,90',50,212);document.images[0].src=canvas.toDataURL();
            </script></body>""")

    def log_message(self, *args):
        pass


server = ThreadingHTTPServer(('127.0.0.1', 0), Example)
Thread(target=server.serve_forever,daemon=True).start()
options = webdriver.FirefoxOptions()
options.add_argument('-headless')
options.set_preference('browser.shell.checkDefaultBrowser', False)
try:
    with webdriver.Firefox(options=options) as driver:
        wait=WebDriverWait(driver, 15)
        driver.set_window_size(1280,850)
        print('Firefox',driver.capabilities['browserVersion'])
        with tempfile.TemporaryDirectory() as tmp:
            build = Path(tmp)/'extension'
            shutil.copytree(ROOT/'extension', build)
            f = build/'capture.js'
            f.write_text(f.read_text(encoding='utf-8') + """
// Invoke the real receiver only on the isolated local fixture.
browser.tabs.onUpdated.addListener(async (id,change,tab) => {
  if(change.status==='complete' && tab.url?.includes('/?sku=17&utm_source=test')) {
    const shortcuts=await browser.commands.getAll();
    if(!shortcuts.some(c=>c.name==='_execute_action' && c.shortcut==='Alt+Shift+G')) return;
    const [image] = await browser.scripting.executeScript({target:{tabId:id},func:()=>document.images[0].src});
    await capture(tab,{srcUrl:image.result});
  }
});
""",encoding="utf-8")
            review = build/'review.js'
            review.write_text(review.read_text(encoding='utf-8')+"""
let triggered=false;
const poll=setInterval(()=>{
  if(!triggered && !$('#save').disabled) {
    triggered=true;
    if($('#source').value!== 'FIXTURE/?sku=17') {statusLine.textContent='wrong source';}
    else $('#save').click();
  }
  if(statusLine.textContent && !/Salvando|Conectando/.test(statusLine.textContent)){
    clearInterval(poll);
    browser.tabs.create({url:'FIXTURE/#'+encodeURIComponent(statusLine.textContent)});
  }
},200);""".replace('FIXTURE','http://127.0.0.1:%d' % server.server_port),encoding='utf-8')
            print('Addon',driver.install_addon(str(build),temporary=True))
        driver.get('http://127.0.0.1:5180/')
        wait.until(lambda d: d.find_elements(By.CSS_SELECTOR, '#gb-capture[data-ready=true]'))
        driver.execute_script("""localStorage.setItem('go-beyond-auto-describe','0');
            localStorage.setItem('go-beyond-reader','tesseract');""")
        driver.refresh()
        wait.until(lambda d: d.find_elements(By.CSS_SELECTOR, '#gb-capture[data-ready=true]'))
        lib=driver.current_window_handle
        driver.switch_to.new_window('tab')
        url='http://127.0.0.1:%d/?sku=17' % server.server_port
        driver.get(url+'&utm_source=test')
        WebDriverWait(driver,60).until(lambda d:len(d.window_handles)>=4)
        driver.switch_to.window(driver.window_handles[-1])
        print(unquote(driver.current_url))
        assert 'Salvo' in unquote(driver.current_url)
        driver.switch_to.window(lib)
        wait.until(lambda d:d.find_elements(By.CSS_SELECTOR,'.card-open'))[0].click()
        assert driver.find_element(By.CSS_SELECTOR,'.found-links a').get_attribute('href')==url
        print('OK: Firefox image capture, review, local save and source.')
finally:
    server.shutdown()
    server.server_close()
