// ─── টেলিগ্রাম-অনুপ্রাণিত ডিজাইন সিস্টেম ───

export interface Palette {
  dark: boolean;
  bg: string;
  card: string;
  card2: string;
  border: string;
  text: string;
  sub: string;
  accent: string;
  accent2: string;
  success: string;
  danger: string;
  warning: string;
  glass: string;
  inputBg: string;
  codeBg: string;
}

export const DARK: Palette = {
  dark: true,
  bg: '#0E1621',
  card: '#17212B',
  card2: '#1F2C39',
  border: '#233444',
  text: '#F5F7FA',
  sub: '#708499',
  accent: '#2AABEE',
  accent2: '#229ED9',
  success: '#31B545',
  danger: '#EF5350',
  warning: '#F5A623',
  glass: 'rgba(255,255,255,0.10)',
  inputBg: '#0B121B',
  codeBg: '#0A111A',
};

export const LIGHT: Palette = {
  dark: false,
  bg: '#EDF1F6',
  card: '#FFFFFF',
  card2: '#F2F6FA',
  border: '#DFE7EE',
  text: '#0F1E2B',
  sub: '#6E8296',
  accent: '#2AABEE',
  accent2: '#229ED9',
  success: '#2BA13E',
  danger: '#E53935',
  warning: '#EF9A00',
  glass: 'rgba(0,0,0,0.05)',
  inputBg: '#F1F5F9',
  codeBg: '#0E1621',
};

export const RADIUS = { sm: 10, md: 14, lg: 18, xl: 24 };

export const AVATAR_COLORS = ['#2AABEE', '#9C6ADE', '#E0568C', '#F5A623', '#31B545', '#26A69A', '#EF6C4D'];

export function shadow(dark: boolean) {
  return {
    shadowColor: '#000',
    shadowOpacity: dark ? 0.25 : 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  };
}
