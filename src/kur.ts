import { existsSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { ayarDosyasi, envDosyasi, KOK, profilDogrula, type Duzey } from "./ayarlar.ts";
import { mesajGonder } from "./gonder.ts";
import { chatIdBul, telefonDuzelt } from "./yardimci.ts";

process.chdir(KOK);
const rl = createInterface({ input: process.stdin });
const satirlar = rl[Symbol.asyncIterator]();
async function sor(soru: string): Promise<string> {
  process.stdout.write(soru);
  const { value, done } = await satirlar.next();
  if (done) throw new Error("Kurulum yarıda kesildi.");
  return value.trim();
}
async function sorDogru<T>(soru: string, cevir: (s: string) => T | null, hata: string): Promise<T> {
  for (;;) {
    const v = cevir(await sor(soru));
    if (v !== null) return v;
    console.log(`  ${hata}`);
  }
}
const liste = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);
const evet = (soru: string) => sorDogru(`${soru} (e/h): `, (s) => (/^e/i.test(s) ? true : /^h/i.test(s) ? false : null), "e ya da h yaz.");

try {
  console.log("Kamu ilan botu kurulumu\nBilgilerin yalnızca bu klasörde kalır.\n");
  if (existsSync(ayarDosyasi()) && !(await evet("Kayıtlı ayarların var. Üzerine yazılsın mı?"))) process.exit(0);

  const duzey = await sorDogru<Duzey>("KPSS düzeyin? 1) Lise (P94)  2) Ön lisans (P93)  3) Lisans (P3): ",
    (s) => ({ 1: "lise", 2: "onlisans", 3: "lisans" } as Record<string, Duzey>)[s] ?? null, "1, 2 ya da 3 yaz.");
  const puan = await sorDogru("KPSS puanın (örn. 75,5): ", (s) => { const n = Number(s.replace(",", ".")); return s && n > 0 && n <= 100 ? n : null; }, "0 ile 100 arasında bir sayı yaz.");
  const bolumler = liste(await sor("Mezun olduğun bölüm(ler), virgülle ayır (yoksa boş bırak): "));
  const herhangiBolum = bolumler.length ? await evet("Bölüm şartı olmayan kadrolar da bildirilsin mi?") : true;
  const guvenlikKarti = await evet("Özel güvenlik kimlik kartın var mı?");
  const isciAlimi = await evet("İşçi alımları da bildirilsin mi?");
  const sehirler = liste(await sor("Şehir(ler), virgülle ayır (hepsi için boş bırak): "));
  const profil = profilDogrula({ duzey, puan, sehirler, bolumler, herhangiBolum, guvenlikKarti, isciAlimi });

  const env: Record<string, string> = {};
  const kanal = await sorDogru("Mesaj nereden gelsin? 1) Telegram (önerilen)  2) WhatsApp (CallMeBot): ", (s) => (s === "1" || s === "2" ? s : null), "1 ya da 2 yaz.");
  if (kanal === "1") {
    console.log("\nTelegram'da @BotFather'a /newbot yaz, verdiği token'ı buraya yapıştır.");
    env.TELEGRAM_TOKEN = await sorDogru("Token: ", (s) => (/^\d+:[\w-]{30,}$/.test(s) ? s : null), "Token 123456:ABC... biçiminde olmalı.");
    for (;;) {
      await sor("Şimdi yeni botunun sohbetini aç, bir mesaj yaz, sonra Enter'a bas: ");
      const id = await chatIdBul(env.TELEGRAM_TOKEN);
      if (id) { env.TELEGRAM_CHAT_ID = id; break; }
      console.log("  Mesajını göremedim. Token'ı aldığın bota yazdığından emin ol.");
    }
  } else {
    console.log("\nAnahtarı buradan al: https://www.callmebot.com/blog/free-api-whatsapp-messages/");
    env.WHATSAPP_TELEFON = await sorDogru("WhatsApp numaran (örn. 05xx xxx xx xx): ", telefonDuzelt, "Numara 5 ile başlayan 10 rakam olmalı. Yurt dışı numarası + ile başlamalı.");
    env.CALLMEBOT_APIKEY = await sorDogru("CallMeBot anahtarın: ", (s) => (/^\w{4,}$/.test(s) ? s : null), "Yalnızca anahtarı yaz.");
  }

  writeFileSync(ayarDosyasi(), JSON.stringify(profil, null, 2) + "\n");
  writeFileSync(envDosyasi(), Object.entries(env).map(([k, v]) => `${k}=${v}`).join("\n") + "\n", { mode: 0o600 });
  for (const k of ["TELEGRAM_TOKEN", "TELEGRAM_CHAT_ID", "WHATSAPP_TELEFON", "CALLMEBOT_APIKEY"]) delete process.env[k];
  Object.assign(process.env, env);
  await mesajGonder("Kamu ilan botu kuruldu ✅");
  console.log("\nAyarlar kaydedildi, sana bir deneme mesajı gönderdim.");
} catch (e) {
  console.error("HATA:", (e as Error).message);
  process.exitCode = 1;
} finally {
  rl.close();
}
