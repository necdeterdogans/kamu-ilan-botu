# Kamu ilan botu

KPSS puanına, bölümüne ve şehrine uyan kamu personel ilanlarını her gün memurlar.net ve Kariyer Kapısı'nda arayıp Telegram veya WhatsApp'tan haber verir. Kendi bilgisayarında çalışır, bilgilerin başka bir sunucuya kaydedilmez.

*A personal bot that filters Turkish public-sector job ads by exam score, degree and city, and notifies you on Telegram or WhatsApp.*

## Ne işe yarar?

Kamu kurumları personel ilanlarını yıl boyunca, farklı tarihlerde yayımlar. Hangisinin sana uyduğunu anlamak için her gün siteleri gezmen, uzun ilan metinlerini tek tek okuman gerekir. Başvuru süresi kısa olunca kaçırmak da kolaydır.

Bu bot o taramayı senin yerine yapar. Bir kez KPSS puanını, bölümünü ve şehrini girersin. Her gün yeni ilanlara bakar, sana uyabilecekleri son başvuru tarihi ve linkiyle telefonuna gönderir.

**Kimler için?**

- Lise (P94), ön lisans (P93) ya da lisans (P3) KPSS puanı olanlar
- Memur, sözleşmeli personel ya da isterse işçi alımlarını takip edenler
- Belirli şehirlerde ya da bütün Türkiye'de iş arayanlar

**Ne yapmaz?** Senin yerine başvurmaz, başvuru şartlarını sağladığını garanti etmez ve ÖSYM tercih dönemini takip etmez.

Ücretsizdir. Program yazmayı bilmen gerekmez, kurulum soru cevap şeklindedir.

## Örnek mesaj

```
Örnek Kurum 5 Sözleşmeli Personel Alacak
Statü: Sözleşmeli
Son başvuru: 5 Ocak 2027
Neden: İnşaat Teknolojisi geçiyor
⚠️ Öğrenci olmama şartı olabilir
Kaynak: memurlar.net
https://www.memurlar.net/ilan/...
```

## Kurulum (Windows)

1. [Node.js](https://nodejs.org) LTS sürümünü kur.
2. Bu sayfada **Code > Download ZIP** ile indir ve kalıcı bir klasöre çıkar.
3. **KUR.bat** dosyasına çift tıkla ve soruları yanıtla.

Sana bir deneme mesajı gelir ve bot her sabah çalışacak şekilde ayarlanır. Klasörü sonradan taşırsan KUR.bat'ı yeniden çalıştır.

## Kurulum (macOS, Linux)

```bash
npm run kur
npm run zamanla
```

İkinci komut, crontab'a ekleyeceğin satırı yazar.

## Komutlar

| Komut | Ne yapar |
|---|---|
| `npm run deneme` | İlanları okur, mesaj atmadan sonucu ekrana yazar |
| `npm run test-mesaj` | Yalnızca bir deneme mesajı gönderir |
| `npm start` | Günlük çalışmanın aynısını yapar |
| `npm run zamanla` | Her gün çalışacak şekilde kurar (`npm run zamanla -- 09:00` ile saat seçilir) |
| `npm run zamanla:kaldir` | Günlük çalışmayı kaldırır |
| `npm test` | Testler |

PowerShell "running scripts is disabled" derse `npm` yerine `npm.cmd` yaz.

## Mesaj kanalları

- **Telegram:** Resmî bot API'sini kullanır. @BotFather'dan ücretsiz bir bot açman yeterli.
- **WhatsApp:** Üçüncü taraf bir servis olan [CallMeBot](https://www.callmebot.com/blog/free-api-whatsapp-messages/) üzerinden gider. Yalnızca kendi numarana ve kişisel kullanım içindir. Telefonun ve mesajların bu servisten geçer.

Ayarların `ayarlar.json`, anahtarların `.env` dosyasında durur. İkisi de Git'e eklenmez, kimseyle paylaşma.

## Nasıl çalışır

1. memurlar.net ana ilan sayfasını ve Kariyer Kapısı'nın RSS yayınını okur.
2. Daha önce bakmadığı ilanların metninde öğrenim düzeyi, bölüm, şehir, puan ve son tarih arar.
3. Uyanları tek tek gönderir. Aynı ilan iki sitede de varsa bir kez bildirir.
4. Şartları yalnızca ekte ya da resimde olan ilanları "kendin bak" listesiyle yollar.

Bir siteye ulaşamazsa birkaç kez dener, olmazsa diğer siteyle devam eder ve mesajda belirtir.

## Sınırlar

- **Karar vermez, haber verir.** Kelimelere bakar, ilanı anlamaz. Şehir ve bölüm aynı ilanda farklı kadrolara ait olabilir. Başvurmadan önce resmî ilanı oku.
- **İlan kaçırabilir.** memurlar.net'in yalnızca ana ilan sayfasını görür. Bazı kurumlar yalnızca kendi sitesinde ya da [ilan.gov.tr](https://www.ilan.gov.tr) adresinde yayımlar.
- **Bozulabilir.** Kariyer Kapısı ilan metinleri, sitenin kendi sayfasının kullandığı ama belgelenmemiş bir adresten okunur. Site değişirse o kısım durur.
- ÖSYM merkezi yerleştirme tercihlerini takip etmez.
- Bulut sunucularında çalışmayabilir, site veri merkezlerinden gelen istekleri reddediyor.

## Sitelere saygı

Bu proje memurlar.net ya da Kariyer Kapısı ile bağlantılı değildir ve onlar tarafından onaylanmamıştır. İlan içerikleri sahiplerine aittir. Bot günde bir kez çalışır, istekler arasında bekler, ilan metnini saklamaz ya da yayımlamaz, yalnızca başlık, tarih ve link gönderir. Site erişimi reddederse durur. Lütfen bekleme süresini düşürme, engeli aşmaya çalışma ve ilanları topluca yayımlamak için kullanma.. Site sahibi kaldırılmasını isterse issue açabilir.

## Katkı

Yanlış elenen ya da yanlış bildirilen bir ilan gördüysen linkiyle issue aç. Telefonunu, anahtarını ve puanını yazma.

## Lisans

[MIT](LICENSE)
