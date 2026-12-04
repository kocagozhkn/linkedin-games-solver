const DEFAULTS = { baseUrl: '', model: '', apiKey: '' };
const $ = (id) => document.getElementById(id);
const status = (t) => ($('status').textContent = t);

chrome.storage.local.get(Object.keys(DEFAULTS)).then((v) => {
  for (const k of Object.keys(DEFAULTS)) $(k).value = v[k] ?? DEFAULTS[k];
});

$('save').onclick = async () => {
  // Farklı bir sunucu girildiyse ona istek atma izni iste
  try {
    const u = new URL($('baseUrl').value.trim());
    const origin = u.protocol + '//' + u.hostname + '/*';
    const granted = await chrome.permissions.request({ origins: [origin] });
    if (!granted) return status('Access to this address was not granted.');
  } catch (e) {
    return status('Invalid Base URL.');
  }
  await chrome.storage.local.set({
    baseUrl: $('baseUrl').value.trim(),
    model: $('model').value.trim(),
    apiKey: $('apiKey').value.trim(),
  });
  status('Saved.');
};

$('test').onclick = async () => {
  await $('save').onclick();
  status('Testing…');
  const res = await chrome.runtime.sendMessage({
    type: 'llm',
    messages: [{ role: 'user', content: 'Reply with just "ok".' }],
  });
  status(res.ok ? 'Connection works. Model reply: ' + res.text.slice(0, 60) : 'Error: ' + res.error);
};

// ---- bekleme süresi ----
chrome.storage.local.get({ startDelay: 60 }).then((v) => ($('startDelay').value = v.startDelay));
$('saveDelay').onclick = async () => {
  const n = Math.max(0, Math.min(900, parseInt($('startDelay').value, 10) || 0));
  $('startDelay').value = n;
  await chrome.storage.local.set({ startDelay: n });
  $('delayStatus').textContent = ' Saved: ' + n + ' s';
};
