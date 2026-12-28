import { setTimeout as bekle } from "node:timers/promises";
import { kariyerKapisi, site } from "./ayarlar.ts";
import { ilanMetni, linkleriBul, metneCevir, sadelestir, type Ilan } from "./filtre.ts";

export interface Kaynak {
  ad: string;
  listele(): Promise<Ilan[]>;
  /** İlan metni. Site metni hiç yayımlamamışsa null. Başlığı ve linki güncelleyebilir. */
  oku(ilan: Ilan): Promise<string | null>;
}

/** Site erişimi reddetti: o kaynakta ısrar etme. */
export class Durdur extends Error {}
class AgHatasi extends Error {}

/** Kısa süreli internet/DNS kesintisinde vazgeçmeden önce birkaç kez daha dener. */
async function getir(url: string, init: RequestInit = {}): Promise<Response> {
  for (let deneme = 1; ; deneme++) {
    try {
      return await birKezGetir(url, init);
    } catch (e) {
      if (!(e instanceof AgHatasi) || deneme === 4) throw e;
      console.warn(`  ${e.message}, tekrar deneniyor (${deneme}/3)`);
      await bekle(site.beklemeMs * 5 * deneme); // 10, 20, 30 saniye
    }
  }
}

async function birKezGetir(url: string, init: RequestInit): Promise<Response> {
  let r: Response;
  try {
    r = await fetch(url, {
      ...init,
      headers: { "user-agent": "kamu-ilan-botu/1.1 (kisisel kullanim)", "accept-language": "tr", ...init.headers },
      signal: AbortSignal.timeout(30_000),
    });
  } catch (e) {
    const neden = ((e as Error).cause as { code?: string } | undefined)?.code ?? (e as Error).name;
    throw new AgHatasi(`${new URL(url).host} adresine ulaşılamadı (${neden})`);
  }
  if (r.status === 403 || r.status === 429) throw new Durdur(`erişime izin vermedi (HTTP ${r.status})`);
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${url}`);
  return r;
}

const memurlar: Kaynak = {
  ad: "memurlar.net",
  async listele() {
    return linkleriBul(await (await getir(site.liste)).text(), site.detay);
  },
  async oku(ilan) {
    const html = await (await getir(ilan.url)).text();
    const h1 = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1];
    if (h1) ilan.baslik = metneCevir(h1) || ilan.baslik;
    const metin = ilanMetni(html);
    if (metin.length < 200) throw new Error("ilan metni boş geldi");
    return metin;
  },
};

export function rssOku(xml: string): Ilan[] {
  const etiket = (s: string, ad: string) => {
    const ham = s.match(new RegExp(`<${ad}\\b[^>]*>([\\s\\S]*?)</${ad}>`, "i"))?.[1] ?? "";
    return metneCevir(ham.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1"));
  };
  const ilanlar = new Map<string, Ilan>();
  for (const [, item] of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const link = etiket(item, "link") || etiket(item, "guid");
    const guid = link.match(/[?&]i=([0-9a-f-]{36})\b/i)?.[1]?.toLowerCase();
    const baslik = etiket(item, "title") || "Başlıksız ilan";
    if (!guid || kariyerKapisi.atla.test(sadelestir(etiket(item, "category")))) continue;
    // Bazı ÖSYM tercih duyuruları başka türde etiketleniyor
    if (/osym merkezi yerlestirme|merkezi yerlestirme duyurusu/.test(sadelestir(baslik))) continue;
    ilanlar.set(guid, { id: `kk:${guid}`, url: `https://kariyerkapisi.gov.tr/IlanDetay?i=${guid}`, baslik });
  }
  return [...ilanlar.values()];
}

const bbTemizle = (s: unknown) => metneCevir(String(s ?? "").replace(/\[\/?[a-z*]+(?:=[^\]]*)?\]/gi, " "));

async function kkIste(yol: string, guid: string): Promise<unknown> {
  const r = await getir(`${kariyerKapisi.api}${yol}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ilanGuid: guid }),
  });
  const t = await r.text();
  try {
    return t ? JSON.parse(t) : null;
  } catch {
    throw new Error("beklenmeyen yanıt (JSON değil)");
  }
}

const kk: Kaynak = {
  ad: "Kariyer Kapısı",
  async listele() {
    const xml = await (await getir(kariyerKapisi.rss)).text();
    if (!/<(rss|channel)\b/i.test(xml)) throw new Error("RSS yayını beklenen biçimde değil");
    return rssOku(xml);
  },
  async oku(ilan) {
    const guid = ilan.id.slice(3);
    const ana = (await kkIste("/ilan/GetIlanPreviewPublic", guid)) as Record<string, unknown> | null;
    const altlar = (await kkIste("/altilan/GetAltIlanInfoByIlanIdPublic", guid)) as Record<string, unknown>[] | null;
    const parcalar = [bbTemizle(ana?.ilanMetni)];
    for (const a of Array.isArray(altlar) ? altlar : []) {
      const iller = Array.isArray(a.kontenjanList) ? (a.kontenjanList as { il?: string }[]).map((k) => k?.il).filter(Boolean).join(", ") : "";
      parcalar.push([a.ilanBaslik, a.unvan, iller].filter(Boolean).join(" "), bbTemizle(a.ilanMetni));
    }
    const metin = parcalar.filter(Boolean).join(". ");
    if (metin.length < 200) return null; // yalnızca dış bağlantı ya da ek dosya
    // Metin var ama hiç öğrenim ya da puan türü şartı yoksa şartlar ektedir: eleme, kullanıcıya göster
    if (!/\bp ?-?(3|93|94)\b|kpssp|lisans|\blise\b|ortaogretim|fakulte|ilkogretim|ilkokul/.test(sadelestir(metin))) return null;
    const bitis = String(ana?.bitTarih ?? "").match(/^(20\d\d)-(\d\d)-(\d\d)/);
    return (bitis ? `Son başvuru tarihi ${bitis[3]}.${bitis[2]}.${bitis[1]}. ` : "") + metin;
  },
};

export const kaynaklar: Kaynak[] = [memurlar, kk];
