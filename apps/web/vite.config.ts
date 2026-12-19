import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

const resolvePath = (p: string) => fileURLToPath(new URL(p, import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      phaser: resolvePath('./node_modules/phaser'),
      "@card-platform/game-core": resolvePath("../../packages/game-core/src"),
      "@card-platform/game-rummy": resolvePath("../../packages/game-rummy/src"),
      "@card-platform/shared": resolvePath("../../packages/shared"),
      "@card-platform/networking": resolvePath("../../packages/networking/src"),
    },
  },
})
