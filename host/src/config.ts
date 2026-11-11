import { Platform } from 'react-native';

/**
 * Colyseus sunucu ayarlari.
 *
 * DIKKAT: colyseus.js Client'a string URL verildiginde `new URL()` ile
 * ayristirir; RN'in yerlesik URL'i `ws://host:port` icin hostname'i BOS
 * dondurur. Bu yuzden Client'a asagidaki OBJE'yi veriyoruz (URL ayristirmasi
 * devre disi kalir).
 *
 * - Android emulator, ana makineye 10.0.2.2 uzerinden erisir.
 * - iOS simulator, localhost kullanabilir.
 * - Gercek cihazda test ederken hostname'i makinenin LAN IP'si yap
 *   (or. 192.168.1.20).
 */
export const SERVER = {
  hostname: Platform.OS === 'android' ? '10.0.2.2' : 'localhost',
  port: 2567,
  secure: false,
};

// Oyuncularin kumandadan girecegi web adresi (placeholder).
export const JOIN_URL = 'frekans.app';
