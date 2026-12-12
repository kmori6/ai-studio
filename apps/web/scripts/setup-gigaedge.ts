import { mkdir, mkdtemp, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { unzipSync } from "fflate";

const release = "v1.0.0";
const checksum =
  "400986ee0681f2bcf794f05cdda8af463a8224e8fc445b7cd8bf6c18f11c9e45";
const root = join(import.meta.dir, "..");
const destination = join(root, "public", "gigaedge");
const stamp = join(destination, "release.txt");

if (
  (await Bun.file(stamp).exists()) &&
  (await Bun.file(stamp).text()) === checksum
) {
  console.log(`GigaEdge Enhance ${release} is ready.`);
  process.exit(0);
}

const cache = join(root, "node_modules", ".cache");
await mkdir(cache, { recursive: true });
const temporary = await mkdtemp(join(cache, "gigaedge-"));
try {
  console.log(`Downloading GigaEdge Enhance ${release}...`);
  const source = `https://github.com/salute-developers/giga-edge-enhance/releases/download/${release}/gigaedge-enhance-web-sdk-${release}.zip`;
  const response = await fetch(source, {
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok)
    throw new Error(`GigaEdge download failed (${response.status}).`);
  const archive = new Uint8Array(await response.arrayBuffer());
  if (Bun.CryptoHasher.hash("sha256", archive, "hex") !== checksum) {
    throw new Error("GigaEdge release checksum mismatch.");
  }
  const filename = `gigaedge-enhance-web-sdk-${release.slice(1)}.tgz`;
  const tarball = unzipSync(archive, {
    filter: ({ name }) => name === filename,
  })[filename];
  if (!tarball) throw new Error(`GigaEdge release is missing ${filename}.`);
  await new Bun.Archive(tarball).extract(temporary);
  const sdk = join(temporary, "package");
  const build = await Bun.build({
    entrypoints: [join(sdk, "dist", "index.js")],
    // The upstream resource URLs resolve two directories above their modules.
    outdir: join(sdk, "dist", "utils"),
    naming: "sdk.bundle.js",
    target: "browser",
    format: "esm",
    minify: true,
  });
  if (!build.success)
    throw new AggregateError(build.logs, "Could not bundle GigaEdge.");
  await Bun.write(join(sdk, "release.txt"), checksum);
  await rm(destination, { recursive: true, force: true });
  await rename(sdk, destination);
  console.log(`GigaEdge Enhance ${release} is ready.`);
} finally {
  await rm(temporary, { recursive: true, force: true });
}
