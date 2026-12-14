import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Sesuaikan nama repositori di bawah jika nama repo GitHub Pages Anda berbeda
const GITHUB_REPO_NAME = 'stride-and-bar-valley';

export default defineConfig(({ command }) => ({
  base: command === 'build' ? `/${GITHUB_REPO_NAME}/` : '/',
  plugins: [react()],
}));
