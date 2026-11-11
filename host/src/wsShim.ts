/**
 * colyseus.js React Native uyumu icin WebSocket shim.
 *
 * colyseus.js'in WebSocketTransport'u once
 *   new WebSocket(url, { headers, protocols })
 * dener; tarayicida bunun hata firlatip catch'e dusmesini bekler. Ancak RN'in
 * WebSocket'i ikinci argumana obje verilince hata firlatmaz, bozuk bir baglanti
 * kurup "error" verir. Bu shim, ikinci argumanin bir opsiyon objesi olmasi
 * durumunda yalnizca `protocols` alanini gecirir (RN header'lari desteklemez).
 *
 * ONEMLI: Bu dosya colyseus.js import edilmeden ONCE calismalidir
 * (index.js'in en ustunde import ediliyor).
 */
const RealWebSocket: any = (global as any).WebSocket;

if (RealWebSocket && !(global as any).__frekansWsShim) {
  function PatchedWebSocket(
    this: any,
    url: string,
    protocolsOrOptions?: any,
    options?: any,
  ) {
    if (
      protocolsOrOptions &&
      typeof protocolsOrOptions === 'object' &&
      !Array.isArray(protocolsOrOptions)
    ) {
      // colyseus'un { headers, protocols } objesi → sadece protocols kullan
      return new RealWebSocket(url, protocolsOrOptions.protocols);
    }
    return new RealWebSocket(url, protocolsOrOptions, options);
  }

  // Statik sabitleri ve prototipi koru
  PatchedWebSocket.prototype = RealWebSocket.prototype;
  PatchedWebSocket.CONNECTING = RealWebSocket.CONNECTING;
  PatchedWebSocket.OPEN = RealWebSocket.OPEN;
  PatchedWebSocket.CLOSING = RealWebSocket.CLOSING;
  PatchedWebSocket.CLOSED = RealWebSocket.CLOSED;

  (global as any).WebSocket = PatchedWebSocket;
  (global as any).__frekansWsShim = true;
}

export {};
