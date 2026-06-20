import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        // Hysteroscopy
        polypRemoval: resolve(__dirname, 'hysteroscopy/polyp-removal/index.html'),
        submucousFibroid: resolve(__dirname, 'hysteroscopy/submucous-fibroid-removal/index.html'),
        septumRemoval: resolve(__dirname, 'hysteroscopy/septum-removal/index.html'),
        ashermansSyndrome: resolve(__dirname, 'hysteroscopy/ashermans-syndrome/index.html'),
        tcre: resolve(__dirname, 'hysteroscopy/tcre/index.html'),
        // Fertility Help
        infertilityAssessment: resolve(__dirname, 'fertility-help/infertility-assessment/index.html'),
        ivfTreatment: resolve(__dirname, 'fertility-help/ivf-treatment/index.html'),
        icsiTreatment: resolve(__dirname, 'fertility-help/icsi-treatment/index.html'),
        geneticTestingPgt: resolve(__dirname, 'fertility-help/genetic-testing-pgt/index.html'),
        freezingEmbryo: resolve(__dirname, 'fertility-help/freezing-embryo-egg-or-sperm/index.html'),
        // Laparoscopy
        hysterectomy: resolve(__dirname, 'Laparoscopy/hysterectomy/index.html'),
        endometriosis: resolve(__dirname, 'Laparoscopy/endometriosis/index.html'),
        ovarianCysts: resolve(__dirname, 'Laparoscopy/ovarian-cysts/index.html'),
        uterineFibroid: resolve(__dirname, 'Laparoscopy/uterine-fibroid/index.html'),
        urogynecology: resolve(__dirname, 'Laparoscopy/urogynecology/index.html'),
        prolapseUterus: resolve(__dirname, 'Laparoscopy/prolapse-uterus/index.html'),
        urineIncontinence: resolve(__dirname, 'Laparoscopy/urine-incontinence/index.html'),
        pelvicReconstruction: resolve(__dirname, 'Laparoscopy/pelvic-reconstruction/index.html'),
        mullerianAnomalies: resolve(__dirname, 'Laparoscopy/mullerian-anomalies/index.html'),
        gynecCancers: resolve(__dirname, 'Laparoscopy/gynec-cancers/index.html'),
        // Cosmetic Gynecology
        labiaplasty: resolve(__dirname, 'Cosmetic-Gynecology/labiaplasty/index.html'),
        vaginoplasty: resolve(__dirname, 'Cosmetic-Gynecology/vaginoplasty/index.html'),
        hymenoplasty: resolve(__dirname, 'Cosmetic-Gynecology/hymenoplasty/index.html'),
        perineoplasty: resolve(__dirname, 'Cosmetic-Gynecology/perineoplasty/index.html'),
        laserVaginalTightening: resolve(__dirname, 'Cosmetic-Gynecology/laser-vaginal-tightening/index.html'),
        vaginalRejuvenation: resolve(__dirname, 'Cosmetic-Gynecology/vaginal-rejuvenation/index.html')
      }
    }
  }
});

