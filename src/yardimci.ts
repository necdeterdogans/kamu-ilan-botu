/** "0555 111 22 33", "+90 555..." gibi yazımları +905... biçimine çevirir. Geçersizse null. */
export function telefonDuzelt(s: string): string | null {
  const t = s.replace(/[^\d+]/g, "");
  const tr = t.replace(/^(\+90|0090|90)?0?(?=5\d{9}$)/, "");
  if (/^5\d{9}$/.test(tr)) return `+90${tr}`;
  return /^\+(?!90)[1-9]\d{8,14}$/.test(t) ? t : null;
}

export async function chatIdBul(token: string): Promise<string | null> {
  let r: Response;
  try {
    r = await fetch(`${process.env.TELEGRAM_URL ?? "https://api.telegram.org"}/bot${token}/getUpdates`, { signal: AbortSignal.timeout(30_000) });
  } catch {
    throw new Error("Telegram'a ulaşılamadı."); // URL'de token var, loga yazma
  }
  if (!r.ok) throw new Error(`Telegram token'ı kabul etmedi (HTTP ${r.status}).`);
  const { result } = (await r.json()) as { result: { message?: { chat: { id: number; type: string } } }[] };
  const ozel = result.map((u) => u.message?.chat).filter((c) => c?.type === "private").at(-1);
  return ozel ? String(ozel.id) : null;
}

const psTirnak = (s: string) => `'${s.replace(/['‘’‚‛]/g, "$&$&")}'`;

export function windowsKomutu(gorev: string, node: string, klasor: string, saat: string): string {
  return [
    "$ErrorActionPreference = 'Stop'",
    "$ProgressPreference = 'SilentlyContinue'",
    `$a = New-ScheduledTaskAction -Execute ${psTirnak(node)} -Argument '--experimental-strip-types --disable-warning=ExperimentalWarning src/main.ts' -WorkingDirectory ${psTirnak(klasor)}`,
    `$t = New-ScheduledTaskTrigger -Daily -At ${psTirnak(saat)}`,
    "$s = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 30)",
    `Register-ScheduledTask -TaskName ${psTirnak(gorev)} -Action $a -Trigger $t -Settings $s -Force | Out-Null`,
  ].join("\n");
}

/** Herkes siteye aynı dakikada yüklenmesin diye 08.30-10.29 arasında rastgele bir saat. */
export function rastgeleSaat(r = Math.random()): string {
  const dk = 8 * 60 + 30 + Math.floor(r * 120);
  return `${String(Math.floor(dk / 60)).padStart(2, "0")}:${String(dk % 60).padStart(2, "0")}`;
}
