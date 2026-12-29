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
evaljs("document.getElementById('user-modal')?.classList.add('hidden'); localStorage.setItem('typing.guest','1');")

# Go to shop tab, click ztype Play button (user's path from screenshot session)
evaljs("document.querySelector('.home-nav button[data-tab=shop]')?.click();")
time.sleep(0.5)
print('play btns:', evaljs("document.querySelectorAll('[data-play]').length"))
print(evaljs("document.querySelector('[data-play=ztype]') ? document.querySelector('[data-play=ztype]').click() || 'clicked ztype play' : 'no ztype play btn'"))
time.sleep(1)

state = evaljs("""
(() => {
  const inp = document.getElementById('minigame-input');
  return JSON.stringify({
    overlay: !document.getElementById('minigame-overlay')?.classList.contains('hidden'),
    inputVal: inp ? inp.value : null,
    activeEl: document.activeElement ? (document.activeElement.id || document.activeElement.tagName) : 'none',
    gameOver: typeof window.__zdebug !== 'undefined'
  });
})()
""")
print('after shop launch:', state)

# Type
cmd('Input.dispatchKeyEvent', type='keyDown', key='c', text='c', windowsVirtualKeyCode=67)
cmd('Input.dispatchKeyEvent', type='keyUp', key='c', windowsVirtualKeyCode=67)
time.sleep(0.2)
print('after c:', evaljs("JSON.stringify({v: document.getElementById('minigame-input')?.value, ae: document.activeElement?.id || document.activeElement?.tagName})"))
ws.close()
