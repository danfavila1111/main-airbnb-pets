import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // IPv4 explícito: así abren localhost:5173 y 127.0.0.1:5173 (dos sesiones a la vez). Por defecto
    // Node resuelve localhost a ::1 y 127.0.0.1 no respondía. Sigue siendo solo local.
    host: '127.0.0.1',
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true
      }
      // El socket (chat y avisos en vivo) no pasa por aquí: se conecta directo al puerto 3000
      // (ver context/SocketContext.jsx)
    }
  }
})
