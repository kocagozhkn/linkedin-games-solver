# LinkedIn Games Solver

[English](README.md) | **Türkçe**

LinkedIn'in günlük bulmacalarını çözen deneysel bir Chrome eklentisi. Kodun tamamı yapay zekâ (Claude) ile yazıldı.

> ⚠️ Eğitim ve merak amaçlı bir projedir. LinkedIn Kullanıcı Sözleşmesi bot ve otomasyon kullanımını kısıtlar; kullanım sorumluluğu tamamen kullanıcıya aittir. LinkedIn ile bir bağlantısı yoktur.

## Desteklenen oyunlar

| Oyun | Yöntem |
|---|---|
| Queens | Kısıt tabanlı geri izlemeli arama |
| Tango | Kısıt tabanlı geri izlemeli arama |
| Zip | Duvarlı ızgarada budamalı Hamilton yolu araması |
| Patches | Tam kapsama (exact cover) araması |
| Mini Sudoku | Geri izlemeli arama |
| Sumbreak | Hafızalı derinlik öncelikli arama |
| Wend | Kelime listesi + yol araması + tam kapsama |
| Pinpoint | LLM (OpenAI uyumlu uç nokta) |
| Crossclimb | LLM aday kelime önerir, kod kelime merdivenini doğrular |

Bazı oyunlar JavaScript ile üretilen tıklamaları kabul etmediği için eklenti, Chrome DevTools Protocol (`debugger` izni) üzerinden gerçek fare ve klavye olayları gönderir. Bu sırada Chrome üstte bir "hata ayıklama" uyarısı gösterir.

## Kurulum

1. Bu depoyu indir veya klonla.
2. Chrome'da `chrome://extensions` sayfasını aç, sağ üstten **Geliştirici modu**nu aç.
3. **Paketlenmemiş öğe yükle** ile bu klasörü seç.
4. Oyun sayfalarından birini aç (ör. `https://www.linkedin.com/games/queens/`); eklenti tahtayı okuyup çözer. Sol alttaki kutu durumu gösterir, tıklayınca tekrar dener.

## LLM ayarı (Pinpoint ve Crossclimb için, isteğe bağlı)

Eklentinin **Ayrıntılar → Uzantı seçenekleri** sayfasından OpenAI uyumlu bir `/chat/completions` uç noktası gir:

- **Base URL:** ör. `http://localhost:8000/v1` (vLLM, Ollama, LiteLLM vb.)
- **Model:** sunucudaki model adı
- **API key:** gerekiyorsa

Ayarlanmazsa bu iki oyun atlanır; diğer yedi oyun LLM olmadan çalışır.

Aynı sayfadan, oyun açıldıktan sonra çözmeye başlamadan önce ne kadar bekleneceğini de ayarlayabilirsin.

## Dosyalar

- `content.js` – tahta okuma, çözücüler ve oyun akışı
- `background.js` – gerçek giriş olayları (CDP) ve LLM istekleri
- `options.html` / `options.js` – LLM ayarları
- `wend-words.js` – Wend için sıklığa göre sıralı İngilizce kelime listesi

## Lisans

Kod: MIT (bkz. `LICENSE`).
`wend-words.js` içindeki kelime listesi [wordfreq](https://github.com/rspeer/wordfreq) (Robyn Speer) verisinden türetilmiştir ve **CC BY-SA 4.0** lisansındadır.
