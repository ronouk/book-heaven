import { readFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const root = path.resolve(import.meta.dirname, '..')
const logoSvg = readFileSync(path.join(root, 'public', 'logo.svg'), 'utf8').replaceAll(
  '#22C55E',
  '#4ADE80',
)
const outDir = path.join(root, 'public', 'icons')
mkdirSync(outDir, { recursive: true })

// Maskable icons keep the mark inside the central safe zone (~80% circle).
async function makeIcon(size, logoWidth, file) {
  const logoHeight = Math.round((logoWidth * 856) / 1146)
  const logo = await sharp(Buffer.from(logoSvg)).resize(logoWidth, logoHeight).png().toBuffer()
  await sharp({
    create: { width: size, height: size, channels: 4, background: '#090D16' },
  })
    .composite([
      {
        input: logo,
        left: Math.round((size - logoWidth) / 2),
        top: Math.round((size - logoHeight) / 2),
      },
    ])
    .png()
    .toFile(path.join(outDir, file))
  console.log(file, `${size}x${size}`)
}

await makeIcon(192, 134, 'icon-192.png')
await makeIcon(512, 358, 'icon-512.png')
await makeIcon(512, 256, 'maskable-512.png')
