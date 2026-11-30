import type { EnvironmentId, EnvironmentInfo, MenuItem } from './types.js';

export const ENVIRONMENTS: Record<EnvironmentId, EnvironmentInfo> = {
  campfire: {
    id: 'campfire',
    emoji: '🔥',
    title: 'Gece Kamp Ateşi',
    description: 'Ateş başında dairesel sandalyeler, odun at ve sohbet et',
    mode: 'group',
  },
  cafe: {
    id: 'cafe',
    emoji: '☕',
    title: 'Kafe',
    description: 'Kitap rafları, taze kahve ve loş avize ışığı',
    mode: 'pair',
  },
  beach: {
    id: 'beach',
    emoji: '🌊',
    title: 'Sahilde Bank',
    description: 'Kız Kulesi manzarası, deniz meltemi ve martılar',
    mode: 'pair',
  },
  club: {
    id: 'club',
    emoji: '🪩',
    title: 'Gece Kulübü',
    description: 'Ortak dans pisti, 2 kişilik VIP masalar ve neon ışıklar',
    mode: 'group',
  },
};

export const MENUS: Record<EnvironmentId, MenuItem[]> = {
  campfire: [
    { id: 'marshmallow', emoji: '🍡', name: 'Közde Marshmallow', canTreat: false, heatable: true },
    { id: 'cay', emoji: '🍵', name: 'Tavşan Kanı Çay', canTreat: false, heatable: false },
    { id: 'cikolata', emoji: '🍫', name: 'Sıcak Çikolata', canTreat: false, heatable: false },
    { id: 'misir', emoji: '🌽', name: 'Közlenmiş Mısır', canTreat: false, heatable: true },
  ],
  cafe: [
    { id: 'latte', emoji: '☕', name: 'Sıcak Latte', canTreat: true },
    { id: 'turk_kahvesi', emoji: '🫖', name: 'Türk Kahvesi', canTreat: true },
    { id: 'san_sebastian', emoji: '🍰', name: 'San Sebastian', canTreat: true },
    { id: 'kruvasan', emoji: '🥐', name: 'Taze Kruvasan', canTreat: true },
  ],
  beach: [
    { id: 'simit_cay', emoji: '🥯', name: 'Çıtır Simit & Çay', canTreat: true },
    { id: 'limonata', emoji: '🍋', name: 'Naneli Limonata', canTreat: true },
    { id: 'dondurma', emoji: '🍦', name: 'Külah Dondurma', canTreat: true },
    { id: 'ince_cay', emoji: '🫖', name: 'İnce Belli Çay', canTreat: true },
  ],
  club: [
    { id: 'mojito', emoji: '🍹', name: 'Neon Mojito', canTreat: false },
    { id: 'kokteyl', emoji: '🍸', name: 'Orman Meyveli Kokteyl', canTreat: false },
    { id: 'enerji', emoji: '⚡', name: 'Dans Enerji İçeceği', canTreat: false },
    { id: 'nachos', emoji: '🌮', name: 'Çıtır Nachos Tabağı', canTreat: false },
  ],
};

export const MENU_TITLES: Record<EnvironmentId, string> = {
  campfire: '🔥 GECE KAMP ATEŞİ MENÜSÜ',
  cafe: '☕ KAFE MENÜSÜ',
  beach: '🌊 SAHİLDE BANK MENÜSÜ',
  club: '🪩 GECE KULÜBÜ MENÜSÜ',
};
