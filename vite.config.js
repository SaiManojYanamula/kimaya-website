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
        tcre: resolve(__dirname, 'hysteroscopy/tcre/index.html'),
        infertilityAssessment: resolve(__dirname, 'fertility-help/infertility-assessment/index.html'),
        ivfTreatment: resolve(__dirname, 'fertility-help/ivf-treatment/index.html'),
        icsiTreatment: resolve(__dirname, 'fertility-help/icsi-treatment/index.html'),
        geneticTestingPgt: resolve(__dirname, 'fertility-help/genetic-testing-pgt/index.html'),
        freezingEmbryo: resolve(__dirname, 'fertility-help/freezing-embryo-egg-or-sperm/index.html')
      }
    }
  }
});
