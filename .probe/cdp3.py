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

cmd('Page.enable'); cmd('Runtime.enable'); cmd('Page.enable')
cmd('Page.navigate', url='http://127.0.0.1:7788/')
time.sleep(2)
# set guest state then RELOAD like a returning user
evaljs("localStorage.setItem('typing.guest','1');")
cmd('Page.reload', ignoreCache=False)
time.sleep(2.5)

# open ztype
evaljs("document.querySelector('.home-nav button[data-tab=games]')?.click();")
time.sleep(0.3)
evaljs("document.querySelector('#home-games [data-game=ztype]')?.click();")
time.sleep(1.5)

print('active after open:', evaljs("document.activeElement?.id || document.activeElement?.tagName"))

# simulate 3 lives lost quickly? No — instead check what happens over time:
# the user said they couldn't write. Check for a focus thief by watching activeElement for 5s
res = evaljs("""
new Promise(resolve => {
  const log = [];
  const iv = setInterval(() => {
    const ae = document.activeElement;
    log.push(ae ? (ae.id || ae.tagName) : 'none');
  }, 250);
  setTimeout(() => { clearInterval(iv); resolve(JSON.stringify([...new Set(log)])); }, 5000);
})
""")
print('focus over 5s:', res)

# Now type and check
cmd('Input.dispatchKeyEvent', type='keyDown', key='s', text='s', windowsVirtualKeyCode=83)
cmd('Input.dispatchKeyEvent', type='keyUp', key='s', windowsVirtualKeyCode=83)
time.sleep(0.2)
print('after s:', evaljs("JSON.stringify({v: document.getElementById('minigame-input')?.value, ae: document.activeElement?.id || document.activeElement?.tagName})"))
ws.close()
