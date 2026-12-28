import { copyFile, mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const root = process.cwd()
const sheetsDir = path.join(root, 'art', 'sheets')
const previewsDir = path.join(root, 'art', 'previews')
const outputDir = path.join(root, 'public', 'agents')
const applyCrops = process.argv.includes('--apply')
const cropSize = 320

const faces = {
  NOVA: {
    source: 'nova.png',
    regions: {
      error: { left: 40, top: 170 },
      shocked: { left: 400, top: 170 },
      'shocked-2': { left: 40, top: 590 },
      completed: { left: 400, top: 590 },
    },
    states: {
      idle: 'shocked-2',
      question: 'error',
      error: 'error',
      shocked: 'shocked',
      completed: 'completed',
    },
  },
  PIXEL: {
    source: 'pixel.png',
    regions: {
      questioning: { left: 40, top: 170 },
      blank: { left: 400, top: 170 },
      completed: { left: 40, top: 550 },
      error: { left: 400, top: 550 },
    },
    states: {
      idle: 'blank',
      question: 'questioning',
      error: 'error',
      shocked: 'blank',
      completed: 'completed',
    },
  },
  MISCHIEF: {
    source: 'mischief.png',
    regions: {
      question: { left: 40, top: 170 },
      error: { left: 400, top: 170 },
      completed: { left: 40, top: 550 },
      shocked: { left: 400, top: 550 },
    },
    states: {
      idle: 'completed',
      question: 'question',
      error: 'shocked',
      shocked: 'shocked',
      completed: 'error',
    },
  },
  LUNA: {
    source: 'luna.jpe',
    regions: {
      question: { left: 40, top: 170 },
      completed: { left: 400, top: 170 },
      shocked: { left: 40, top: 550 },
      error: { left: 400, top: 550 },
    },
    states: {
      idle: 'completed',
      question: 'question',
      error: 'error',
      shocked: 'shocked',
      completed: 'completed',
    },
  },
}

function labelSvg(text) {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="250" height="32"><rect width="100%" height="100%" rx="12" fill="#39245f"/><text x="125" y="22" text-anchor="middle" font-family="Arial,sans-serif" font-size="15" font-weight="700" fill="#fffdf9">${text}</text></svg>`,
  )
}

await mkdir(previewsDir, { recursive: true })

const previewPaths = new Map()
const contactLayers = []
let index = 0

for (const [agent, config] of Object.entries(faces)) {
  const sourcePath = path.join(sheetsDir, config.source)
  let metadata
  try {
    metadata = await sharp(sourcePath).metadata()
  } catch (error) {
    throw new Error(`Could not read ${sourcePath}: ${error.message}`)
  }
  if (!metadata.width || !metadata.height) {
    throw new Error(`Could not determine image dimensions for ${sourcePath}.`)
  }

  for (const [expression, region] of Object.entries(config.regions)) {
    if (
      region.left + cropSize > metadata.width ||
      region.top + cropSize > metadata.height
    ) {
      throw new Error(
        `Crop for ${agent} ${expression} exceeds ${metadata.width}x${metadata.height}.`,
      )
    }

    const fileName = `${agent.toLowerCase()}-${expression}.webp`
    const previewPath = path.join(previewsDir, fileName)
    const crop = await sharp(sourcePath)
      .extract({ ...region, width: cropSize, height: cropSize })
      .webp({ quality: 92 })
      .toBuffer()
    await writeFile(previewPath, crop)
    previewPaths.set(`${agent}:${expression}`, previewPath)

    const column = index % 4
    const row = Math.floor(index / 4)
    const left = column * 260 + 15
    const top = row * 285 + 8
    contactLayers.push(
      { input: await sharp(crop).resize(230, 230).png().toBuffer(), left, top },
      {
        input: labelSvg(`${agent} · ${expression}`),
        left: column * 260 + 5,
        top: top + 236,
      },
    )
    index += 1
  }
}

const contactSheet = path.join(previewsDir, 'crops-contact-sheet.png')
await sharp({
  create: {
    width: 1040,
    height: 4 * 285,
    channels: 4,
    background: '#fffdf9',
  },
})
  .composite(contactLayers)
  .png()
  .toFile(contactSheet)

if (applyCrops) {
  await mkdir(outputDir, { recursive: true })
  for (const [agent, config] of Object.entries(faces)) {
    for (const [state, expression] of Object.entries(config.states)) {
      const sourcePath = previewPaths.get(`${agent}:${expression}`)
      const outputPath = path.join(
        outputDir,
        `${agent.toLowerCase()}-${state}.webp`,
      )
      if (!sourcePath) throw new Error(`Missing crop for ${agent} ${expression}.`)
      await copyFile(sourcePath, outputPath)
    }
  }
  console.log(`Created 20 mapped portraits in ${outputDir}`)
} else {
  console.log('Preview-only: no portraits were copied to public/agents.')
}

console.log(`Created 16 label-free expression previews in ${previewsDir}`)
console.log(`Review the contact sheet: ${contactSheet}`)
