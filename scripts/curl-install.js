#!/usr/bin/env node
/**
 * Minimal npm-replacement installer that shells out to `curl`.
 *
 * Why this exists: in some sandboxes, Node's built-in networking (used by npm)
 * cannot reach registry.npmjs.org, but `curl` can. This script reimplements a
 * tiny subset of npm install (recursive dependency resolution + tarball
 * extraction) using `curl` + system `tar`.
 *
 * Usage:  node scripts/curl-install.js
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, createReadStream } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";

const REGISTRY = process.env.NPM_REGISTRY || "https://registry.npmjs.org";
const ROOT = process.cwd();
const NODE_MODULES = join(ROOT, "node_modules");

const installed = new Map(); // name -> version

// ---------------------------------------------------------------------------
// curl helper
// ---------------------------------------------------------------------------

function curl(args, opts = {}) {
  return execFileSync("curl", ["-sL", "--max-time", "60", ...args], {
    maxBuffer: 256 * 1024 * 1024,
    ...opts,
  });
}

function fetchJson(url) {
  const out = curl(["-H", "Accept: application/json", url]);
  return JSON.parse(out.toString());
}

function download(url, dest) {
  curl(["-o", dest, url]);
}

// ---------------------------------------------------------------------------
// semver (subset)
// ---------------------------------------------------------------------------

function parseVersion(v) {
  if (!v) return [0, 0, 0];
  // strip leading v and any prerelease/build metadata
  const s = String(v).replace(/^v/, "").replace(/[-+].*$/, "");
  const parts = s.split(".").map((p) => {
    const n = parseInt(p, 10);
    return Number.isNaN(n) ? 0 : n;
  });
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

function cmpVersions(a, b) {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

function isPrerelease(v) {
  return v.includes("-");
}

/**
 * Resolve a semver range to the best concrete version from `available`.
 * Supports: exact, x, x.y, x.y.z, ^x.y.z, ~x.y.z, >=, <=, >, <, * , || .
 */
function resolveVersion(spec, available) {
  // sort ascending numerically (prerelease handled separately)
  const all = [...available].sort(cmpVersions);
  const nonPre = all.filter((v) => !isPrerelease(v));

  const ranges = spec.split("||").map((s) => s.trim()).filter(Boolean);
  for (const range of ranges) {
    // prefer stable (non-prerelease) highest satisfying
    for (let i = nonPre.length - 1; i >= 0; i--) {
      if (satisfies(nonPre[i], range)) return nonPre[i];
    }
    // then allow prerelease (e.g. gensync@1.0.0-beta.2 for ^1.0.0-beta.2)
    for (let i = all.length - 1; i >= 0; i--) {
      if (satisfies(all[i], range)) return all[i];
    }
  }
  // fallback to highest stable, else highest anything
  return nonPre[nonPre.length - 1] || all[all.length - 1];
}

function satisfies(version, range) {
  const [major, minor, patch] = parseVersion(version);

  // strip leading 'v' in range
  let r = range.replace(/^v/, "").trim();
  if (r === "" || r === "*" || r === "x" || r === "latest") return true;

  // OR within range handled by caller; handle space-separated AND loosely
  // Caret: ^x.y.z
  if (r.startsWith("^")) {
    const base = parseVersion(r.slice(1));
    if (major !== base[0]) return false;
    // major=0 special cases omitted for brevity
    return cmpVersions(version, `${base[0]}.${base[1]}.${base[2]}`) >= 0;
  }

  // Tilde: ~x.y.z
  if (r.startsWith("~")) {
    const base = parseVersion(r.slice(1));
    if (major !== base[0] || minor !== base[1]) return false;
    return cmpVersions(version, `${base[0]}.${base[1]}.${base[2]}`) >= 0;
  }

  // comparison operators
  if (r.startsWith(">=")) return cmpVersions(version, r.slice(2).trim()) >= 0;
  if (r.startsWith("<=")) return cmpVersions(version, r.slice(2).trim()) <= 0;
  if (r.startsWith(">")) return cmpVersions(version, r.slice(1).trim()) > 0;
  if (r.startsWith("<")) return cmpVersions(version, r.slice(1).trim()) < 0;
  if (r.startsWith("=")) r = r.slice(1).trim();

  // x / x.y / x.y.z wildcards
  const parts = r.split(".");
  const numParts = parts.filter((p) => /^\d+$/.test(p)).length;
  if (numParts < 3) {
    if (numParts === 0) return true;
    if (parts[0] !== "x" && parts[0] !== "*" && Number(parts[0]) !== major) return false;
    if (numParts === 1) return true;
    if (parts[1] !== "x" && parts[1] !== "*" && Number(parts[1]) !== minor) return false;
    return true;
  }

  // exact
  return cmpVersions(version, r) === 0;
}

// ---------------------------------------------------------------------------
// install
// ---------------------------------------------------------------------------

function pkgUrlName(name) {
  // scoped packages need the slash encoded for registry URLs (works unencoded too)
  return name.replace(/\//g, "%2F");
}

function pkgDir(name) {
  return join(NODE_MODULES, name);
}

async function install(name, spec) {
  // already satisfied?
  if (installed.has(name)) return;

  // skip if already present on disk (incremental re-runs)
  const earlyDest = pkgDir(name);
  if (existsSync(join(earlyDest, "package.json"))) {
    installed.set(name, "present");
    // still recurse into transitive deps from on-disk package.json
    let onDiskDeps = {};
    try {
      const onDisk = JSON.parse(readFileSync(join(earlyDest, "package.json"), "utf8"));
      onDiskDeps = onDisk.dependencies || {};
    } catch {}
    for (const [depName, depSpec] of Object.entries(onDiskDeps)) {
      if (installed.has(depName)) continue;
      await install(depName, depSpec);
    }
    return;
  }

  let meta;
  try {
    meta = fetchJson(`${REGISTRY}/${pkgUrlName(name)}`);
  } catch (e) {
    console.warn(`[curl-install] could not fetch metadata for ${name}: ${e.message}`);
    return;
  }

  const available = Object.keys(meta.versions || {});
  if (available.length === 0) {
    console.warn(`[curl-install] no versions for ${name}`);
    return;
  }

  const version = resolveVersion(spec, available);
  const info = meta.versions[version];
  if (!info) {
    console.warn(`[curl-install] version ${version} not found for ${name}`);
    return;
  }

  const tarballUrl = info.dist?.tarball;
  if (!tarballUrl) {
    console.warn(`[curl-install] no tarball for ${name}@${version}`);
    return;
  }

  const destDir = pkgDir(name);
  // reserve early to break cycles
  installed.set(name, version);

  // download tarball
  const tmpFile = join(tmpdir(), `curl-install-${name.replace(/[/@]/g, "_")}-${version}.tgz`);
  try {
    download(tarballUrl, tmpFile);
  } catch (e) {
    console.warn(`[curl-install] failed to download ${name}@${version}: ${e.message}`);
    installed.delete(name);
    return;
  }

  // extract
  mkdirSync(destDir, { recursive: true });
  try {
    execFileSync("tar", ["-xzf", tmpFile, "--strip-components=1", "-C", destDir], { stdio: "ignore" });
  } catch (e) {
    console.warn(`[curl-install] failed to extract ${name}@${version}: ${e.message}`);
  }
  rmSync(tmpFile, { force: true });

  // write a minimal package.json marker if extraction didn't produce one
  if (!existsSync(join(destDir, "package.json"))) {
    try {
      writeFileSync(join(destDir, "package.json"), JSON.stringify(info, null, 2));
    } catch {}
  }

  console.log(`[curl-install] ${name}@${version}`);

  // recurse transitive deps
  const deps = info.dependencies || {};
  for (const [depName, depSpec] of Object.entries(deps)) {
    if (installed.has(depName)) continue;
    await install(depName, depSpec);
  }
}

// ---------------------------------------------------------------------------

// create node_modules/.bin symlinks for common binaries
function createBins() {
  const binDir = join(NODE_MODULES, ".bin");
  mkdirSync(binDir, { recursive: true });
  const bins = {
    vite: join(NODE_MODULES, "vite", "bin", "vite.js"),
    tsc: join(NODE_MODULES, "typescript", "bin", "tsc"),
    tauri: join(NODE_MODULES, "@tauri-apps", "cli", "tauri.js"),
  };
  for (const [name, target] of Object.entries(bins)) {
    if (existsSync(target)) {
      const link = join(binDir, name);
      try { rmSync(link, { force: true }); } catch {}
      try {
        // use symlink; fall back to a shim shell script
        execFileSync("ln", ["-sf", target, link], { stdio: "ignore" });
      } catch {}
    }
  }
}

async function main() {
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  const roots = {
    ...(pkg.dependencies || {}),
    ...(pkg.devDependencies || {}),
  };

  mkdirSync(NODE_MODULES, { recursive: true });

  const entries = Object.entries(roots);
  for (const [name, spec] of entries) {
    await install(name, spec);
  }

  createBins();

  // summary
  console.log(`\n[curl-install] done. installed ${installed.size} packages.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
