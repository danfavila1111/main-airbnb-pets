import { userError } from './format'

// Fotos subidas por el usuario (perfil y mascotas). El backend acepta JPG, PNG o WEBP de hasta 1 MB;
// aquí se recortan al centro y se reducen antes de subirlas, así casi cualquier foto entra.
export const IMAGE_ACCEPT = 'image/png,image/jpeg,image/webp'
const IMAGE_TYPES = IMAGE_ACCEPT.split(',')
const MAX_INPUT_MB = 10

// Devuelve un mensaje de error o null si el archivo sirve
export const checkImageFile = (file) => {
  if (!IMAGE_TYPES.includes(file.type)) return 'Selecciona una imagen JPG, PNG o WEBP'
  if (file.size > MAX_INPUT_MB * 1024 * 1024) return `La imagen debe pesar menos de ${MAX_INPUT_MB} MB`
  return null
}

// Sin recortar: reduce la foto para que su lado mayor mida como máximo `max` px (galerías)
export const fitImage = (file, max = 1280) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file)
  const img = new Image()
  img.onerror = () => { URL.revokeObjectURL(url); reject(userError('El archivo no es una imagen válida')) }
  img.onload = () => {
    URL.revokeObjectURL(url)
    const scale = Math.min(1, max / Math.max(img.width, img.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.width * scale)
    canvas.height = Math.round(img.height * scale)
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(userError('No se pudo procesar la imagen'))), 'image/jpeg', 0.82)
  }
  img.src = url
})

// Recorte cuadrado centrado de `size` px, en JPEG
export const resizeImage = (file, size = 256) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file)
  const img = new Image()
  img.onerror = () => { URL.revokeObjectURL(url); reject(userError('El archivo no es una imagen válida')) }
  img.onload = () => {
    URL.revokeObjectURL(url)
    const scale = Math.min(1, size / Math.min(img.width, img.height))
    const w = Math.round(img.width * scale)
    const h = Math.round(img.height * scale)
    const canvas = document.createElement('canvas')
    canvas.width = Math.min(w, size)
    canvas.height = Math.min(h, size)
    canvas.getContext('2d').drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h)
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(userError('No se pudo procesar la imagen'))), 'image/jpeg', 0.85)
  }
  img.src = url
})
