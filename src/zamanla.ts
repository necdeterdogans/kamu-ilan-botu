import { spawnSync } from "node:child_process";
import { KOK } from "./ayarlar.ts";
import { rastgeleSaat, windowsKomutu } from "./yardimci.ts";

const GOREV = "Kamu ilan botu";
const kaldir = process.argv.includes("--kaldir");
const saat = process.argv.find((a) => /^([01]\d|2[0-3]):[0-5]\d$/.test(a)) ?? rastgeleSaat();
const klasor = KOK.replace(/[\\/]$/, "");

if (process.platform === "win32") {
  const komut = kaldir ? `Unregister-ScheduledTask -TaskName '${GOREV}' -Confirm:$false -ErrorAction Stop` : windowsKomutu(GOREV, process.execPath, klasor, saat);
  // EncodedCommand: klasör adındaki Türkçe karakterler bozulmasın
  const r = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(komut, "utf16le").toString("base64")], { stdio: "inherit" });
  if (r.status !== 0) {
    console.error("HATA: Windows görevi değiştirilemedi. Üstteki mesaja bak.");
    process.exitCode = 1;
  } else console.log(kaldir ? "Günlük görev kaldırıldı." : `Bot her gün ${saat}'de çalışacak. Bilgisayar kapalıysa sonraki açılışta çalışır.`);
} else if (kaldir) {
  console.log('"crontab -e" ile açıp bota ait satırı sil.');
} else {
  const [s, d] = saat.split(":").map(Number);
  const q = (x: string) => `'${x.replace(/'/g, `'\\''`)}'`;
  console.log(`"crontab -e" ile açıp şu satırı ekle:\n\n${d} ${s} * * * cd ${q(klasor)} && ${q(process.execPath)} --experimental-strip-types src/main.ts`);
}
