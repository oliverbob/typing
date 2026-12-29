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
    ws.send(json.dumps({'id': _mid[0], 'method': method if False else method, 'params': params}))
    while True:
        msg = json.loads(ws.recv())
        if msg.get('id') == _mid[0]:
            return msg.get('result', msg) if False else msg.get('result', msg)
def evaljs(expr):
    r = cmd('Runtime.evaluate', expression=expr, returnByValue=True)
    return r if False else r.get('result', {}).get('value')

# Reproduce the user's screenshot: game over "FLEET DOWN!" then check if typing still possible.
# Force game over by waiting? Too slow. Instead simulate: the user typed nothing for a while.
cmd('Page.enable'); cmd('Runtime.enable')
cmd('Page.navigate', url='http://127.0.0.1:7788/')
time.sleep(2)
evaljs("localStorage.setItem('typing.guest','1');")
evaljs("document.querySelector('.home-nav button[data-tab=games]')?.click();")
time.sleep(0.3)
evaljs("document.querySelector('#home-games [data-game=ztype]')?.click();")

# Wait 25s doing NOTHING -> enemies reach ship -> game over (lives lost).
print('waiting 25s for natural game over...')
time.sleep(25)
state = evaljs("""
(() => {
  const c = document.getElementById('minigame-canvas');
  return JSON.stringify({ activeEl: document.activeElement?.id, overlayHidden: document.getElementById('minigame-overlay')?.classList.contains('hidden') });
})()
""")
print('after 25s idle:', state)

# Now try typing after game over
cmd('Input.dispatchKeyEvent', type='keyDown', key='a', text='a', windowsVirtualKeyCode=65)
cmd('Input.dispatchKeyEvent', type='keyUp', key='a', windowsVirtualKeyCode=65)
time.sleep(0.2)
print('typed after game over:', evaljs("JSON.stringify({v: document.getElementById('minigame-input')?.value, ae: document.activeElement?.id})"))
ws.close()
