export type Kanal = "whatsapp" | "telegram";

/** Loga düşecek metinden anahtarı ve telefon benzeri numaraları siler. */
const temizle = (s: string, gizli: string[]) =>
  gizli.reduce((a, g) => a.replaceAll(g, "***"), s).replace(/\+?\d[\d ]{6,}\d/g, "***").replace(/\s+/g, " ").trim();

async function iste(ad: string, url: string, init: RequestInit = {}): Promise<{ durum: number; govde: string }> {
  try {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(60_000) });
    return { durum: r.status, govde: await r.text() };
  } catch {
    throw new GonderimHatasi(`${ad} servisine ulaşılamadı`); // URL'de anahtar var, loga yazma
  }
}

export class GonderimHatasi extends Error {}

export async function mesajGonder(mesaj: string): Promise<void> {
  const e = process.env;
  if (e.TELEGRAM_TOKEN && e.TELEGRAM_CHAT_ID) {
    const { durum, govde } = await iste("Telegram", `${e.TELEGRAM_URL ?? "https://api.telegram.org"}/bot${e.TELEGRAM_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: e.TELEGRAM_CHAT_ID, text: mesaj }),
    });
    if (durum !== 200) throw new GonderimHatasi(`Telegram mesajı kabul etmedi (HTTP ${durum}): ${temizle(govde, [e.TELEGRAM_TOKEN]).slice(0, 250)}`);
    return;
  }
  if (e.WHATSAPP_TELEFON && e.CALLMEBOT_APIKEY) {
    const p = new URLSearchParams({ phone: e.WHATSAPP_TELEFON, text: mesaj, apikey: e.CALLMEBOT_APIKEY });
    const { durum, govde } = await iste("CallMeBot", `${e.CALLMEBOT_URL ?? "https://api.callmebot.com/whatsapp.php"}?${p}`);
    const yanit = temizle(govde.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " "), [e.CALLMEBOT_APIKEY]);
    // Durum kodu yanıltıcı: CallMeBot hataları da 201 veya 203 ile dönebiliyor. Metne bakıyoruz.
    if (durum < 200 || durum >= 300 || !/message queued/i.test(yanit)) {
      throw new GonderimHatasi(`CallMeBot mesajı kabul etmedi (HTTP ${durum}): ${yanit.slice(-250) || "boş yanıt"}`);
    }
    return;
  }
  throw new GonderimHatasi('Mesaj kanalı ayarlı değil. "npm run kur" çalıştır.');
}
