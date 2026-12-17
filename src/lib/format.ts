export function fmtInt(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return Math.round(n).toLocaleString('tr-TR');
}

export function fmtPct(ratio: number | null | undefined, decimals = 2): string {
  if (ratio === null || ratio === undefined || Number.isNaN(ratio)) return '—';
  return `%${(ratio * 100).toLocaleString('tr-TR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function fmtPts(pts: number | null | undefined, showPlus = true): string {
  if (pts === null || pts === undefined || Number.isNaN(pts)) return '—';
  const sign = pts > 0 && showPlus ? '+' : '';
  return `${sign}${pts.toLocaleString('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} puan`;
}

export function fmtSignedInt(n: number): string {
  if (n > 0) return `+${n}`;
  return `${n}`;
}

export function normalizeTr(s: string): string {
  return s
    .toLocaleLowerCase('tr-TR')
    .replace(/â/g, 'a')
    .replace(/î/g, 'i')
    .replace(/û/g, 'u')
    .trim();
}

export const ALL_PARTY_DEFAULTS: Record<
  string,
  { fullName: string; color: string; slug: string; logo: string }
> = {
  CTP: { fullName: 'Cumhuriyetçi Türk Partisi', color: '#2E8B57', slug: 'ctp', logo: 'assets/logos/ctp.png' },
  UBP: { fullName: 'Ulusal Birlik Partisi', color: '#E67E22', slug: 'ubp', logo: 'assets/logos/ubp.png' },
  TDP: { fullName: 'Toplumcu Demokrasi Partisi', color: '#2563EB', slug: 'tdp', logo: 'assets/logos/tdp.png' },
  YDP: { fullName: 'Yeniden Doğuş Partisi', color: '#B91C1C', slug: 'ydp', logo: 'assets/logos/ydp.png' },
  DP: { fullName: 'Demokrat Parti', color: '#0891B2', slug: 'dp', logo: 'assets/logos/dp.png' },
  HP: { fullName: 'Halkın Partisi', color: '#7C3AED', slug: 'hp', logo: 'assets/logos/hp.png' },
  'TAM PARTİ': {
    fullName: 'Toplumsal Adalet ve Mücadele Partisi',
    color: '#D97706',
    slug: 'tam',
    logo: 'assets/logos/tam.png',
  },
  BY: { fullName: 'Bağımsızlık Yolu', color: '#BE185D', slug: 'by', logo: 'assets/logos/by.png' },
  BKP: { fullName: 'Birleşik Kıbrıs Partisi', color: '#C0392B', slug: 'bkp', logo: 'assets/logos/bkp.png' },
  'TKP-YG': {
    fullName: 'Toplumcu Kurtuluş Partisi Yeni Güçler',
    color: '#D35400',
    slug: 'tkp-yg',
    logo: 'assets/logos/tkp-yg.png',
  },
  TKP: { fullName: 'Toplumcu Kurtuluş Partisi', color: '#E11D48', slug: 'tkp', logo: 'assets/logos/tkp.png' },
  MDP: { fullName: 'Milliyetçi Demokrasi Partisi', color: '#1E3A8A', slug: 'mdp', logo: 'assets/logos/mdp.png' },
  ÖRP: { fullName: 'Özgürlük ve Reform Partisi', color: '#0F766E', slug: 'orp', logo: 'assets/logos/orp.png' },
  HİS: { fullName: 'Halk İçin Siyaset Partisi', color: '#9333EA', slug: 'his', logo: 'assets/logos/his.png' },
  BDH: { fullName: 'Barış ve Demokrasi Hareketi', color: '#0369A1', slug: 'bdh', logo: 'assets/logos/bdh.png' },
  MBP: { fullName: 'Milliyetçi Barış Partisi', color: '#991B1B', slug: 'mbp', logo: 'assets/logos/mbp.png' },
  ÇABP: { fullName: 'Çözüm ve Avrupa Birliği Partisi', color: '#4F46E5', slug: 'cabp', logo: 'assets/logos/cabp.png' },
  KAP: { fullName: 'Kıbrıs Adalet Partisi', color: '#475569', slug: 'kap', logo: 'assets/logos/kap.png' },
  YP: { fullName: 'Yeni Parti', color: '#0D9488', slug: 'yp', logo: 'assets/logos/yp.png' },
  MAP: { fullName: 'Milliyetçi Adalet Partisi', color: '#7F1D1D', slug: 'map', logo: 'assets/logos/map.png' },
  BAGIMSIZ: { fullName: 'Bağımsız Adaylar', color: '#64748B', slug: 'bagimsiz', logo: 'assets/logos/bagimsiz.png' },
};

export function partyDisplayLabel(code: string): string {
  if (code === 'BAGIMSIZ') return 'Bağımsız';
  return code;
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number | boolean | null | undefined)[][]): void {
  const esc = (v: string | number | boolean | null | undefined) => {
    const str = v === null || v === undefined ? '' : String(v);
    if (/[",\n\r;]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))];
  const bom = '\uFEFF';
  const blob = new Blob([bom + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
