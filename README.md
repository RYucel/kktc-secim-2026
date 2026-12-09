# KKTC Seçim Analiz Panosu (6 Aralık 2026 & 2013–2026)

**6 Aralık 2026 KKTC Milletvekilliği Erken Genel Seçimi** resmi Yüksek Seçim Kurulu (YSK) sonuçlarını ve 2013–2018–2022–2026 dört seçimlik tarihsel karşılaştırmaları sunan, Vox editoryal veri gazeteciliği estetiğinde hazırlanmış interaktif seçim analiz uygulaması.

## Özellikler

- **GitHub Açık Veri Mimarisi:** Tüm yapılandırılmış JSON veri setleri (`data/*.json`) ve YSK resmi parti logoları (`assets/logos/*.png`) doğrudan bu GitHub deposundan (`raw.githubusercontent.com/RYucel/kktc-secim-2026/main/...`) dinamik olarak çekilir (çevrimdışı/yerel geliştirme için otomatik yerel yedekli).
- **Genel Bakış & Meclis Dağılımı:** 50 sandalyeli Cumhuriyet Meclisi yarım daire görselleştirmesi, %5 baraj çizgili parti oy oranları, 13 yıllık (2013–2026) tarihsel trend grafiği ve seçim sistemi / geçersiz pusula evrimi.
- **6 İlçe & d’Hondt Analizi:** İnteraktif KKTC ilçe haritası, sandık oyları vs resmi YSK 39C(2) d’Hondt bölme tablosu, seçilen 50 milletvekili ve ilçe bazında 4 seçim trendi.
- **Bölge, Mahalle & Sandık Tarayıcısı:** 19 belediye bölgesi, 238 mahalle/köy ve 998 sandık düzeyinde çoklu filtreleme, 4 seçim yörünge/kale/sarkaç etiketleri ve CSV dışa aktarım.
- **407 Aday Analizi:** Mühür, tercih, toplam oy, pusula sırasından tercih sırasına sıçrama ve ilçe dışı oy çapı analizi; her aday için 6 ilçe, 19 bölge ve 238 mahalle detay dosyası.
- **Karşılaştırma Stüdyosu:** Aday vs Aday (19 bölgede ıraksak fark grafiği), Bölge/Mahalle kıyaslama ve 238 mahalle için Pearson *r* korelasyonlu dağılım grafiği.

## Yerel Geliştirme

```bash
npm install
npm run dev
```

Veri JSON dosyalarını yeniden üretmek için:

```bash
python scripts/build_data.py
```
