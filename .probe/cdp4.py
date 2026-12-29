import json, time, urllib.request
import websocket

def get_target():
    data = json.loads(urllib.request.urlopen('http://127.0.0.1:9333/json').read())
    for t in data:
        if t['type'] == 'page':
            return t['webSocketDebuggerUrl']

ws = websocket.create_connection(get_target(), timeout=15)
_mid = [0]
events = []
def cmd(method, **params):
    _mid[0] += 1
    ws.send(json.dumps({'id': _mid[0], 'method': method, 'params': params}))
    while True:
        msg = json.loads(ws.recv())
        if 'method' in msg and 'id' not in msg:
            events.append(msg)
        if msg.get('id') == _mid[0]:
            return msg.get('result', msg)
def evaljs(expr):
    r = cmd('Runtime.evaluate', expression=expr if False else expr, returnByValue=True)
    return r.get('result', {}).get('value')

cmd('Page.enable'); cmd('Runtime.enable')
cmd('Page.navigate', url='http://127.0.0.1:7788/')
time.sleep(2)
events.clear()
evaljs("localStorage.setItem('typing.guest','1');")
cmd('Page.reload', ignoreCache=False)
time.sleep(2.5)

evaljs("document.querySelector('.home-nav button[data-tab=games]')?.click();")
time.sleep(0.3)
evaljs("document.querySelector('#home-games [data-game=ztype]')?.click();")
time.sleep(1)

# play: type the word of an enemy. Read enemy words by hooking into game? Instead type many 3-letter combos.
# Better: watch console for errors while playing ~10s and typing garbage.
import string
for ch in 'sunmoonly':
    cmd('Input.dispatchKeyEvent', type='keyDown', key=ch, text=ch, windowsVirtualKeyCode=ord(ch.upper()))
    cmd('Input.dispatchKeyEvent', type='keyUp', key=ch, windowsVirtualKeyCode=ord(ch.upper()))
    time.sleep(0.15)

time.sleep(5)
errs = [e for e in events if e['method'] in ('Runtime.exceptionThrown','Log.entryAdded') and (e['method']!='Log.entryAdded' or e['params']['entry'].get('level')=='error')]
print('ERRORS:', json.dumps(errs, indent=1)[:3000])
print('input now:', evaljs("document.getElementById('minigame-input')?.value"))
print('still typing works?', end=' ')
cmd('Input.dispatchKeyEvent', type='keyDown', key='q', text='q', windowsVirtualKeyCode=81)
cmd('Input.dispatchKeyEvent', type='keyUp', key='q', windowsVirtualKeyCode=81)
time.sleep(0.2)
print(evaljs("JSON.stringify({v: document.getElementById('minigame-input')?.value, ae: document.activeElement?.id})"))
ws.close()
