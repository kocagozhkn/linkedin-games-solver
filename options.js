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
    if (!granted) return status('Bu adrese erişim izni verilmedi.');
  } catch (e) {
    return status('Base URL geçersiz.');
  }
  await chrome.storage.local.set({
    baseUrl: $('baseUrl').value.trim(),
    model: $('model').value.trim(),
    apiKey: $('apiKey').value.trim(),
  });
  status('Kaydedildi.');
};

$('test').onclick = async () => {
  await $('save').onclick();
  status('Deneniyor…');
  const res = await chrome.runtime.sendMessage({
    type: 'llm',
    messages: [{ role: 'user', content: 'Sadece "tamam" yaz.' }],
  });
  status(res.ok ? 'Bağlantı çalışıyor. Model cevabı: ' + res.text.slice(0, 60) : 'Hata: ' + res.error);
};

// ---- bekleme süresi ----
chrome.storage.local.get({ startDelay: 60 }).then((v) => ($('startDelay').value = v.startDelay));
$('saveDelay').onclick = async () => {
  const n = Math.max(0, Math.min(900, parseInt($('startDelay').value, 10) || 0));
  $('startDelay').value = n;
  await chrome.storage.local.set({ startDelay: n });
  $('delayStatus').textContent = ' Kaydedildi: ' + n + ' sn';
};
