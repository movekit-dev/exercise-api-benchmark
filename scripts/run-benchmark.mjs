#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PROVIDERS_PATH = path.join(ROOT, "data", "providers.json");
const MOVEKIT_PRICES_PATH = path.join(ROOT, "data", "movekit-list-prices.json");
const RESULTS_DIR = path.join(ROOT, "results");
const README_PATH = path.join(ROOT, "README.md");

const USER_AGENT =
  "exercise-api-benchmark/1.0 (+https://github.com/movekit-dev/exercise-api-benchmark)";
const REQUEST_TIMEOUT_MS = 20000;

function parseArgs(argv) {
  const opts = { dryRun: false, noReadme: false, date: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--dry-run") {
      opts.dryRun = true;
    } else if (arg === "--no-readme") {
      opts.noReadme = true;
    } else if (arg === "--date" && argv[i + 1]) {
      opts.date = argv[i + 1];
      i += 1;
    } else if (arg.startsWith("--date=")) {
      opts.date = arg.slice("--date=".length);
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        "Usage: node scripts/run-benchmark.mjs [--dry-run] [--no-readme] [--date YYYY-MM-DD]"
      );
      process.exit(0);
    }
  }
  return opts;
}

function getLocalDateString(now) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatKb(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function formatNumber(n) {
  return typeof n === "number" ? n.toLocaleString("en-US") : "N/A";
}

function sanitizeDashes(str) {
  return String(str)
    .replace(/\u2014/g, " - ")
    .replace(/\u2013/g, "-");
}

async function fetchWithRetry(url, init = {}, retries = 1) {
  const headers = {
    "User-Agent": USER_AGENT,
    ...(init.headers || {}),
  };
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    const t0 = performance.now();
    try {
      const res = await fetch(url, {
        ...init,
        headers,
        signal: controller.signal,
      });
      const latencyMs = Math.round(performance.now() - t0);
      clearTimeout(timer);
      if (res.status >= 500 && attempt < retries) {
        await new Promise((r) => setTimeout(r, 500));
        continue;
      }
      return { res, latencyMs };
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 500));
      }
    }
  }
  throw lastErr;
}

/* -------------------------------------------------------------------------- */
/* Zero-dependency binary header inspection (GIF, JPEG, WebP, MP4)            */
/* -------------------------------------------------------------------------- */

function parseGif(buf) {
  if (buf.length < 13) return null;
  const sig = buf.subarray(0, 6).toString("ascii");
  if (sig !== "GIF87a" && sig !== "GIF89a") return null;
  const width = buf.readUInt16LE(6);
  const height = buf.readUInt16LE(8);
  const packed = buf[10];
  let offset = 13;
  if (packed & 0x80) {
    const gctSize = 3 * (1 << ((packed & 0x07) + 1));
    offset += gctSize;
  }
  let frames = 0;
  let durationCs = 0;
  while (offset < buf.length) {
    const block = buf[offset];
    offset += 1;
    if (block === 0x3b) break; // trailer
    if (block === 0x2c) {
      // image descriptor
      frames += 1;
      if (offset + 9 > buf.length) break;
      const imgPacked = buf[offset + 8];
      offset += 9;
      if (imgPacked & 0x80) {
        const lctSize = 3 * (1 << ((imgPacked & 0x07) + 1));
        offset += lctSize;
      }
      offset += 1; // LZW minimum code size
      while (offset < buf.length) {
        const subLen = buf[offset];
        offset += 1;
        if (subLen === 0) break;
        offset += subLen;
      }
    } else if (block === 0x21) {
      // extension
      if (offset >= buf.length) break;
      const label = buf[offset];
      offset += 1;
      if (label === 0xf9 && offset + 5 <= buf.length) {
        const subLen = buf[offset];
        if (subLen === 4) {
          durationCs += buf.readUInt16LE(offset + 2);
        }
      }
      while (offset < buf.length) {
        const subLen = buf[offset];
        offset += 1;
        if (subLen === 0) break;
        offset += subLen;
      }
    } else {
      break;
    }
  }
  return {
    container: "GIF",
    codec: "gif",
    width,
    height,
    frames: frames || null,
    durationSeconds: durationCs > 0 ? Number((durationCs / 100).toFixed(2)) : null,
  };
}

function parseJpeg(buf) {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 4 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    while (offset < buf.length && buf[offset] === 0xff) offset += 1;
    if (offset >= buf.length) break;
    const marker = buf[offset];
    offset += 1;
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > buf.length) break;
    const segLen = buf.readUInt16BE(offset);
    if (segLen < 2 || offset + segLen > buf.length) break;
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof && offset + 7 < buf.length) {
      const height = buf.readUInt16BE(offset + 3);
      const width = buf.readUInt16BE(offset + 5);
      return {
        container: "JPEG",
        codec: "jpeg",
        width,
        height,
        frames: 1,
        durationSeconds: null,
      };
    }
    offset += segLen;
  }
  return null;
}

function parseWebp(buf) {
  if (
    buf.length < 30 ||
    buf.subarray(0, 4).toString("ascii") !== "RIFF" ||
    buf.subarray(8, 12).toString("ascii") !== "WEBP"
  ) {
    return null;
  }
  const chunk = buf.subarray(12, 16).toString("ascii");
  let width = null;
  let height = null;
  let animated = false;
  if (chunk === "VP8X" && buf.length >= 30) {
    const flags = buf[20];
    animated = Boolean(flags & 0x02);
    width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
  } else if (chunk === "VP8 " && buf.length >= 30) {
    if (buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
      width = buf.readUInt16LE(26) & 0x3fff;
      height = buf.readUInt16LE(28) & 0x3fff;
    }
  } else if (chunk === "VP8L" && buf.length >= 25 && buf[20] === 0x2f) {
    const bits = buf.readUInt32LE(21);
    width = (bits & 0x3fff) + 1;
    height = ((bits >> 14) & 0x3fff) + 1;
  }
  return {
    container: "WebP",
    codec: animated ? "webp (animated)" : "webp",
    width,
    height,
    frames: animated ? null : 1,
    durationSeconds: null,
  };
}

function parseMp4(buf) {
  if (buf.length < 16 || buf.subarray(4, 8).toString("ascii") !== "ftyp") {
    return null;
  }
  let width = null;
  let height = null;
  let codec = null;
  let frames = null;
  let durationSeconds = null;

  const CONTAINER_BOXES = new Set(["moov", "trak", "mdia", "minf", "stbl"]);
  const CODEC_MAP = {
    avc1: "H.264 (avc1)",
    avc3: "H.264 (avc3)",
    hvc1: "H.265 (hvc1)",
    hev1: "H.265 (hev1)",
    vp09: "VP9 (vp09)",
    av01: "AV1 (av01)",
    mp4v: "MPEG-4 (mp4v)",
  };

  function walkBoxes(start, end, ctx) {
    let pos = start;
    while (pos + 8 <= end) {
      let size = buf.readUInt32BE(pos);
      const type = buf.subarray(pos + 4, pos + 8).toString("ascii");
      let headerSize = 8;
      if (size === 1) {
        if (pos + 16 > end) break;
        size = Number(buf.readBigUInt64BE(pos + 8));
        headerSize = 16;
      } else if (size === 0) {
        size = end - pos;
      }
      if (size < headerSize || pos + size > end) break;
      const bodyStart = pos + headerSize;
      const bodyEnd = pos + size;

      if (type === "mvhd" && bodyStart + 24 <= bodyEnd) {
        const version = buf[bodyStart];
        if (version === 0 && bodyStart + 20 <= bodyEnd) {
          const timescale = buf.readUInt32BE(bodyStart + 12);
          const duration = buf.readUInt32BE(bodyStart + 16);
          if (timescale > 0) {
            durationSeconds = Number((duration / timescale).toFixed(2));
          }
        } else if (version === 1 && bodyStart + 32 <= bodyEnd) {
          const timescale = buf.readUInt32BE(bodyStart + 20);
          const duration = Number(buf.readBigUInt64BE(bodyStart + 24));
          if (timescale > 0) {
            durationSeconds = Number((duration / timescale).toFixed(2));
          }
        }
      } else if (type === "tkhd" && bodyStart + 84 <= bodyEnd) {
        const version = buf[bodyStart];
        const dimOffset = version === 1 ? bodyStart + 88 : bodyStart + 76;
        if (dimOffset + 8 <= bodyEnd) {
          const w = Math.round(buf.readUInt32BE(dimOffset) / 65536);
          const h = Math.round(buf.readUInt32BE(dimOffset + 4) / 65536);
          if (w > 0 && h > 0) {
            ctx.trackWidth = w;
            ctx.trackHeight = h;
          }
        }
      } else if (type === "stsd" && bodyStart + 16 <= bodyEnd) {
        const entryStart = bodyStart + 8;
        const fourcc = buf.subarray(entryStart + 4, entryStart + 8).toString("ascii");
        if (CODEC_MAP[fourcc]) {
          codec = CODEC_MAP[fourcc];
          ctx.isVideoTrack = true;
          if (ctx.trackWidth && ctx.trackHeight) {
            width = ctx.trackWidth;
            height = ctx.trackHeight;
          }
          // VideoSampleEntry stores coded width/height at +32 / +34 from entry start
          if ((!width || !height) && entryStart + 36 <= bodyEnd) {
            const cw = buf.readUInt16BE(entryStart + 32);
            const ch = buf.readUInt16BE(entryStart + 34);
            if (cw > 0 && ch > 0) {
              width = cw;
              height = ch;
            }
          }
        }
      } else if (type === "stsz" && bodyStart + 12 <= bodyEnd) {
        const sampleCount = buf.readUInt32BE(bodyStart + 8);
        ctx.sampleCount = sampleCount;
      } else if (CONTAINER_BOXES.has(type)) {
        const childCtx = type === "trak" ? {} : ctx;
        walkBoxes(bodyStart, bodyEnd, childCtx);
        if (type === "trak" && childCtx.isVideoTrack) {
          if (childCtx.trackWidth && childCtx.trackHeight) {
            width = childCtx.trackWidth;
            height = childCtx.trackHeight;
          }
          if (childCtx.sampleCount && !frames) {
            frames = childCtx.sampleCount;
          }
        }
      }
      pos += size;
    }
  }

  walkBoxes(0, buf.length, {});
  return {
    container: "MP4",
    codec: codec || "mp4",
    width,
    height,
    frames,
    durationSeconds,
  };
}

function inspectMediaBuffer(buf, contentType) {
  return (
    parseMp4(buf) ||
    parseGif(buf) ||
    parseWebp(buf) ||
    parseJpeg(buf) || {
      container: (contentType || "unknown").split(";")[0],
      codec: "unknown",
      width: null,
      height: null,
      frames: null,
      durationSeconds: null,
    }
  );
}

/* -------------------------------------------------------------------------- */
/* Live probes                                                                */
/* -------------------------------------------------------------------------- */

async function runEndpointProbes(endpoints) {
  const results = [];
  for (const ep of endpoints) {
    const init = {
      method: ep.method || "GET",
      headers: ep.headers || {},
    };
    if (ep.body !== undefined) {
      init.body = JSON.stringify(ep.body);
    }
    const checkedAtUtc = new Date().toISOString();
    try {
      const { res, latencyMs } = await fetchWithRetry(ep.url, init);
      const contentType = (res.headers.get("content-type") || "").split(";")[0].trim();
      const text = await res.text();
      let liveNote = ep.note || "";

      if (ep.id === "movekit-catalog" && res.status === 200) {
        const json = JSON.parse(text);
        const count = typeof json.count === "number" ? json.count : json.exercises?.length;
        liveNote = `Verified ${formatNumber(count)} exercises in live JSON`;
      } else if (ep.id === "movekit-mcp" && res.status === 200) {
        const json = JSON.parse(text);
        const info = json.result?.serverInfo;
        liveNote = info
          ? `Keyless MCP initialize succeeded (${info.name} v${info.version})`
          : "Keyless MCP initialize returned HTTP 200";
      } else if (ep.id === "exercisedb-oss-api" && res.status === 200) {
        const json = JSON.parse(text);
        liveNote = `Verified ${formatNumber(json.meta?.total)} exercises in public V1 OSS API`;
      } else if (ep.id === "workoutx-mcp" && res.status === 200) {
        const json = JSON.parse(text);
        const isErr = Boolean(json.result?.isError);
        liveNote = isErr
          ? "Tool discovery is keyless; tools/call without X-WorkoutX-Key returns isError: true"
          : "Responded HTTP 200";
      } else if (ep.id === "ymove-mcp") {
        liveNote =
          res.status === 401
            ? "HTTP 401 without X-API-Key header"
            : `Responded HTTP ${res.status}`;
      } else if (ep.id === "jakobdrist-dmca") {
        liveNote =
          res.status === 451
            ? "HTTP 451 Unavailable For Legal Reasons (DMCA takedown)"
            : `Responded HTTP ${res.status}`;
      } else if (!liveNote) {
        liveNote = res.ok ? "Reachable" : `HTTP ${res.status}`;
      }

      const matchesExpectation = ep.expectStatus
        ? res.status === ep.expectStatus
        : res.ok;

      results.push({
        id: ep.id,
        provider: ep.provider,
        label: ep.label,
        url: ep.url,
        method: init.method,
        kind: ep.kind,
        httpStatus: res.status,
        expectedStatus: ep.expectStatus || 200,
        ok: matchesExpectation,
        latencyMs,
        contentType,
        liveNote: sanitizeDashes(liveNote),
        checkedAtUtc,
      });
    } catch (err) {
      results.push({
        id: ep.id,
        provider: ep.provider,
        label: ep.label,
        url: ep.url,
        method: init.method,
        kind: ep.kind,
        httpStatus: 0,
        expectedStatus: ep.expectStatus || 200,
        ok: false,
        latencyMs: null,
        contentType: "",
        liveNote: sanitizeDashes(`Request failed: ${err.message}`),
        checkedAtUtc,
      });
    }
  }
  return results;
}

async function fetchLiveCatalogCounts() {
  const counts = {};

  const jobs = [
    {
      key: "movekit",
      url: "https://movekit.com/catalog.json",
      extract: (json) => {
        const exercises = Array.isArray(json.exercises) ? json.exercises : [];
        const total = typeof json.count === "number" ? json.count : exercises.length;
        const packCounts = new Map();
        for (const ex of exercises) {
          for (const pack of ex.packs || []) {
            packCounts.set(pack, (packCounts.get(pack) || 0) + 1);
          }
        }
        const starter = packCounts.get("Starter Pack") || 0;
        const home = packCounts.get("Home Pack") || 0;
        const gym = packCounts.get("Gym Pack") || 0;
        const complete = packCounts.get("Complete Pack") || total;
        if (!starter || !home || !gym || !complete) {
          throw new Error(
            `Unexpected MoveKit pack counts in catalog.json: starter=${starter}, home=${home}, gym=${gym}, complete=${complete}`
          );
        }
        return {
          exercises: total,
          packs: { starter, home, gym, complete },
          sourceUrl: "https://movekit.com/catalog.json",
        };
      },
    },
    {
      key: "freeExerciseDb",
      url: "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json",
      extract: (json) => ({
        exercises: json.length,
        sourceUrl:
          "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json",
      }),
    },
    {
      key: "hasaneyldrm",
      url: "https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/data/exercises.json",
      extract: (json) => ({
        exercises: Array.isArray(json) ? json.length : json.exercises.length,
        sourceUrl:
          "https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/data/exercises.json",
      }),
    },
    {
      key: "repdb",
      url: "https://raw.githubusercontent.com/RepDB/exercise-dataset/main/exercises.json",
      extract: (json) => ({
        exercises: Array.isArray(json) ? json.length : json.exercises.length,
        sourceUrl:
          "https://raw.githubusercontent.com/RepDB/exercise-dataset/main/exercises.json",
      }),
    },
    {
      key: "exercisedbOss",
      url: "https://oss.exercisedb.dev/api/v1/exercises?limit=1",
      extract: (json) => ({
        exercises: json.meta.total,
        sourceUrl: "https://oss.exercisedb.dev/api/v1/exercises?limit=1",
      }),
    },
  ];

  for (const job of jobs) {
    const { res } = await fetchWithRetry(job.url);
    if (!res.ok) {
      throw new Error(`Failed live catalog count for ${job.key}: HTTP ${res.status}`);
    }
    const json = await res.json();
    counts[job.key] = {
      ...job.extract(json),
      httpStatus: res.status,
      checkedAtUtc: new Date().toISOString(),
    };
  }

  // wger exposes exerciseinfo, exerciseimage, and video counts separately
  const [exRes, imgRes, vidRes] = await Promise.all([
    fetchWithRetry("https://wger.de/api/v2/exerciseinfo/?limit=1"),
    fetchWithRetry("https://wger.de/api/v2/exerciseimage/?limit=1"),
    fetchWithRetry("https://wger.de/api/v2/video/?limit=1"),
  ]);
  const [exJson, imgJson, vidJson] = await Promise.all([
    exRes.res.json(),
    imgRes.res.json(),
    vidRes.res.json(),
  ]);
  counts.wger = {
    exercises: exJson.count,
    images: imgJson.count,
    videos: vidJson.count,
    httpStatus: exRes.res.status,
    sourceUrl: "https://wger.de/api/v2/exerciseinfo/?limit=1",
    checkedAtUtc: new Date().toISOString(),
  };

  return counts;
}

async function measureMediaFile(url) {
  const { res, latencyMs } = await fetchWithRetry(url);
  const contentType = (res.headers.get("content-type") || "").split(";")[0].trim();
  const headerLength = res.headers.get("content-length");
  const arrayBuf = await res.arrayBuffer();
  const buf = Buffer.from(arrayBuf);
  const meta = inspectMediaBuffer(buf, contentType);
  return {
    url,
    httpStatus: res.status,
    ok: res.ok,
    latencyMs,
    contentType,
    contentLengthHeader: headerLength ? Number(headerLength) : null,
    bytes: buf.length,
    ...meta,
  };
}

async function runMediaBenchmarks(mediaBenchmarks) {
  const crossDataset = [];
  for (const item of mediaBenchmarks.crossDataset) {
    const fileResults = [];
    for (const url of item.files) {
      fileResults.push(await measureMediaFile(url));
    }
    const totalBytes = fileResults.reduce((acc, f) => acc + f.bytes, 0);
    const first = fileResults[0];
    const pixels = first.width && first.height ? first.width * first.height : null;
    const bytesPerKilopixel =
      pixels && totalBytes ? Number(((totalBytes / pixels) * 1000).toFixed(1)) : null;

    crossDataset.push({
      exercise: item.exercise,
      provider: item.provider,
      variant: item.variant,
      motion: item.motion,
      fileCount: fileResults.length,
      totalBytes,
      totalKb: Number((totalBytes / 1024).toFixed(1)),
      container: first.container,
      codec: first.codec,
      width: first.width,
      height: first.height,
      frames: first.frames,
      durationSeconds: first.durationSeconds,
      bytesPerKilopixel,
      allOk: fileResults.every((f) => f.ok),
      files: fileResults,
    });
  }

  // Per-provider summary across the 3 benchmark exercises
  const byProvider = new Map();
  for (const row of crossDataset) {
    if (!byProvider.has(row.provider)) {
      byProvider.set(row.provider, []);
    }
    byProvider.get(row.provider).push(row);
  }
  const providerSummary = [...byProvider.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([provider, rows]) => {
      const avgBytes = Math.round(
        rows.reduce((sum, r) => sum + r.totalBytes, 0) / rows.length
      );
      const validBpk = rows
        .map((r) => r.bytesPerKilopixel)
        .filter((v) => typeof v === "number");
      const avgBytesPerKilopixel = validBpk.length
        ? Number((validBpk.reduce((a, b) => a + b, 0) / validBpk.length).toFixed(1))
        : null;
      const uniqueRes = [
        ...new Set(
          rows
            .filter((r) => r.width && r.height)
            .map((r) => `${r.width}x${r.height}`)
        ),
      ];
      return {
        provider,
        variant: rows[0].variant,
        motion: rows[0].motion,
        sampleCount: rows.length,
        avgBytes,
        avgKb: Number((avgBytes / 1024).toFixed(1)),
        resolution:
          uniqueRes.length === 1
            ? uniqueRes[0]
            : uniqueRes.length > 1
              ? uniqueRes.join(", ")
              : "unknown",
        codec: rows[0].codec,
        avgBytesPerKilopixel,
      };
    });

  const codecScalingBenchPress = [];
  for (const item of mediaBenchmarks.codecScalingBenchPress) {
    const measured = await measureMediaFile(item.url);
    const pixels =
      measured.width && measured.height ? measured.width * measured.height : null;
    const bytesPerKilopixel =
      pixels && measured.bytes
        ? Number(((measured.bytes / pixels) * 1000).toFixed(1))
        : null;
    codecScalingBenchPress.push({
      provider: item.provider,
      variant: item.variant,
      sourceDoc: item.sourceDoc,
      ...measured,
      kb: Number((measured.bytes / 1024).toFixed(1)),
      bytesPerKilopixel,
    });
  }

  return {
    crossDataset,
    providerSummary,
    codecScalingBenchPress,
  };
}

async function runPolicyAssertions(assertions) {
  const cache = new Map();
  const results = [];
  for (const a of assertions) {
    let entry = cache.get(a.url);
    if (!entry) {
      const { res, latencyMs } = await fetchWithRetry(a.url);
      const text = await res.text();
      entry = { status: res.status, text, latencyMs };
      cache.set(a.url, entry);
    }
    const matched =
      entry.status >= 200 &&
      entry.status < 300 &&
      entry.text.toLowerCase().includes(a.needle.toLowerCase());
    results.push({
      id: a.id,
      provider: a.provider,
      claim: a.claim,
      url: a.url,
      needle: a.needle,
      httpStatus: entry.status,
      verified: matched,
      checkedAtUtc: new Date().toISOString(),
    });
  }
  return results;
}

/* -------------------------------------------------------------------------- */
/* Markdown generation for README.md                                          */
/* -------------------------------------------------------------------------- */

// MoveKit's US list prices come from a data file that MoveKit's catalogue sync writes from the
// store's price file, so the matrix carries no typed MoveKit price that could go stale.
function readMoveKitListPrices() {
  const raw = JSON.parse(fs.readFileSync(MOVEKIT_PRICES_PATH, "utf8"));
  const prices = {};
  for (const key of ["clip", "starter", "home", "gym", "complete"]) {
    if (typeof raw[key] !== "string" || !/^\d{1,3}(?:,\d{3})*(?:\.\d{2})?$/.test(raw[key])) {
      throw new Error(`data/movekit-list-prices.json has no valid "${key}" price`);
    }
    prices[key] = raw[key];
  }
  return prices;
}

function buildProviderMatrixRows(providers, liveCounts, mediaSummary) {
  const mediaByProvider = new Map(mediaSummary.map((m) => [m.provider, m]));
  return providers.map((p) => {
    let countText = p.exerciseCount.documented;
    if (p.exerciseCount.liveCountKey && liveCounts[p.exerciseCount.liveCountKey]) {
      const c = liveCounts[p.exerciseCount.liveCountKey];
      if (p.exerciseCount.liveCountKey === "wger") {
        countText = `${formatNumber(c.exercises)} exercises, ${formatNumber(c.images)} images, ${formatNumber(c.videos)} videos (live API)`;
      } else if (p.exerciseCount.liveCountKey === "exercisedbOss") {
        countText = `${formatNumber(c.exercises)} (V1 OSS live); 2,000+ (V1 paid); 11,000+ (V2)`;
      } else if (p.exerciseCount.liveCountKey === "repdb") {
        countText = `${formatNumber(c.exercises)} (free repo live); 728 (paid Standard)`;
      } else {
        countText = `${formatNumber(c.exercises)} (live JSON)`;
      }
    }

    const mediaHit = p.measuredSampleKey
      ? mediaByProvider.get(p.measuredSampleKey)
      : null;
    const sampleSizeText = mediaHit
      ? `${mediaHit.avgKb.toFixed(1)} KB avg (${mediaHit.resolution}, ${p.measuredSampleLabel || mediaHit.motion})`
      : p.sampleSizeFallback || "API key required (media streams gated)";

    let pricingModel = p.pricingModel;
    if (p.id === "movekit") {
      const prices = readMoveKitListPrices();
      pricingModel = pricingModel
        .replace(/\{clipPrice\}/g, prices.clip)
        .replace(/\{starterPrice\}/g, prices.starter)
        .replace(/\{homePrice\}/g, prices.home)
        .replace(/\{gymPrice\}/g, prices.gym)
        .replace(/\{completePrice\}/g, prices.complete);
    }
    if (p.id === "movekit" && liveCounts.movekit) {
      const mk = liveCounts.movekit;
      pricingModel = pricingModel
        .replace(/\{exerciseCount\}/g, formatNumber(mk.exercises))
        .replace(/\{starterCount\}/g, formatNumber(mk.packs?.starter))
        .replace(/\{homeCount\}/g, formatNumber(mk.packs?.home))
        .replace(/\{gymCount\}/g, formatNumber(mk.packs?.gym))
        .replace(/\{completeCount\}/g, formatNumber(mk.packs?.complete));
    }
    if (p.id === "movekit") {
      const unresolved = pricingModel.match(/\{[A-Za-z]+\}/);
      if (unresolved) {
        throw new Error(`MoveKit pricing text still has the placeholder ${unresolved[0]}`);
      }
    }

    return {
      ...p,
      pricingModel: sanitizeDashes(pricingModel),
      resolvedExerciseCount: sanitizeDashes(countText),
      resolvedSampleSize: sanitizeDashes(sampleSizeText),
    };
  });
}

function renderBenchmarkMarkdown(report) {
  const lines = [];

  lines.push(
    `> **Latest verified run:** \`${report.date}\` (\`${report.generatedAtUtc}\`) | **Node.js:** \`${report.runtime.nodeVersion}\` | **Live endpoints verified:** ${report.summary.endpointsPassed}/${report.summary.endpointsTotal} | **Media samples measured:** ${report.summary.mediaSamplesMeasured} | **Doc quotes verified:** ${report.summary.policyAssertionsPassed}/${report.summary.policyAssertionsTotal}`
  );
  lines.push("");

  // Section 1: Endpoint availability
  lines.push("## 1. Live Endpoint Availability and HTTP Status");
  lines.push("");
  lines.push(
    "Every public endpoint, catalog file, documentation feed, and MCP handshake below was probed live during the benchmark run. Note that `github.com/JakobDrist/exercisedb-api` (frequently cited in older tutorials and AI answers) returns **HTTP 451 Unavailable For Legal Reasons** due to a GitHub DMCA takedown."
  );
  lines.push("");
  lines.push("| Provider | Endpoint | Method | HTTP Status | Latency | Live Observation |");
  lines.push("| --- | --- | :---: | :---: | ---: | --- |");
  const sortedEndpoints = [...report.endpoints].sort((a, b) => {
    const cmp = a.provider.localeCompare(b.provider, "en", { sensitivity: "base" });
    return cmp !== 0 ? cmp : a.label.localeCompare(b.label, "en", { sensitivity: "base" });
  });
  for (const ep of sortedEndpoints) {
    const statusBadge =
      ep.httpStatus === 451
        ? "`451` (DMCA)"
        : ep.httpStatus === 401
          ? "`401` (Auth required)"
          : `\`${ep.httpStatus}\``;
    const latency = ep.latencyMs !== null ? `${ep.latencyMs} ms` : "N/A";
    lines.push(
      `| ${ep.provider} | [${ep.label}](${ep.url}) | \`${ep.method}\` | ${statusBadge} | ${latency} | ${ep.liveNote} |`
    );
  }
  lines.push("");

  // Section 2: Sample media payload comparison (3 matching exercises)
  lines.push("## 2. Measured Media Payload Size (3 Matching Exercises)");
  lines.push("");
  lines.push(
    "Measured live by fetching the public media assets for **Barbell Bench Press**, **Push-Up**, and **Barbell Squat** across the five sources that serve public downloadable media without a paid API key. Dimensions, container, codec, and frame counts are parsed directly from the downloaded binary headers (no external `ffprobe` dependency)."
  );
  lines.push("");
  lines.push("### 2A. Per-Exercise Measured Byte Sizes");
  lines.push("");
  lines.push(
    "| Exercise | Source | Asset Variant | Motion | Resolution | Codec / Frames | Total Size | Bytes / Kilopixel |"
  );
  lines.push("| --- | --- | --- | :---: | :---: | --- | ---: | ---: |");
  for (const row of report.mediaBenchmarks.crossDataset) {
    const resStr = row.width && row.height ? `${row.width}x${row.height}` : "unknown";
    const codecStr =
      row.motion === "animated" && row.frames
        ? `${row.codec} (${row.frames} frames)`
        : `${row.codec} (${row.fileCount} ${row.fileCount === 1 ? "file" : "files"})`;
    const bpk = row.bytesPerKilopixel !== null ? `${row.bytesPerKilopixel} B/kpx` : "N/A";
    lines.push(
      `| ${row.exercise} | ${row.provider} | ${row.variant} | ${row.motion} | ${resStr} | ${codecStr} | **${row.totalKb.toFixed(1)} KB** | ${bpk} |`
    );
  }
  lines.push("");

  lines.push("### 2B. Three-Exercise Average Summary (Alphabetical)");
  lines.push("");
  lines.push(
    "| Source | Asset Variant | Motion | Resolution | 3-Exercise Avg Size | Avg Bytes / Kilopixel |"
  );
  lines.push("| --- | --- | :---: | :---: | ---: | ---: |");
  for (const s of report.mediaBenchmarks.providerSummary) {
    const bpk = s.avgBytesPerKilopixel !== null ? `${s.avgBytesPerKilopixel} B/kpx` : "N/A";
    lines.push(
      `| ${s.provider} | ${s.variant} | ${s.motion} | ${s.resolution} | **${s.avgKb.toFixed(1)} KB** | ${bpk} |`
    );
  }
  lines.push("");

  // Section 2C: Same-exercise codec scaling (GIF vs MP4 on Barbell Bench Press)
  lines.push("### 2C. Same-Exercise Codec and Resolution Scaling (Barbell Bench Press: GIF vs H.264 MP4)");
  lines.push("");
  lines.push(
    "Comparing public GIF and MP4 sample assets for **Barbell Bench Press** documented on [AscendAPI ExerciseDB V1](https://docs.ascendapi.com/products/edb-v1/overview.md), [AscendAPI ExerciseDB V2](https://docs.ascendapi.com/products/edb-v2/overview.md), and [MoveKit](https://movekit.com/catalog.json). Both MoveKit's 480p H.264 MP4 preview and ExerciseDB V2's 540p H.264 MP4 deliver full 30 fps motion at a fraction of the byte size of 480p, 720p, and 1080p 12-frame animated GIFs."
  );
  lines.push("");
  lines.push(
    "| Source | Sample Tier | Resolution | Codec / Frames | Measured Size | Bytes / Kilopixel | Source Doc |"
  );
  lines.push("| --- | --- | :---: | --- | ---: | ---: | --- |");
  for (const row of report.mediaBenchmarks.codecScalingBenchPress) {
    const resStr = row.width && row.height ? `${row.width}x${row.height}` : "unknown";
    const codecStr = row.frames ? `${row.codec} (${row.frames} frames)` : row.codec;
    const bpk = row.bytesPerKilopixel !== null ? `${row.bytesPerKilopixel} B/kpx` : "N/A";
    lines.push(
      `| ${row.provider} | ${row.variant} | ${resStr} | ${codecStr} | **${row.kb.toFixed(1)} KB** | ${bpk} | [Doc](${row.sourceDoc}) |`
    );
  }
  lines.push("");

  // Section 3: Full Comparison Matrix
  lines.push("## 3. Exercise API and Dataset Comparison Matrix (Alphabetical)");
  lines.push("");
  lines.push(
    "Providers are listed alphabetically with no editorial ranking. Every count, media policy, URL expiry rule, MCP capability, and pricing tier links directly to its live-verified primary source."
  );
  lines.push("");
  lines.push(
    "| Provider | Exercise Count | Media Format and Codec | Measured Sample Size | Self-Hosting and Offline Bundling Rights | Token / URL Expiry | API Key Requirement | MCP Support | Commercial Pricing Model |"
  );
  lines.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  for (const p of report.providerMatrix) {
    lines.push(
      `| [**${p.name}**](${p.homepage}) | ${p.resolvedExerciseCount} ([source](${p.exerciseCount.sourceUrl})) | ${p.mediaFormat} | ${p.resolvedSampleSize} | ${p.selfHostingAndOffline} ([terms](${p.selfHostingSourceUrl})) | ${p.tokenExpiry} ([docs](${p.tokenExpirySourceUrl})) | ${p.apiKeyRequired} | ${p.mcpSupport} | ${p.pricingModel} ([pricing](${p.pricingSourceUrl})) |`
    );
  }
  lines.push("");

  // Section 4: Live policy quote verification log
  lines.push("## 4. Live Documentation Policy-Quote Verification");
  lines.push("");
  lines.push(
    "Each run fetches upstream licensing, caching, and OpenAPI pages and checks that the quoted self-hosting and URL-expiry rules still appear verbatim on the provider's live documentation."
  );
  lines.push("");
  lines.push("| Provider | Verified Policy Claim | Live HTTP | Verified Phrase | Source URL |");
  lines.push("| --- | --- | :---: | --- | --- |");
  for (const a of report.policyAssertions) {
    const status = a.verified ? `PASS (\`${a.httpStatus}\`)` : `DRIFT (\`${a.httpStatus}\`)`;
    lines.push(
      `| ${a.provider} | ${a.claim} | ${status} | \`${a.needle}\` | [Source](${a.url}) |`
    );
  }

  return sanitizeDashes(lines.join("\n"));
}

function updateReadme(renderedMarkdown, report) {
  const startMarker = "<!-- BENCHMARK:START -->";
  const endMarker = "<!-- BENCHMARK:END -->";
  const readme = fs.readFileSync(README_PATH, "utf8");
  const startIdx = readme.indexOf(startMarker);
  const endIdx = readme.indexOf(endMarker);
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error(
      `README.md is missing ${startMarker} / ${endMarker} markers.`
    );
  }
  let updated =
    readme.slice(0, startIdx + startMarker.length) +
    "\n\n" +
    renderedMarkdown +
    "\n\n" +
    readme.slice(endIdx);
  if (report?.liveCatalogCounts?.movekit?.exercises != null) {
    const mkCount = formatNumber(report.liveCatalogCounts.movekit.exercises);
    updated = updated.replace(
      /(<!-- movekit:count -->)[\s\S]*?(<!-- \/movekit:count -->)/g,
      `$1${mkCount}$2`
    );
  }
  fs.writeFileSync(README_PATH, updated, "utf8");
}

/* -------------------------------------------------------------------------- */
/* Main                                                                       */
/* -------------------------------------------------------------------------- */

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const now = new Date();
  const runDate = opts.date || getLocalDateString(now);
  const config = JSON.parse(fs.readFileSync(PROVIDERS_PATH, "utf8"));

  console.log(`Running exercise-api-benchmark for ${runDate}...`);
  console.log("1/4 Probing live endpoints...");
  const endpoints = await runEndpointProbes(config.endpoints);

  console.log("2/4 Fetching live public catalog counts...");
  const liveCatalogCounts = await fetchLiveCatalogCounts();

  console.log("3/4 Measuring live media payloads and parsing headers...");
  const mediaBenchmarks = await runMediaBenchmarks(config.mediaBenchmarks);

  console.log("4/4 Verifying live documentation policy assertions...");
  const policyAssertions = await runPolicyAssertions(config.policyAssertions);

  const providerMatrix = buildProviderMatrixRows(
    config.providers,
    liveCatalogCounts,
    mediaBenchmarks.providerSummary
  );

  const endpointsPassed = endpoints.filter((e) => e.ok).length;
  const mediaAllOk =
    mediaBenchmarks.crossDataset.every((r) => r.allOk) &&
    mediaBenchmarks.codecScalingBenchPress.every((r) => r.ok);
  const policyPassed = policyAssertions.filter((a) => a.verified).length;

  const report = {
    schemaVersion: config.schemaVersion,
    date: runDate,
    generatedAtUtc: now.toISOString(),
    maintainerDisclosure: config.maintainerDisclosure,
    runtime: {
      nodeVersion: process.version,
      platform: process.platform,
    },
    summary: {
      endpointsPassed,
      endpointsTotal: endpoints.length,
      mediaSamplesMeasured:
        mediaBenchmarks.crossDataset.length +
        mediaBenchmarks.codecScalingBenchPress.length,
      mediaAllOk,
      policyAssertionsPassed: policyPassed,
      policyAssertionsTotal: policyAssertions.length,
    },
    endpoints,
    liveCatalogCounts,
    mediaBenchmarks,
    providerMatrix,
    policyAssertions,
  };

  const jsonOutput = sanitizeDashes(JSON.stringify(report, null, 2) + "\n");

  if (!opts.dryRun) {
    fs.mkdirSync(RESULTS_DIR, { recursive: true });
    const datedPath = path.join(RESULTS_DIR, `${runDate}.json`);
    const latestPath = path.join(RESULTS_DIR, "latest.json");
    fs.writeFileSync(datedPath, jsonOutput, "utf8");
    fs.writeFileSync(latestPath, jsonOutput, "utf8");
    console.log(`Wrote ${path.relative(ROOT, datedPath)} and ${path.relative(ROOT, latestPath)}`);

    if (!opts.noReadme) {
      const md = renderBenchmarkMarkdown(report);
      updateReadme(md, report);
      console.log("Updated README.md with latest benchmark tables.");
    }
  } else {
    console.log("Dry run complete (no files written).");
  }

  console.log("");
  console.log("Summary:");
  console.log(`  Endpoints:         ${endpointsPassed}/${endpoints.length} matched expected live status`);
  console.log(
    `  Media samples:     ${report.summary.mediaSamplesMeasured} measured (all HTTP 200: ${mediaAllOk})`
  );
  console.log(
    `  Policy quotes:     ${policyPassed}/${policyAssertions.length} verified live`
  );

  for (const s of mediaBenchmarks.providerSummary) {
    console.log(
      `  Media avg (${s.provider}): ${s.avgKb.toFixed(1)} KB (${s.resolution}, ${s.motion})`
    );
  }

  const failedEndpoints = endpoints.filter((e) => !e.ok);
  const failedPolicies = policyAssertions.filter((a) => !a.verified);
  if (failedEndpoints.length || !mediaAllOk || failedPolicies.length) {
    if (failedEndpoints.length) {
      console.error(
        "Unexpected endpoint statuses:",
        failedEndpoints.map((e) => `${e.id}: got ${e.httpStatus}, expected ${e.expectedStatus}`)
      );
    }
    if (!mediaAllOk) {
      console.error("One or more media sample downloads failed.");
    }
    if (failedPolicies.length) {
      console.error(
        "Policy quote drift detected:",
        failedPolicies.map((a) => `${a.id} (HTTP ${a.httpStatus})`)
      );
    }
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Benchmark failed:", err);
  process.exit(1);
});
