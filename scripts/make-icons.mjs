import { mkdirSync } from "node:fs"
import { fileURLToPath } from "node:url"
import sharp from "sharp"

const out = (name) => fileURLToPath(new URL(`../public/${name}`, import.meta.url))

const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#111113"/>
  <g transform="translate(104 108)">
    <rect width="140" height="140" rx="36" fill="#333336"/>
    <rect x="164" width="140" height="140" rx="36" fill="#333336"/>
    <rect y="164" width="140" height="140" rx="36" fill="#333336"/>
    <rect x="164" y="164" width="140" height="140" rx="36" fill="#ff9f0a"/>
    <rect x="188" y="214" width="92" height="16" rx="8" fill="#1c1206"/>
    <rect x="188" y="242" width="92" height="16" rx="8" fill="#1c1206"/>
  </g>
</svg>`

mkdirSync(fileURLToPath(new URL("../public/", import.meta.url)), { recursive: true })
const image = sharp(Buffer.from(svg))

await image.clone().resize(180, 180).png().toFile(out("apple-touch-icon.png"))
await image.clone().resize(192, 192).png().toFile(out("icon-192.png"))
await image.clone().resize(512, 512).png().toFile(out("icon-512.png"))
await image.clone().resize(32, 32).png().toFile(out("favicon.png"))
