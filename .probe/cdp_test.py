import json, time, urllib.request
import websocket

def get_target():
    for _ in range(10):
        try:
            data = json.loads(urllib.request.urlopen('http://127.0.0.1:9333/json').read())
            for t in data:
                if t['type'] == 'page':
                    return t['webSocketDebuggerUrl']
        except Exception:
            pass
        time.sleep(0.5)
    raise SystemExit('no target')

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

cmd('Page.enable')
cmd('Runtime.enable')
cmd('Page.navigate', url='http://127.0.0.1:7788/')
time.sleep(2.5)

print('title:', evaljs('document.title'))

# Dismiss login modal if present
evaljs("document.getElementById('user-modal')?.classList.add('hidden'); localStorage.setItem('typing.guest','1');")

res = evaljs("document.querySelectorAll('[data-play]').length")
print('shop buttons:', res)

# Simpler: click through Games tab like a user
evaljs("document.querySelector('.home-nav button[data-tab=games]')?.click();")
time.sleep(0.5)
cards = evaljs("document.querySelectorAll('#home-games .arcade-card, #home-games [data-game]').length")
print('game cards visible:', cards)

clicked = evaljs("""
(() => {
  const c = document.querySelector('#home-games [data-game=ztype], #home-games .arcade-card[data-game=ztype]');
  if (c) { c.click(); return 'clicked card'; }
  return 'no card found';
})()
""")
print(clicked)
time.sleep(1)

state = evaljs("""
(() => {
  const ov = document.getElementById('minigame-overlay');
  const inp = document.getElementById('minigame-input');
  return JSON.stringify({
    overlayHidden: ov ? ov.classList.contains('hidden') : 'no-overlay',
    inputExists: !!inp,
    activeEl: document.activeElement ? (document.activeElement.id || document.activeElement.tagName) : 'none'
  });
})()
""")
print('state:', state)

# Now simulate typing with real key events
cmd('Input.dispatchKeyEvent', type='keyDown', key='c', text='c', windowsVirtualKeyCode=67)
cmd('Input.dispatchKeyEvent', type='keyUp', key='c', windowsVirtualKeyCode=67)
time.sleep(0.3)
state = evaljs("""
(() => {
  const inp = document.getElementById('minigame-input');
  return JSON.stringify({ inputVal: inp ? inp.value : null, activeEl: document.activeElement ? (document.activeElement.id || document.activeElement.tagName) : 'none' });
})()
""")
print('after key c:', state)

for ch in 'at':
    cmd('Input.dispatchKeyEvent', type='keyDown', key=ch, text=ch, windowsVirtualKeyCode=ord(ch.upper()))
    cmd('Input.dispatchKeyEvent', type='keyUp', key=ch, windowsVirtualKeyCode=ord(ch.upper()))
time.sleep(0.3)
state = evaljs("JSON.stringify({ inputVal: document.getElementById('minigame-input')?.value })")
print('after typing cat:', state)

ws.close()
