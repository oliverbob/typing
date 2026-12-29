import json, subprocess, time, urllib.request, base64
import websocket

proc = subprocess.Popen(['google-chrome','--headless=new','--no-sandbox','--disable-gpu',
    '--remote-debugging-port=9334','--remote-allow-origins=*','--no-first-run','--disable-extensions',
    'about:blank'],
    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(2)

req = urllib.request.Request('http://127.0.0.1:9334/json/new?http://127.0.0.1:7788/', method='PUT')
tgt = json.load(urllib.request.urlopen(req))
ws = websocket.create_connection(tgt['webSocketDebuggerUrl'], timeout=15, suppress_origin=True)
_id = 0
def cmd(method, params=None):
    global _id; _id += 1
    ws.send(json.dumps({'id':_id,'method':method,'params':params or {}}))
    while True:
        msg = json.loads(ws.recv())
        if msg.get('id') == _id: return msg.get('result', {})

cmd('Page.enable')
time.sleep(3)
def js(expr):
    r = cmd('Runtime.evaluate', {'expression':expr,'returnByValue':True})
    return r.get('result',{}).get('value')

print('url:', js('location.href'))
print('nav count:', js('document.querySelectorAll(".home-nav button").length'))
print('games btn:', js('!!document.querySelector(".home-nav button[data-tab=games]")'))
js('document.querySelector(".home-nav button[data-tab=games]").click()')
time.sleep(1)
print('gamesBox len:', js('document.getElementById("home-games").innerHTML.length'))
print('cards:', js('document.querySelectorAll("#home-games .arcade-card").length'))
print('gamesBox visible:', js('!document.getElementById("home-games").classList.contains("home-hidden")'))
shot = cmd('Page.captureScreenshot', {'format':'png'})
open('/tmp/games_tab.png','wb').write(base64.b64decode(shot['data']))
proc.terminate()
print('OK')
