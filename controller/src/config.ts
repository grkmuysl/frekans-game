/**
 * Colyseus sunucu adresi.
 *
 * Kumanda hangi adresten aciliyorsa sunucu da orada varsayilir:
 * - Bilgisayarda localhost:5173 → ws://localhost:2567
 * - Telefonda 192.168.1.20:5173 → ws://192.168.1.20:2567
 *
 * Gerekirse .env ile VITE_SERVER_URL vererek override edilebilir.
 */
export const SERVER_URL =
  import.meta.env.VITE_SERVER_URL ||
  `ws://${window.location.hostname}:2567`;
