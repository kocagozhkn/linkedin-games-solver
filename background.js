// Gerçek (trusted) fare/klavye olayları ve LLM istekleri
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const DEFAULTS = {
  baseUrl: '',
  model: '',
  apiKey: '',
};

function send(target, method, params) {
  return new Promise((resolve, reject) => {
    chrome.debugger.sendCommand(target, method, params, (res) => {
      const err = chrome.runtime.lastError;
      if (err) reject(new Error(err.message));
      else resolve(res);
    });
  });
}

async function attach(target) {
  await new Promise((resolve, reject) =>
    chrome.debugger.attach(target, '1.3', () => {
      const err = chrome.runtime.lastError;
      if (err && !/already attached/i.test(err.message)) reject(new Error(err.message));
      else resolve();
    })
  );
}
const detach = (target) => chrome.debugger.detach(target, () => void chrome.runtime.lastError);

async function drag(target, points) {
  const mouse = (type, [x, y], extra = {}) =>
    send(target, 'Input.dispatchMouseEvent', { type, x, y, button: 'left', ...extra });
  const [first] = points;
  await mouse('mouseMoved', first, { button: 'none', buttons: 0 });
  await sleep(20);
  await mouse('mousePressed', first, { buttons: 1, clickCount: 1 });
  await sleep(30);
  for (const p of points.slice(1)) {
    await mouse('mouseMoved', p, { buttons: 1 });
    await sleep(25);
  }
  await mouse('mouseReleased', points[points.length - 1], { buttons: 0, clickCount: 1 });
  await sleep(60);
}

const KEYS = {
  Enter: { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' },
  Backspace: { key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 },
};

async function step(target, s) {
  if (s.click) await drag(target, [s.click]);
  else if (s.text != null) await send(target, 'Input.insertText', { text: s.text });
  else if (s.key) {
    const k = KEYS[s.key] || { key: s.key, code: s.key };
    await send(target, 'Input.dispatchKeyEvent', { type: 'keyDown', ...k });
    await send(target, 'Input.dispatchKeyEvent', { type: 'keyUp', ...k, text: undefined });
  }
  await sleep(s.wait ?? 120);
}

async function callLLM(messages, opts = {}) {
  const cfg = { ...DEFAULTS, ...(await chrome.storage.local.get(Object.keys(DEFAULTS))) };
  if (!cfg.baseUrl || !cfg.model) throw new Error('LLM ayarlanmamış (eklenti seçeneklerinden Base URL ve model gir)');
  const headers = { 'Content-Type': 'application/json' };
  if (cfg.apiKey) headers.Authorization = 'Bearer ' + cfg.apiKey;
  const res = await fetch(cfg.baseUrl.replace(/\/$/, '') + '/chat/completions', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: cfg.model,
      messages,
      temperature: opts.thinking ? 0.6 : 0.2,
      max_tokens: opts.thinking ? 6000 : 400,
      chat_template_kwargs: { enable_thinking: !!opts.thinking },
    }),
  });
  if (!res.ok) throw new Error('LLM HTTP ' + res.status);
  const data = await res.json();
  return (data.choices?.[0]?.message?.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === 'llm') {
    callLLM(msg.messages, msg.opts)
      .then((text) => sendResponse({ ok: true, text }))
      .catch((e) => sendResponse({ ok: false, error: e.message }));
    return true;
  }
  if ((msg?.type !== 'drags' && msg?.type !== 'steps') || !sender.tab) return;
  const target = { tabId: sender.tab.id };
  (async () => {
    try {
      await attach(target);
      if (msg.type === 'drags') {
        for (const points of msg.drags) {
          await drag(target, points);
          if (msg.gap) await sleep(msg.gap * (0.7 + Math.random() * 0.6)); // insan hızına yakın bekleme
        }
      }
      else for (const s of msg.steps) await step(target, s);
      await sleep(400); // son hamlenin işlenmesi için debugger'ı hemen ayırma
      sendResponse({ ok: true });
    } catch (e) {
      sendResponse({ ok: false, error: e.message });
    } finally {
      detach(target);
    }
  })();
  return true; // async cevap
});
