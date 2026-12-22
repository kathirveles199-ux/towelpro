// The server's settings. They come from environment variables or from the settings file:
// TOWELPRO_CONFIG names it (at the factory: C:\TowelPro\config\.env); otherwise server/.env.
// The file is git-ignored and holds the database password. Nothing secret is written in code.
// Format: one KEY=VALUE per line; lines starting with # are notes. See server/.env.example.
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';

export function parseSettings(text) {
  const out = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf('=');
    if (i < 1) continue;
    let v = line.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    out[line.slice(0, i).trim()] = v;
  }
  return out;
}

const list = (v) => String(v ?? '').split(',').map((s) => s.trim()).filter(Boolean);

export function loadConfig(env = process.env) {
  const file = env.TOWELPRO_CONFIG ?? path.resolve('server/.env');
  const fromFile = fs.existsSync(file) ? parseSettings(fs.readFileSync(file, 'utf8')) : {};
  const get = (k, d) => env[k] ?? fromFile[k] ?? d;
  const cfg = {
    databaseUrl: get('DATABASE_URL'),
    host: get('HOST', '127.0.0.1'),            // Caddy is in front; the server itself listens on the PC only
    port: Number(get('PORT', 3000)),
    // Tailors and supervisors may sign in only from these addresses (the factory Wi-Fi). The admin also from VPN_NETWORKS.
    factoryNetworks: list(get('FACTORY_NETWORKS', '127.0.0.1/32,::1/128')),
    vpnNetworks: list(get('VPN_NETWORKS', '')),
    trustProxy: get('TRUST_PROXY', '127.0.0.1'), // the address Caddy forwards from, so the real phone address is seen
    secureCookies: get('SECURE_COOKIES', 'true') !== 'false',
    appDir: get('APP_DIR', path.resolve('dist')),
    sessionHours: Number(get('SESSION_HOURS', 16)), // a session not used for this long ends
  };
  if (!cfg.databaseUrl) throw new Error('DATABASE_URL is missing: add it to the settings file');
  return cfg;
}

// "192.168.1.0/24, 10.8.0.0/24" → a checker for an address.
export function networkChecker(cidrs) {
  const block = new net.BlockList();
  for (const c of cidrs) {
    const [addr, bits] = c.split('/');
    const type = net.isIPv6(addr) ? 'ipv6' : 'ipv4';
    block.addSubnet(addr, Number(bits ?? (type === 'ipv4' ? 32 : 128)), type);
  }
  return (ip) => {
    if (!ip) return false;
    const a = ip.startsWith('::ffff:') && net.isIPv4(ip.slice(7)) ? ip.slice(7) : ip; // IPv4 seen through IPv6
    return block.check(a, net.isIPv6(a) ? 'ipv6' : 'ipv4');
  };
}
