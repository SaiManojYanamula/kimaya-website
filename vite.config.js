import { defineConfig } from 'vite';
import { resolve, dirname, relative } from 'path';
import { readFileSync } from 'fs';

function htmlSectionLoaderPlugin() {
  return {
    name: 'html-section-loader',
    transformIndexHtml(html, ctx) {
      let htmlPath = resolve(ctx.filename);
      let rootDir = resolve(__dirname);
      
      // Normalize drive letters to uppercase on Windows to avoid path.relative bug
      if (process.platform === 'win32') {
        if (htmlPath.charAt(1) === ':') {
          htmlPath = htmlPath.charAt(0).toUpperCase() + htmlPath.slice(1);
        }
        if (rootDir.charAt(1) === ':') {
          rootDir = rootDir.charAt(0).toUpperCase() + rootDir.slice(1);
        }
      }

      let relativePath = relative(dirname(htmlPath), rootDir).replace(/\\/g, '/');
      
      if (relativePath === '') {
        relativePath = '.';
      }

      // Read header.html and footer.html
      let headerContent = readFileSync(resolve(rootDir, 'header.html'), 'utf-8');
      let footerContent = readFileSync(resolve(rootDir, 'footer.html'), 'utf-8');

      // Replace ROOT_PATH placeholder in header and footer content with correct relative path
      headerContent = headerContent.replace(/ROOT_PATH/g, relativePath);
      footerContent = footerContent.replace(/ROOT_PATH/g, relativePath);

      // Inject into html placeholders
      let newHtml = html;
      newHtml = newHtml.replace(/<!--\s*HEADER_PLACEHOLDER\s*-->/g, headerContent);
      newHtml = newHtml.replace(/<!--\s*FOOTER_PLACEHOLDER\s*-->/g, footerContent);

      return newHtml;
    }
  };
}

export default defineConfig({
  plugins: [htmlSectionLoaderPlugin()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        doctors: resolve(__dirname, 'doctors/index.html'),
        polypRemoval: resolve(__dirname, 'hysteroscopy/polyp-removal/index.html'),
        submucousFibroid: resolve(__dirname, 'hysteroscopy/submucous-fibroid-removal/index.html'),
        septumRemoval: resolve(__dirname, 'hysteroscopy/septum-removal/index.html'),
        ashermansSyndrome: resolve(__dirname, 'hysteroscopy/ashermans-syndrome/index.html'),
        tcre: resolve(__dirname, 'hysteroscopy/tcre/index.html'),
        infertilityAssessment: resolve(__dirname, 'fertility-help/infertility-assessment/index.html'),
        ivfTreatment: resolve(__dirname, 'fertility-help/ivf-treatment/index.html'),
        icsiTreatment: resolve(__dirname, 'fertility-help/icsi-treatment/index.html'),
        geneticTestingPgt: resolve(__dirname, 'fertility-help/genetic-testing-pgt/index.html'),
        freezingEmbryo: resolve(__dirname, 'fertility-help/freezing-embryo-egg-or-sperm/index.html'),
        lapHysterectomy: resolve(__dirname, 'Laparoscopy/hysterectomy/index.html'),
        lapEndometriosis: resolve(__dirname, 'Laparoscopy/endometriosis/index.html'),
        lapOvarianCysts: resolve(__dirname, 'Laparoscopy/ovarian-cysts/index.html'),
        lapUterineFibroid: resolve(__dirname, 'Laparoscopy/uterine-fibroid/index.html'),
        lapUrogynecology: resolve(__dirname, 'Laparoscopy/urogynecology/index.html'),
        lapProlapseUterus: resolve(__dirname, 'Laparoscopy/prolapse-uterus/index.html'),
        lapUrineIncontinence: resolve(__dirname, 'Laparoscopy/urine-incontinence/index.html'),
        lapPelvicReconstruction: resolve(__dirname, 'Laparoscopy/pelvic-reconstruction/index.html'),
        lapMullerianAnomalies: resolve(__dirname, 'Laparoscopy/mullerian-anomalies/index.html'),
        lapGynecCancers: resolve(__dirname, 'Laparoscopy/gynec-cancers/index.html')
      }
    }
  }
});
