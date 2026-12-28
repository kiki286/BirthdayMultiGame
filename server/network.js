// Which of this computer's network addresses players' phones can most likely
// reach. Wi-Fi and wired adapters come first. Adapters for virtual machines,
// containers, WSL, Hyper-V and VPNs come last, where their name, hardware
// address or network gives them away.

const VIRTUAL_NAME = /docker|podman|container|^br-|^veth|^virbr|^vbox|virtualbox|^vmnet|vmware|hyper-v|vethernet|wsl|^lxc|^lxd|^cni|^flannel|^cali|^kube|^tun|^tap|^utun|^ipsec|^ppp|^wg|wireguard|tailscale|zerotier|^zt|vpn|nordlynx|^bridge|^awdl|^llw|^anpi|bluetooth|virtual|pseudo|loopback/i;
const LAN_NAME = /^(wl|wi-?fi|wireless|en|eth)/i;
// Hardware address prefixes given to virtual adapters: Hyper-V and WSL,
// VMware, VirtualBox, Docker, QEMU and KVM, Parallels and Xen. VPN tunnels
// have no hardware address at all.
const VIRTUAL_MAC = /^(00:15:5d|00:50:56|00:0c:29|00:05:69|00:1c:14|08:00:27|0a:00:27|02:42:|52:54:00|00:1c:42|00:16:3e|00:00:00:00:00:00)/i;

function looksVirtual({ name, address, mac }) {
  const [a, b] = address.split('.').map(Number);
  const carrierGrade = a === 100 && b >= 64 && b < 128;
  return VIRTUAL_NAME.test(name) || VIRTUAL_MAC.test(mac ?? '') || carrierGrade;
}

function doubt(adapter) {
  const [a, b] = adapter.address.split('.').map(Number);
  let score = 0;
  // No network gave this adapter an address.
  if (a === 169 && b === 254) score += 8;
  if (adapter.virtual) score += 4;
  // Where Docker, WSL and Hyper-V put their networks by default.
  if (a === 172 && b >= 16 && b < 32) score += 1;
  if (!LAN_NAME.test(adapter.name)) score += 1;
  return score;
}

// `interfaces` is what os.networkInterfaces() returns. The result is every
// IPv4 address other devices could use, the likeliest first, each marked
// `virtual` when it looks like it belongs to a virtual or VPN adapter.
export function networkAddresses(interfaces) {
  return Object.entries(interfaces)
    .flatMap(([name, list]) => (list ?? [])
      .filter((i) => i.family === 'IPv4' && !i.internal)
      .map((i) => ({ name, address: i.address, mac: i.mac })))
    .map((adapter) => ({ ...adapter, virtual: looksVirtual(adapter) }))
    .sort((x, y) => doubt(x) - doubt(y))
    .map(({ address, virtual }) => ({ address, virtual }));
}

// The call-in address organisers set by hand, as players should type it. A
// leading http:// and anything after the address are dropped, and `port` is
// added when none is given. With `port` null, as on a host's public https
// address, no port is added.
export function chosenAddress(value, port) {
  const host = (value ?? '').trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').replace(/\/.*$/, '');
  if (!host) return null;
  return /:\d+$/.test(host) || port === null || port === 80 ? host : `${host}:${port}`;
}

// True when the program runs on Render, which sets RENDER on every service.
export const isHosted = (env) => Boolean(env.RENDER);

// Where the program tells people to go, from its environment, its port and
// os.networkInterfaces(): `base`, the address to print before /tv and
// /control; `join`, as createApp takes it; `others`, more addresses on this
// computer to try; and `virtual`, the chosen address when it looks like a
// virtual or VPN adapter phones may not reach.
//
// On Render everyone uses the service's public https address, with no port:
// Render passes it in as RENDER_EXTERNAL_URL. Elsewhere it is the address the
// organisers set, or else this computer's likeliest network address. The TV
// is given none when there is nothing better than the address it was opened
// at.
export function siteAddresses(env, port, interfaces) {
  if (isHosted(env)) {
    const host = chosenAddress(env.JOIN_ADDRESS || env.RENDER_EXTERNAL_URL, null);
    return {
      base: host ? `https://${host}` : null,
      join: host ? { address: `${host}`, chosen: true } : null,
      others: [],
      virtual: null,
    };
  }
  const addresses = networkAddresses(interfaces);
  const withPort = (address) => (port === 80 ? address : `${address}:${port}`);
  const chosen = chosenAddress(env.JOIN_ADDRESS, port);
  const reachable = chosen ?? (addresses.length ? withPort(addresses[0].address) : null);
  return {
    base: `http://${reachable ?? withPort('localhost')}`,
    join: reachable ? { address: `${reachable}`, chosen: Boolean(chosen) } : null,
    others: addresses.map((a) => withPort(a.address)).filter((address) => address !== reachable).map((address) => `http://${address}`),
    virtual: !chosen && addresses[0]?.virtual ? addresses[0].address : null,
  };
}
