/**
 * Composer nativo de pacotes `.jsdos` (formato v8 usado pelo dos.games).
 * Combina o arquivo `<slug>.zip` original do jogo com `.jsdos/dosbox.conf`,
 * `.jsdos/jsdos.json`, `.jsdos/keyboard.json` e `.jsdos/gamepad.json`
 * sem descomprimir os arquivos do jogo, preservando 100% o formato original.
 */

const ENTRY_CONF = '.jsdos/dosbox.conf';
const ENTRY_JSDOS = '.jsdos/jsdos.json';
const ENTRY_KEYBOARD = '.jsdos/keyboard.json';
const ENTRY_GAMEPAD = '.jsdos/gamepad.json';

const DEFAULT_JSDOS_JSON = JSON.stringify({
  layersConfig: {
    version: 2,
    layers: [{ grid: 'square', title: 'Default', controls: [] }],
  },
});

const DOSBOX_LEGACY_CPU_MAP: Record<string, string> = {
  '8086': '386_slow',
  '8086_prefetch': '386_prefetch',
  '80186': '386_slow',
  '80186_prefetch': '386_prefetch',
  '286': '386_slow',
  '286_prefetch': '386_prefetch',
  '486old': '486_slow',
  '486old_prefetch': '486_slow',
  '486': '486_slow',
  '486_prefetch': '486_slow',
  pentium: 'pentium_slow',
  pentium_mmx: 'pentium_slow',
  ppro_slow: 'pentium_slow',
  pentium_ii: 'pentium_slow',
  pentium_iii: 'pentium_slow',
  experimental: 'auto',
};

const CRC32_TABLE = (() => {
  const table = new Int32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let crc = -1;
  for (let i = 0; i < data.length; i++) {
    crc = CRC32_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return ~crc >>> 0;
}

interface ParsedZipEntry {
  name: string;
  isDirectory: boolean;
  raw: Uint8Array;
}

function parseZipCentralDirectory(bytes: Uint8Array): {
  entries: ParsedZipEntry[];
  cdOffset: number;
  cdSize: number;
} {
  if (bytes.length < 22) {
    throw new Error('Pacote ZIP inválido ou incompleto.');
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const minOffset = Math.max(0, bytes.length - 65577);
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Pacote ZIP inválido (EOCD não encontrado).');
  }

  let totalEntries = view.getUint16(eocdOffset + 10, true);
  let cdSize = view.getUint32(eocdOffset + 12, true);
  let cdOffset = view.getUint32(eocdOffset + 16, true);

  const zip64LocatorOffset = eocdOffset - 20;
  if (zip64LocatorOffset >= 0 && view.getUint32(zip64LocatorOffset, true) === 0x07064b50) {
    const zip64Offset = Number(view.getBigUint64(zip64LocatorOffset + 8, true));
    if (zip64Offset + 56 > bytes.length || view.getUint32(zip64Offset, true) !== 0x06064b50) {
      throw new Error('Cabeçalho ZIP64 corrompido.');
    }
    totalEntries = Number(view.getBigUint64(zip64Offset + 32, true));
    cdSize = Number(view.getBigUint64(zip64Offset + 40, true));
    cdOffset = Number(view.getBigUint64(zip64Offset + 48, true));
  }

  const utf8Decoder = new TextDecoder();
  const latin1Decoder = new TextDecoder('latin1');
  const entries: ParsedZipEntry[] = [];
  let cursor = cdOffset;
  const cdEnd = cdOffset + cdSize;

  for (let i = 0; i < totalEntries && cursor + 46 <= cdEnd; i++) {
    if (view.getUint32(cursor, true) !== 0x02014b50) {
      throw new Error(`Central Directory corrompido no byte ${cursor}.`);
    }
    const flags = view.getUint16(cursor + 8, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const nameBytes = bytes.subarray(cursor + 46, cursor + 46 + nameLen);
    const name = (flags & 0x0800 ? utf8Decoder : latin1Decoder).decode(nameBytes);
    const recordSize = 46 + nameLen + extraLen + commentLen;
    entries.push({
      name,
      isDirectory: name.endsWith('/'),
      raw: bytes.subarray(cursor, cursor + recordSize),
    });
    cursor += recordSize;
  }

  return { entries, cdOffset, cdSize };
}

function readStoredEntryText(bytes: Uint8Array, entries: ParsedZipEntry[], targetName: string): string | null {
  const entry = entries.find(e => e.name === targetName);
  if (!entry) return null;
  const cdView = new DataView(entry.raw.buffer, entry.raw.byteOffset, entry.raw.byteLength);
  const method = cdView.getUint16(10, true);
  const compSize = cdView.getUint32(20, true);
  const localOffset = cdView.getUint32(42, true);
  if (method !== 0 || compSize === 0xffffffff || localOffset === 0xffffffff) {
    return null;
  }
  const zipView = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (localOffset + 30 > bytes.length || zipView.getUint32(localOffset, true) !== 0x04034b50) {
    return null;
  }
  const lhNameLen = zipView.getUint16(localOffset + 26, true);
  const lhExtraLen = zipView.getUint16(localOffset + 28, true);
  const start = localOffset + 30 + lhNameLen + lhExtraLen;
  if (start + compSize > bytes.length) return null;
  return new TextDecoder().decode(bytes.subarray(start, start + compSize));
}

function normalizeLegacyCpuType(conf: string, backend: string): string {
  if (backend !== 'dosbox') return conf;
  return conf.replace(
    /^(\s*cputype\s*=\s*)([^\r\n#;]+)/gim,
    (full, prefix, rawVal) => {
      const mapped = DOSBOX_LEGACY_CPU_MAP[String(rawVal).trim().toLowerCase()];
      return mapped ? `${prefix}${mapped}` : full;
    }
  );
}

function mergeSockdriveConf(existingConf: string, sidecarConf: string): string {
  const existingLines = existingConf.split(/\r?\n/);
  const autoIdx = existingLines.findIndex(l => /^\s*\[autoexec\]\s*$/i.test(l));
  if (autoIdx < 0) return existingConf;

  const sidecarSections: string[] = [];
  let inAutoexec = false;
  for (const line of sidecarConf.split(/\r?\n/)) {
    const secMatch = /^\s*\[([^\]]+)\]\s*$/.exec(line);
    if (secMatch) {
      inAutoexec = secMatch[1].trim().toLowerCase() === 'autoexec';
    }
    if (!inAutoexec) {
      sidecarSections.push(line);
    }
  }

  const head = sidecarSections.join('\n').trimEnd();
  const autoexecBlock = existingLines.slice(autoIdx).join('\n').trimEnd();
  return `${head}\n${autoexecBlock}\n`;
}

export interface ComposeJsdosOptions {
  zipBytes: Uint8Array;
  dosboxConf: string;
  controls?: {
    keyboard?: unknown;
    gamepad?: unknown;
  } | null;
  backend?: string;
  sockdriveProxyPrefix?: string;
}

/**
 * Gera um Blob `.jsdos` padrão v8 a partir do `.zip` original + `dosbox.conf` + `controls.json`.
 */
export function composeJsdosBlob(options: ComposeJsdosOptions): Blob {
  const { zipBytes, dosboxConf, controls, backend = 'dosboxX', sockdriveProxyPrefix } = options;
  const parsed = parseZipCentralDirectory(zipBytes);
  const encoder = new TextEncoder();

  const existingConf = readStoredEntryText(zipBytes, parsed.entries, ENTRY_CONF);
  const isSockdriveConf = Boolean(existingConf && /sockdrive/i.test(existingConf));

  let finalConf =
    existingConf && isSockdriveConf
      ? mergeSockdriveConf(existingConf, dosboxConf)
      : dosboxConf;

  finalConf = normalizeLegacyCpuType(finalConf, backend);

  if (sockdriveProxyPrefix) {
    finalConf = finalConf.replace(/https:\/\/dos\.games\/sockdrive\//g, sockdriveProxyPrefix);
  }

  const replaceSet = new Set<string>([ENTRY_CONF]);
  const hasJsdosJson = parsed.entries.some(e => e.name === ENTRY_JSDOS);
  const hasKeyboard = Boolean(controls && controls.keyboard != null);
  const hasGamepad = Boolean(controls && controls.gamepad != null);

  if (hasKeyboard) replaceSet.add(ENTRY_KEYBOARD);
  if (hasGamepad) replaceSet.add(ENTRY_GAMEPAD);

  const keptEntries = parsed.entries.filter(e => !replaceSet.has(e.name));

  const newFiles: Array<{ name: string; data: Uint8Array }> = [
    { name: ENTRY_CONF, data: encoder.encode(finalConf) },
  ];
  if (!hasJsdosJson) {
    newFiles.push({ name: ENTRY_JSDOS, data: encoder.encode(DEFAULT_JSDOS_JSON) });
  }
  if (hasKeyboard) {
    newFiles.push({ name: ENTRY_KEYBOARD, data: encoder.encode(JSON.stringify(controls!.keyboard)) });
  }
  if (hasGamepad) {
    newFiles.push({ name: ENTRY_GAMEPAD, data: encoder.encode(JSON.stringify(controls!.gamepad)) });
  }

  // Garante diretórios pais explícitos (ex: .jsdos/)
  const existingDirs = new Set<string>();
  for (const e of keptEntries) {
    if (e.isDirectory) existingDirs.add(e.name);
  }
  const missingDirs = new Set<string>();
  const ensureParents = (path: string) => {
    const parts = path.split('/');
    parts.pop();
    let cur = '';
    for (const part of parts) {
      if (!part) continue;
      cur += `${part}/`;
      if (!existingDirs.has(cur)) {
        missingDirs.add(cur);
      }
    }
  };
  for (const e of keptEntries) {
    if (!e.isDirectory) ensureParents(e.name);
  }
  for (const f of newFiles) {
    ensureParents(f.name);
  }

  const sortedMissingDirs = Array.from(missingDirs).sort((a, b) => a.length - b.length);
  const emptyData = new Uint8Array(0);
  const appendedEntries: Array<{ name: string; data: Uint8Array }> = [
    ...sortedMissingDirs.map(name => ({ name, data: emptyData })),
    ...newFiles,
  ];

  // Reaproveita o bloco de dados locais do ZIP original até cdOffset (sem recomprimir!)
  const parts: BlobPart[] = [zipBytes.slice(0, parsed.cdOffset)];
  let offset = parsed.cdOffset;
  const appendedCd: Uint8Array<ArrayBuffer>[] = [];

  for (const item of appendedEntries) {
    if (offset > 0xfffffffe) {
      throw new Error('Bundle .jsdos excedeu o limite de 4 GB do formato ZIP padrão.');
    }
    const nameBytes = encoder.encode(item.name);
    const data = item.data;
    const sum = crc32(data);

    const lfh = new Uint8Array(30 + nameBytes.length);
    const lfhView = new DataView(lfh.buffer);
    lfhView.setUint32(0, 0x04034b50, true);
    lfhView.setUint16(4, 20, true);
    lfhView.setUint16(6, 0x0800, true); // UTF-8
    lfhView.setUint16(8, 0, true); // STORE
    lfhView.setUint32(14, sum, true);
    lfhView.setUint32(18, data.length, true);
    lfhView.setUint32(22, data.length, true);
    lfhView.setUint16(26, nameBytes.length, true);
    lfh.set(nameBytes, 30);

    const cdh = new Uint8Array(46 + nameBytes.length);
    const cdhView = new DataView(cdh.buffer);
    cdhView.setUint32(0, 0x02014b50, true);
    cdhView.setUint16(4, 20, true);
    cdhView.setUint16(6, 20, true);
    cdhView.setUint16(8, 0x0800, true); // UTF-8
    cdhView.setUint16(10, 0, true); // STORE
    cdhView.setUint32(16, sum, true);
    cdhView.setUint32(20, data.length, true);
    cdhView.setUint32(24, data.length, true);
    cdhView.setUint16(28, nameBytes.length, true);
    cdhView.setUint32(42, offset, true);
    cdh.set(nameBytes, 46);

    parts.push(lfh, data.slice());
    offset += lfh.length + data.length;
    appendedCd.push(cdh);
  }

  const newCdOffset = offset;
  let newCdSize = 0;
  for (const cdh of appendedCd) {
    parts.push(cdh);
    newCdSize += cdh.length;
  }
  for (const kept of keptEntries) {
    const rawCopy = kept.raw.slice();
    parts.push(rawCopy);
    newCdSize += rawCopy.length;
  }

  const totalCount = keptEntries.length + appendedCd.length;
  if (totalCount > 65534 || newCdOffset > 0xfffffffe || newCdSize > 0xfffffffe) {
    throw new Error('Bundle .jsdos excedeu os limites do formato ZIP padrão.');
  }

  const eocd = new Uint8Array(22);
  const eocdView = new DataView(eocd.buffer);
  eocdView.setUint32(0, 0x06054b50, true);
  eocdView.setUint16(8, totalCount, true);
  eocdView.setUint16(10, totalCount, true);
  eocdView.setUint32(12, newCdSize, true);
  eocdView.setUint32(16, newCdOffset, true);
  parts.push(eocd);

  return new Blob(parts, { type: 'application/zip' });
}

const SINGLE_FETCH_THRESHOLD_BYTES = 3 * 1024 * 1024; // 3 MB (abaixo do limite de 4.5 MB da Vercel)
const RANGE_CHUNK_SIZE = 2560 * 1024; // 2.5 MB por fatia

export interface ZipDownloadProgress {
  loadedBytes: number;
  totalBytes: number;
  percent: number;
}

/**
 * Baixa o pacote `.zip` de forma compatível com o limite de payload da Vercel (4.5 MB):
 * arquivos menores vêm em 1 requisição; arquivos maiores são baixados em fatias de 2.5 MB via Range.
 */
export async function downloadDosZipWithChunkFallback(
  zipEndpoint: string,
  expectedSizeBytes: number | null,
  onProgress?: (progress: ZipDownloadProgress) => void,
  signal?: AbortSignal
): Promise<Uint8Array> {
  const inlineUrl = zipEndpoint.includes('?') ? `${zipEndpoint}&inline=1` : `${zipEndpoint}?inline=1`;

  if (expectedSizeBytes && expectedSizeBytes > SINGLE_FETCH_THRESHOLD_BYTES) {
    return downloadInRangeChunks(inlineUrl, expectedSizeBytes, onProgress, signal);
  }

  const res = await fetch(inlineUrl, { signal });
  if (res.ok) {
    const contentLength = Number(res.headers.get('content-length') || expectedSizeBytes || 0);
    if (res.body && onProgress) {
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let loaded = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          loaded += value.byteLength;
          onProgress({
            loadedBytes: loaded,
            totalBytes: contentLength,
            percent: contentLength > 0 ? Math.min(99, Math.round((loaded / contentLength) * 100)) : 0,
          });
        }
      }
      const out = new Uint8Array(loaded);
      let cursor = 0;
      for (const chunk of chunks) {
        out.set(chunk, cursor);
        cursor += chunk.byteLength;
      }
      onProgress({ loadedBytes: loaded, totalBytes: loaded, percent: 100 });
      return out;
    }
    const buf = new Uint8Array(await res.arrayBuffer());
    onProgress?.({ loadedBytes: buf.byteLength, totalBytes: buf.byteLength, percent: 100 });
    return buf;
  }

  // Fallback automático caso a função serverless rejeite tamanho > 4.5 MB (ex: 413/500)
  if (res.status === 413 || res.status === 500 || res.status === 502) {
    const headRes = await fetch(inlineUrl, { method: 'HEAD', signal }).catch(() => null);
    const totalFromHead = Number(headRes?.headers.get('content-length') || expectedSizeBytes || 0);
    if (totalFromHead > 0) {
      return downloadInRangeChunks(inlineUrl, totalFromHead, onProgress, signal);
    }
  }

  throw new Error(`Não foi possível baixar os arquivos deste jogo MS-DOS (HTTP ${res.status}).`);
}

async function downloadInRangeChunks(
  baseUrl: string,
  totalBytes: number,
  onProgress?: (progress: ZipDownloadProgress) => void,
  signal?: AbortSignal
): Promise<Uint8Array> {
  const ranges: Array<{ index: number; start: number; end: number }> = [];
  for (let start = 0, index = 0; start < totalBytes; start += RANGE_CHUNK_SIZE, index++) {
    const end = Math.min(totalBytes - 1, start + RANGE_CHUNK_SIZE - 1);
    ranges.push({ index, start, end });
  }

  const output = new Uint8Array(totalBytes);
  let loadedBytes = 0;
  let nextIdx = 0;
  const concurrency = Math.min(3, ranges.length);

  const worker = async () => {
    while (nextIdx < ranges.length) {
      const current = ranges[nextIdx++];
      const chunkUrl = `${baseUrl}&start=${current.start}&end=${current.end}`;
      const res = await fetch(chunkUrl, { signal });
      if (!res.ok) {
        throw new Error(`Falha ao baixar parte do pacote MS-DOS (HTTP ${res.status}).`);
      }
      const chunkBytes = new Uint8Array(await res.arrayBuffer());
      output.set(chunkBytes, current.start);
      loadedBytes += chunkBytes.byteLength;
      onProgress?.({
        loadedBytes,
        totalBytes,
        percent: Math.min(100, Math.round((loadedBytes / totalBytes) * 100)),
      });
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return output;
}
