import json, time, urllib.request
import websocket

def get_target():
    data = json.loads(urllib.request.urlopen('http://127.0.0.1:9333/json').read())
    for t in data:
        if t['type'] == 'page':
            return t['webSocketDebuggerUrl']

ws = websocket.create_connection(get_target(), timeout=15)
_mid = [0]
def cmd(method, **params):
    _mid[0] += 1
    ws.send(json.dumps({'id': _mid[0], 'method': method, 'params': params}))
    while True:
        msg = json.loads(ws.recv())
        if msg.get('id') == _mid[0]:
            return msg.get('result', msg)
def evaljs(expr):
    r = cmd('Runtime.evaluate', expression=expr, returnByValue=True)
    return r.get('result', {}).get('value')

cmd('Page.enable'); cmd('Runtime.enable')
cmd('Page.navigate', url='http://127.0.0.1:7788/')
time.sleep(2)
evaljs("localStorage.setItem('typing.guest','1');")
evaljs("document.querySelector('.home-nav button[data-tab=games]')?.click();")
time.sleep(0.3)
evaljs("document.querySelector('#home-games [data-game=ztype]')?.click();")
time.sleep(1)

# USER ACTION: click on the canvas (natural thing to do)
cmd('Input.dispatchMouseEvent', type='mousePressed', x=400, y=300, button='left', clickCount=1)
cmd('Input.dispatchMouseEvent', type='mouseReleased', x=400, y=300, button='left', clickCount=1)
time.sleep(0.3)
print('after canvas click, active element:', evaljs("document.activeElement?.id || document.activeElement?.tagName"))

# try typing
cmd('Input.dispatchKeyEvent', type='keyDown', key='s', text='s', windowsVirtualKeyCode=83)
cmd('Input.dispatchKeyEvent', type='keyUp', key='s', windowsVirtualKeyCode=83)
time.sleep(0.2)
print('game input value after typing:', evaljs("document.getElementById('minigame-input')?.value"))
print('main input value after typing:', evaljs("document.getElementById('input-field')?.value"))
ws.close()
