# WordPool – İngilizce Kelime Kartları

Bilmediğin İngilizce kelimeyi yaz, **Ekle**'ye bas. Uygulama kelimeyi bilgi kartına dönüştürür.

## Nasıl çalışır?
- **Ana sayfa:** Sadece arama kutusu. Kelimeyi yaz → Ekle.
  (Boş kutuyla Ekle'ye basarsan doğrudan kartlarına gidersin.)
- **Kartlar sayfası:** Yeni eklediğin kelime en üstte, eskiler altında. Her kartta:
  - Okunuş, 🔊 telaffuz, kelime türü ve İngilizce tanım
  - Türkçe anlam (soruyu cevaplayınca açılır)
  - Örnek cümleler; her birinin Türkçesine tıklayarak bakabilirsin
  - Seçmeli sorular: *Türkçe anlamı nedir?* ve *Boşluğa hangi kelime gelir?*
  - 🔄 Soruları yenile, doğru/yanlış sayacı

Veri kaynakları: [Free Dictionary API](https://dictionaryapi.dev), [Tatoeba](https://tatoeba.org) (örnek cümleler), [MyMemory](https://mymemory.translated.net) (Türkçe anlam).
Kelimeler tarayıcının `localStorage` alanında saklanır. Başka cihaza taşımak için alttaki Yedekle/Yükle düğmelerini kullan.

## GitHub Pages ile yayınlama
1. GitHub'da yeni bir repo aç (ör. `wordpool`) ve `index.html`, `style.css`, `app.js`, `README.md` dosyalarını yükle.
2. Repo → **Settings → Pages** → Branch: `main` / `(root)` → **Save**.
3. Uygulaman 1–2 dakika içinde şu adreste açılır: `https://<kullanıcı-adın>.github.io/wordpool/`
