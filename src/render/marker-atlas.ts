import { Texture } from 'pixi.js'

export type MarkerAtlas = {
  // Atlas base texture (TextureSource shared by the ParticleContainer)
  texture: Texture
  // Frame texture per marker kind (same TextureSource, different frames)
  frames: Texture[]
  // Selection highlight ring
  highlight: Texture
}

// Selection highlight ring
export function createHighlightTexture(): Texture {
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('failed to acquire a 2D canvas context')
  }
  ctx.beginPath()
  ctx.arc(size / 2, size / 2, 26, 0, Math.PI * 2)
  ctx.lineWidth = 6
  ctx.strokeStyle = '#f8fafc'
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(size / 2, size / 2, 30, 0, Math.PI * 2)
  ctx.lineWidth = 2
  ctx.strokeStyle = 'rgba(248,250,252,0.5)'
  ctx.stroke()
  return Texture.from(canvas, true)
}

// A layered location's entrance marker: an amber disc, on a dark rim that keeps it readable over
// any terrain, with an arrow going down into the ground
export function createEntranceTexture(): Texture {
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('failed to acquire a 2D canvas context')
  }
  const c = size / 2
  ctx.beginPath()
  ctx.arc(c, c, 29, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)'
  ctx.fill()
  ctx.beginPath()
  ctx.arc(c, c, 25, 0, Math.PI * 2)
  ctx.fillStyle = '#f59e0b'
  ctx.fill()
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 4
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(c, 16)
  ctx.lineTo(c, 36)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(c - 8, 30)
  ctx.lineTo(c, 40)
  ctx.lineTo(c + 8, 30)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(c - 10, 46)
  ctx.lineTo(c + 10, 46)
  ctx.stroke()
  return Texture.from(canvas, true)
}
