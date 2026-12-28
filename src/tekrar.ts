import { sadelestir } from "./filtre.ts";

export interface Gonderilen { baslik: string; son: string | null; zaman: string }

const kelimeler = (b: string) => new Set(sadelestir(b).split(/[^a-z0-9]+/).filter(Boolean));
const sayilar = (k: Set<string>) => [...k].filter((x) => /^\d{1,3}$/.test(x));
const GENEL = new Set(["sozlesmeli", "personel", "alacak", "alimi", "alim", "ilani", "adet", "kisi", "yapacak", "rektorlugu", "rektorlugunden", "bakanligindan", "baskanligindan", "ve", "memur", "isci"]);
const kurum = (k: Set<string>) => [...k].filter((x) => !/^\d+$/.test(x) && !GENEL.has(x)).map((x) => x.slice(0, 7));

/**
 * Aynı ilan iki sitede birden çıktı mı? Bilerek katı: kurum adı, son tarih ve kişi sayısı
 * birlikte tutmalı. Şüphede kalırsa ilan kaçırmaktansa iki kez bildirir.
 */
export function ayniIlan(a: Pick<Gonderilen, "baslik" | "son">, b: Pick<Gonderilen, "baslik" | "son">): boolean {
  if (!a.son || a.son !== b.son) return false;
  const [ka, kb] = [kelimeler(a.baslik), kelimeler(b.baslik)];
  if (!sayilar(ka).some((x) => kb.has(x))) return false;
  const [kisa, uzun] = [kurum(ka), kurum(kb)].sort((x, y) => x.length - y.length);
  return kisa.length >= 2 && kisa.every((x) => uzun.includes(x));
}
