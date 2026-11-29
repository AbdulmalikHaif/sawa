/* اتصال اللاعبين أونلاين عبر PeerJS (اتصال مباشر بين الجهازين، بدون سيرفر خاص فيك)
   المضيف = اللي ينشئ الغرفة، وهو اللي يمسك حالة اللعبة. */
window.Net = (() => {
  const PREFIX = "sawa-game-";
  // للتجربة مع سيرفر PeerJS محلي: ?peerhost=localhost&peerport=9000
  const opts = () => {
    const q = new URLSearchParams(location.search), h = q.get("peerhost");
    return h ? { host: h, port: +(q.get("peerport") || 9000), path: "/", secure: false } : {};
  };

  function host(code, ev) {
    const peer = new Peer(PREFIX + code, opts());
    let conn = null;
    peer.on("open", () => ev.onOpen && ev.onOpen());
    peer.on("connection", c => {
      if (conn && conn.open) { // الغرفة فيها اثنين
        c.on("open", () => { c.send({ t: "full" }); setTimeout(() => c.close(), 400); });
        return;
      }
      conn = c;
      c.on("open", () => ev.onJoin && ev.onJoin());
      c.on("data", m => ev.onMsg && ev.onMsg(m));
      c.on("close", () => { if (conn === c) { conn = null; ev.onLeave && ev.onLeave(); } });
    });
    peer.on("disconnected", () => { try { peer.reconnect(); } catch (e) {} });
    peer.on("error", e => ev.onError && ev.onError(e.type || String(e)));
    return { send: m => { if (conn && conn.open) conn.send(m); }, close: () => peer.destroy() };
  }

  function join(code, ev) {
    const peer = new Peer(undefined, opts());
    let conn = null;
    peer.on("open", () => {
      conn = peer.connect(PREFIX + code, { reliable: true });
      conn.on("open", () => ev.onOpen && ev.onOpen());
      conn.on("data", m => ev.onMsg && ev.onMsg(m));
      conn.on("close", () => ev.onLeave && ev.onLeave());
    });
    peer.on("error", e => ev.onError && ev.onError(e.type || String(e)));
    return { send: m => { if (conn && conn.open) conn.send(m); }, close: () => peer.destroy() };
  }

  return { host, join };
})();
