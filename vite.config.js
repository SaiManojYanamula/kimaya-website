import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        polypRemoval: resolve(__dirname, 'hysteroscopy/polyp-removal/index.html'),
        submucousFibroid: resolve(__dirname, 'hysteroscopy/submucous-fibroid-removal/index.html'),
        septumRemoval: resolve(__dirname, 'hysteroscopy/septum-removal/index.html'),
        ashermansSyndrome: resolve(__dirname, 'hysteroscopy/ashermans-syndrome/index.html'),
        tcre: resolve(__dirname, 'hysteroscopy/tcre/index.html')
      }
    }
  }
});
