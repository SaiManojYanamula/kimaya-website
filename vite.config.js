import { resolve } from 'path'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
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
      },
    },
  },
})
