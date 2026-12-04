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
  if (!cfg.baseUrl || !cfg.model) throw new Error('LLM not configured (set Base URL and model in the extension options)');
  const headers = { 'Content-Type': 'application/json' };
  if (cfg.apiKey) headers.Authorization = 'Bearer ' + cfg.apiKey;
  const once = async (withThinking) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), withThinking ? 150000 : 90000);
    try {
      const res = await fetch(cfg.baseUrl.replace(/\/$/, '') + '/chat/completions', {
        signal: ctrl.signal,
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: cfg.model,
          messages,
          temperature: withThinking ? 0.6 : 0.2,
          max_tokens: withThinking ? 6000 : 400,
          ...(withThinking ? { chat_template_kwargs: { enable_thinking: true } } : {}),
        }),
      });
      if (!res.ok) throw new Error('LLM HTTP ' + res.status);
      const data = await res.json();
      return (data.choices?.[0]?.message?.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
    } finally {
      clearTimeout(timer);
    }
  };
  if (!opts.thinking) return once(false);
  // Düşünme modu: sunucu/LiteLLM bu parametreyi reddederse düşünmeden tekrar dene
  try {
    return await once(true);
  } catch (e) {
    console.warn('[LI solver] düşünme modu başarısız, düşünmeden deneniyor:', e.message);
    return once(false);
  }
}

// Oyun boyunca açık tutulan debugger oturumları (ilk sürüklemenin kaybolmasını önler)
const heldTabs = new Set();

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if ((msg?.type === 'attach' || msg?.type === 'detach') && sender.tab) {
    const target = { tabId: sender.tab.id };
    (async () => {
      try {
        if (msg.type === 'attach') {
          await attach(target);
          heldTabs.add(target.tabId);
          await sleep(1200); // uyarı çubuğu yerleşsin, sayfa otursun
          await send(target, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1, button: 'none' });
        } else {
          heldTabs.delete(target.tabId);
          detach(target);
        }
        sendResponse({ ok: true });
      } catch (e) {
        sendResponse({ ok: false, error: e.message });
      }
    })();
    return true;
  }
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
      if (!heldTabs.has(target.tabId)) detach(target);
    }
  })();
  return true; // async cevap
});
