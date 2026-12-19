// Trade Life online rooms: peer-to-peer connections between the Game Master's
// screen (the host, which runs the rules engine) and each player's device.
// Uses PeerJS (loaded in index.html) and its free public broker to introduce
// devices to each other; game data then flows directly between devices.

const PREFIX = 'tradelife-room-';
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export const netAvailable = () => typeof window.Peer === 'function';

export function makeCode() {
  let c = '';
  for (let i = 0; i < 5; i++) c += LETTERS[Math.floor(Math.random() * LETTERS.length)];
  return c;
}

export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);

// Optional broker override for testing: ?peer=host:port
function peerOptions() {
  const m = /[?&]peer=([^&#]+)/.exec(location.search);
  if (!m) return { debug: 0 };
  const [host, port] = decodeURIComponent(m[1]).split(':');
  return { host, port: Number(port) || 9000, path: '/', secure: false, debug: 0 };
}

export class Host {
  constructor(code, { onMessage, onStatus }) {
    this.code = code;
    this.conns = new Set();
    this.onMessage = onMessage;
    this.onStatus = onStatus;
    this.open();
  }
  open() {
    this.peer = new window.Peer(PREFIX + this.code, peerOptions());
    this.peer.on('open', () => this.onStatus('open'));
    this.peer.on('connection', (c) => {
      c.on('open', () => { this.conns.add(c); this.onStatus('player'); });
      c.on('data', (d) => this.onMessage(c, d));
      c.on('close', () => { this.conns.delete(c); this.onStatus('closed', c); });
      c.on('error', () => { this.conns.delete(c); });
    });
    this.peer.on('disconnected', () => { this.onStatus('reconnecting'); try { this.peer.reconnect(); } catch (e) { /* retried below */ } });
    this.peer.on('error', (e) => {
      // The room id can stay reserved for a few seconds after a page reload.
      if (e.type === 'unavailable-id') { this.onStatus('waiting-id'); setTimeout(() => { this.peer.destroy(); this.open(); }, 4000); }
      else if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') { this.onStatus('offline'); setTimeout(() => { this.peer.destroy(); this.open(); }, 5000); }
      else this.onStatus('error:' + e.type);
    });
  }
  send(c, msg) { try { if (c.open) c.send(msg); } catch (e) { /* ignore a closing connection */ } }
  broadcast(msg) { for (const c of this.conns) this.send(c, msg); }
  close() { try { this.peer.destroy(); } catch (e) { /* already closed */ } }
}

export class Client {
  constructor(code, { onMessage, onStatus, onOpen }) {
    this.code = code;
    this.onMessage = onMessage;
    this.onStatus = onStatus;
    this.onOpen = onOpen;
    this.closed = false;
    this.peer = new window.Peer(peerOptions());
    this.peer.on('open', () => this.connect());
    this.peer.on('disconnected', () => { if (!this.closed) try { this.peer.reconnect(); } catch (e) { /* ignore */ } });
    this.peer.on('error', (e) => {
      if (e.type === 'peer-unavailable') { this.onStatus('no-room'); this.retry(4000); }
      else { this.onStatus('offline'); this.retry(5000); }
    });
  }
  connect() {
    if (this.closed) return;
    this.onStatus('connecting');
    const c = this.peer.connect(PREFIX + this.code, { reliable: true });
    this.conn = c;
    c.on('open', () => { this.onStatus('connected'); this.onOpen(); });
    c.on('data', (d) => this.onMessage(d));
    c.on('close', () => { if (!this.closed) { this.onStatus('lost'); this.retry(2500); } });
  }
  retry(ms) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { if (this.closed) return; if (this.peer.disconnected) { try { this.peer.reconnect(); } catch (e) { /* ignore */ } } else this.connect(); }, ms);
  }
  send(msg) { try { if (this.conn && this.conn.open) this.conn.send(msg); } catch (e) { /* ignore */ } }
  close() { this.closed = true; clearTimeout(this.timer); try { this.peer.destroy(); } catch (e) { /* ignore */ } }
}
