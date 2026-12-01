import { base44 } from '@/api/base44Client';

export const LABEL_DEFAULTS = {
  // Etiqueta Visitante Crachá (40x25)
  visitor_badge_width: '40',
  visitor_badge_height: '25',
  visitor_badge_title: 'HMP - VISITANTE',
  visitor_badge_font_name: '9',
  visitor_badge_font_info: '6',

  // Etiqueta Visitante Grande (100x30)
  visitor_large_width: '100',
  visitor_large_height: '30',
  visitor_large_title: 'VISITANTE',
  visitor_large_font_title: '16',
  visitor_large_font_name: '9',
  visitor_large_font_info: '7',
  visitor_large_left_label: 'ETIQUETA',
  visitor_large_hospital: 'HMP',

  // Etiqueta Acompanhante (100x15)
  companion_width: '100',
  companion_height: '15',
  companion_font_name: '8',
  companion_font_info: '6',

  // Etiqueta Setor (100x30)
  sector_width: '100',
  sector_height: '30',
  sector_title: 'VISITANTE',
  sector_left_label: 'SETOR',
  sector_font_title: '16',
  sector_font_name: '10',
  sector_font_sector: '11',
  sector_hospital: 'HMP',
};

export function parseLabelSettings(settings) {
  const config = { ...LABEL_DEFAULTS };
  settings.forEach(s => {
    if (s.key.startsWith('lbl_')) {
      const k = s.key.replace('lbl_', '');
      config[k] = s.value;
    }
  });
  return config;
}

export async function loadLabelConfig() {
  const settings = await base44.entities.AdminSettings.list();
  return parseLabelSettings(settings);
}