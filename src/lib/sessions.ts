// Status sesji giełdowych liczony z czasu lokalnego giełdy (Intl, bez bibliotek).
// UWAGA: święta giełdowe NIE są uwzględnione — w dniu wolnym status może być „otwarta” błędnie.
export interface SessionDef {
  id: string;
  name: string;
  tz: string;
  /** Okna sesji w minutach od północy czasu lokalnego. */
  windows: [number, number][];
}

const hm = (h: number, m = 0) => h * 60 + m;

export const SESSIONS: SessionDef[] = [
  { id: 'US', name: 'NYSE / Nasdaq', tz: 'America/New_York', windows: [[hm(9, 30), hm(16)]] },
  { id: 'EU', name: 'Xetra (DAX)', tz: 'Europe/Berlin', windows: [[hm(9), hm(17, 30)]] },
  { id: 'PL', name: 'GPW (Warszawa)', tz: 'Europe/Warsaw', windows: [[hm(9), hm(17)]] },
  { id: 'JP', name: 'Tokio (TSE)', tz: 'Asia/Tokyo', windows: [[hm(9), hm(11, 30)], [hm(12, 30), hm(15, 30)]] },
  { id: 'HK', name: 'Hongkong (HKEX)', tz: 'Asia/Hong_Kong', windows: [[hm(9, 30), hm(12)], [hm(13), hm(16)]] },
];

export interface SessionStatus {
  id: string;
  name: string;
  status: 'otwarta' | 'zamknięta' | 'przerwa';
  localTime: string;
  note: string;
}

function localParts(tz: string, now: number) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(now));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const wd = get('weekday');
  let h = Number(get('hour'));
  if (h === 24) h = 0;
  return { weekend: wd === 'Sat' || wd === 'Sun', minutes: h * 60 + Number(get('minute')), label: `${String(h).padStart(2, '0')}:${get('minute')}`, wd };
}

export function sessionStatus(now = Date.now(), defs = SESSIONS): SessionStatus[] {
  return defs.map((d) => {
    const p = localParts(d.tz, now);
    let status: SessionStatus['status'] = 'zamknięta';
    let note = p.weekend ? 'weekend' : 'poza godzinami sesji';
    if (!p.weekend) {
      const inWin = d.windows.find(([a, b]) => p.minutes >= a && p.minutes < b);
      if (inWin) { status = 'otwarta'; note = `do ${String(Math.floor(inWin[1] / 60)).padStart(2, '0')}:${String(inWin[1] % 60).padStart(2, '0')} czasu lokalnego`; }
      else if (d.windows.length > 1 && p.minutes >= d.windows[0][1] && p.minutes < d.windows[1][0]) { status = 'przerwa'; note = 'przerwa w sesji'; }
    }
    return { id: d.id, name: d.name, status, localTime: p.label, note };
  });
}
