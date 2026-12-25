import "server-only"
import { open, type FileHandle } from "node:fs/promises"
import { isIP } from "node:net"

/**
 * Looks up addresses in a MaxMind DB file (.mmdb, https://maxmind.github.io/MaxMind-DB/).
 * It reads the few bytes it needs from disk: the city database is over 100 MB,
 * too much to hold in memory next to the site on a small server.
 */
type Value = string | number | bigint | boolean | Buffer | null | Value[] | { [key: string]: Value }

const MARKER = Buffer.from("\xab\xcd\xefMaxMind.com", "latin1")
const CHUNK = 4096

/** Numeric bytes of an address: 4 for IPv4 (also when mapped into IPv6), 16 for IPv6. */
export function addressBytes(ip: string): number[] | null {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)
  if (mapped) ip = mapped[1]!
  const kind = isIP(ip)
  if (kind === 4) return ip.split(".").map(Number)
  if (kind !== 6 || ip.includes(".") || ip.includes("%")) return null
  const [head = "", tail] = ip.split("::")
  const groups = (s: string) => (s ? s.split(":").map((g) => parseInt(g, 16)) : [])
  const a = groups(head)
  const b = tail === undefined ? [] : groups(tail)
  const all = [...a, ...Array<number>(8 - a.length - b.length).fill(0), ...b]
  return all.flatMap((g) => [g >> 8, g & 255])
}

export class Mmdb {
  private constructor(
    private file: FileHandle,
    private nodes: number,
    private recordBits: number,
    private ipVersion: number,
  ) {}

  static async open(path: string): Promise<Mmdb> {
    const file = await open(path)
    try {
      const { size } = await file.stat()
      const start = Math.max(0, size - 128 * 1024)
      const tail = Buffer.alloc(size - start)
      await file.read(tail, 0, tail.length, start)
      const at = tail.lastIndexOf(MARKER)
      if (at < 0) throw new Error("Not a MaxMind DB file")
      const reader = new Mmdb(file, 0, 0, 0)
      const meta = (await reader.decode(start + at + MARKER.length, start + at + MARKER.length)).value as Record<string, number>
      reader.nodes = meta.node_count!
      reader.recordBits = meta.record_size!
      reader.ipVersion = meta.ip_version!
      if (!reader.nodes || ![24, 28, 32].includes(reader.recordBits)) throw new Error("Unsupported MaxMind DB file")
      return reader
    } catch (e) {
      await file.close()
      throw e
    }
  }

  close = () => this.file.close()

  async lookup(ip: string): Promise<Value> {
    let bytes = addressBytes(ip)
    if (!bytes) return null
    if (bytes.length === 16 && this.ipVersion === 4) return null
    if (bytes.length === 4 && this.ipVersion === 6) bytes = [...Array<number>(12).fill(0), ...bytes]

    const nodeSize = this.recordBits / 4
    let node = 0
    for (let i = 0; i < bytes.length * 8 && node < this.nodes; i++) {
      const right = (bytes[i >> 3]! >> (7 - (i & 7))) & 1
      const n = await this.read(node * nodeSize, nodeSize)
      if (this.recordBits === 28)
        node = right ? ((n[3]! & 15) << 24) | n.readUIntBE(4, 3) : ((n[3]! >> 4) << 24) | n.readUIntBE(0, 3)
      else node = n.readUIntBE(right ? nodeSize / 2 : 0, nodeSize / 2)
    }
    if (node <= this.nodes) return null
    const data = this.nodes * nodeSize + 16
    return (await this.decode(data + node - this.nodes - 16, data)).value
  }

  private async read(position: number, length: number): Promise<Buffer> {
    const out = Buffer.alloc(length)
    const { bytesRead } = await this.file.read(out, 0, length, position)
    if (bytesRead < length) throw new Error("Unexpected end of MaxMind DB file")
    return out
  }

  /** Decodes the value at `at`; pointers count from `base`. */
  private async decode(at: number, base: number, depth = 0): Promise<{ value: Value; next: number }> {
    if (depth > 32) throw new Error("MaxMind DB data is nested too deeply")
    const control = (await this.read(at++, 1))[0]!
    let type = control >> 5
    if (type === 1) {
      const extra = (control >> 3) & 3
      const b = await this.read(at, extra + 1)
      const high = control & 7
      const target =
        extra === 0 ? (high << 8) + b[0]!
        : extra === 1 ? high * 65536 + b.readUInt16BE() + 2048
        : extra === 2 ? high * 16777216 + b.readUIntBE(0, 3) + 526336
        : b.readUInt32BE()
      return { value: (await this.decode(base + target, base, depth + 1)).value, next: at + extra + 1 }
    }
    if (type === 0) type = 7 + (await this.read(at++, 1))[0]!
    let size = control & 31
    if (size >= 29) {
      const n = size - 28
      size = (await this.read(at, n)).readUIntBE(0, n) + [29, 285, 65821][n - 1]!
      at += n
    }
    if (type === 7) {
      const value: { [key: string]: Value } = {}
      for (let i = 0; i < size; i++) {
        const key = await this.decode(at, base, depth + 1)
        const item = await this.decode(key.next, base, depth + 1)
        value[String(key.value)] = item.value
        at = item.next
      }
      return { value, next: at }
    }
    if (type === 11) {
      const value: Value[] = []
      for (let i = 0; i < size; i++) {
        const item = await this.decode(at, base, depth + 1)
        value.push(item.value)
        at = item.next
      }
      return { value, next: at }
    }
    if (type === 14) return { value: size > 0, next: at }
    if (size > CHUNK * 16) throw new Error("MaxMind DB value is too large")
    const raw = size ? await this.read(at, size) : Buffer.alloc(0)
    const next = at + size
    switch (type) {
      case 2: return { value: raw.toString("utf8"), next }
      case 3: return { value: raw.readDoubleBE(), next }
      case 4: return { value: raw, next }
      case 8: return { value: size ? Buffer.concat([Buffer.alloc(4 - size), raw]).readInt32BE() : 0, next }
      case 5: case 6: return { value: size ? raw.readUIntBE(0, size) : 0, next }
      case 9: case 10: return { value: size ? BigInt("0x" + raw.toString("hex")) : BigInt(0), next }
      case 15: return { value: raw.readFloatBE(), next }
      default: throw new Error(`Unknown MaxMind DB type ${type}`)
    }
  }
}
