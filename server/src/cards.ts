/**
 * Kadran kartlari: iki zit kavram.
 * left  = 0 ucundaki kavram
 * right = 100 ucundaki kavram
 */
export interface Card {
  left: string;
  right: string;
}

export const CARDS: Card[] = [
  { left: 'En Kötü Hediye', right: 'En İyi Hediye' },
  { left: 'Abartılı', right: 'Sade' },
  { left: 'Gereksiz', right: 'Hayat Kurtarır' },
  { left: 'Sağlıksız', right: 'Sağlıklı' },
  { left: 'Ucuz', right: 'Pahalı' },
  { left: 'Korkunç', right: 'Sevimli' },
  { left: 'Sıkıcı', right: 'Heyecan Verici' },
  { left: 'Yasal', right: 'Yasa Dışı' },
  { left: 'Geçici Heves', right: 'Klasik' },
  { left: 'Yenilir', right: 'Yenmez' },
  { left: 'Küçük Suç', right: 'Büyük Suç' },
  { left: 'Yer Altı', right: 'Ana Akım' },
  { left: 'İhtiyaç', right: 'Lüks' },
  { left: 'Zayıf Süper Güç', right: 'Güçlü Süper Güç' },
  { left: 'Utanç Verici', right: 'Gurur Verici' },
  { left: 'Soğuk', right: 'Sıcak' },
  { left: 'Modası Geçmiş', right: 'Modern' },
  { left: 'Riskli', right: 'Güvenli' },
];

export function randomCard(exclude?: Card): Card {
  if (CARDS.length <= 1) return CARDS[0];
  let card: Card;
  do {
    card = CARDS[Math.floor(Math.random() * CARDS.length)];
  } while (exclude && card === exclude);
  return card;
}
