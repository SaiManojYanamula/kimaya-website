import { defineConfig } from 'vite';
import { resolve, dirname, relative } from 'path';
import { readFileSync, copyFileSync, mkdirSync, existsSync, readdirSync, statSync } from 'fs';

function copyDir(src, dest) {
  if (!existsSync(src)) return;
  const stats = statSync(src);
  if (stats.isDirectory()) {
    if (!existsSync(dest)) {
      mkdirSync(dest, { recursive: true });
    }
    const files = readdirSync(src);
    for (const file of files) {
      copyDir(resolve(src, file), resolve(dest, file));
    }
  } else {
    const destDir = dirname(dest);
    if (!existsSync(destDir)) {
      mkdirSync(destDir, { recursive: true });
    }
    copyFileSync(src, dest);
  }
}

function htmlSectionLoaderPlugin() {
  return {
    name: 'html-section-loader',
    enforce: 'pre',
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

      // Read header.html, footer.html, welcome.html and the GTM head snippet
      let headerContent = readFileSync(resolve(rootDir, 'header.html'), 'utf-8');
      let footerContent = readFileSync(resolve(rootDir, 'footer.html'), 'utf-8');
      const gtmHeadContent = readFileSync(resolve(rootDir, 'gtm-head.html'), 'utf-8');
      const metaPixelHeadContent = readFileSync(resolve(rootDir, 'meta-pixel-head.html'), 'utf-8');
      
      let welcomeContent = '';
      const welcomePath = resolve(rootDir, 'home-page', 'welcome', 'welcome.html');
      if (existsSync(welcomePath)) {
        welcomeContent = readFileSync(welcomePath, 'utf-8');
        welcomeContent = welcomeContent.replace(/ROOT_PATH/g, relativePath);
      }

      // Replace ROOT_PATH placeholder in header and footer content with correct relative path
      headerContent = headerContent.replace(/ROOT_PATH/g, relativePath);
      footerContent = footerContent.replace(/ROOT_PATH/g, relativePath);

      // Inject into html placeholders
      let newHtml = html;
      newHtml = newHtml.replace(/<!--\s*HEADER_PLACEHOLDER\s*-->/g, headerContent);
      newHtml = newHtml.replace(/<!--\s*FOOTER_PLACEHOLDER\s*-->/g, footerContent);
      newHtml = newHtml.replace(/<!--\s*WELCOME_PLACEHOLDER\s*-->/g, welcomeContent);

      // Inject the analytics/pixel snippets as high in <head> as possible,
      // on every page. Meta's own install puts its <noscript><img> in <head>
      // too, but an <img> there is non-conforming and makes the browser
      // implicitly open <body> early - which would push this page's own
      // title/meta/stylesheets out of <head>. So the pixel's <noscript>
      // fallback lives in header.html instead, right after <body>.
      newHtml = newHtml.replace(/<head>/i, '<head>\n' + gtmHeadContent + metaPixelHeadContent);

      return newHtml;
    },
    closeBundle() {
      const rootDir = resolve(__dirname);
      const distDir = resolve(rootDir, 'dist');
      
      // Copy images and assets directories to build output (dist) so that
      // dynamically injected/referenced paths work correctly.
      copyDir(resolve(rootDir, 'images'), resolve(distDir, 'images'));
      copyDir(resolve(rootDir, 'assets'), resolve(distDir, 'assets'));
      copyDir(resolve(rootDir, 'doctor-content'), resolve(distDir, 'doctor-content'));

      // Root-level static files (Search Console verification, robots.txt,
      // sitemap.xml) must be served unprocessed from the site root — they
      // aren't picked up by the build otherwise.
      const rootStaticFiles = ['google2ac9f1ce78592fad.html', 'robots.txt', 'sitemap.xml'];
      for (const file of rootStaticFiles) {
        const src = resolve(rootDir, file);
        if (existsSync(src)) {
          copyFileSync(src, resolve(distDir, file));
        }
      }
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
        lapHysterectomy: resolve(__dirname, 'laparoscopy/hysterectomy/index.html'),
        lapEndometriosis: resolve(__dirname, 'laparoscopy/endometriosis/index.html'),
        lapOvarianCysts: resolve(__dirname, 'laparoscopy/ovarian-cysts/index.html'),
        lapUterineFibroid: resolve(__dirname, 'laparoscopy/uterine-fibroid/index.html'),
        lapUrogynecology: resolve(__dirname, 'laparoscopy/urogynecology/index.html'),
        lapProlapseUterus: resolve(__dirname, 'laparoscopy/prolapse-uterus/index.html'),
        lapUrineIncontinence: resolve(__dirname, 'laparoscopy/urine-incontinence/index.html'),
        lapPelvicReconstruction: resolve(__dirname, 'laparoscopy/pelvic-reconstruction/index.html'),
        lapMullerianAnomalies: resolve(__dirname, 'laparoscopy/mullerian-anomalies/index.html'),
        lapGynecCancers: resolve(__dirname, 'laparoscopy/gynec-cancers/index.html'),
        cgLaserVaginalRejuvenation: resolve(__dirname, 'cosmetic-gynecology-cg/laser-vaginal-rejuvenation/index.html'),
        cgElectromagneticKegelChair: resolve(__dirname, 'cosmetic-gynecology-cg/electromagnetic-kegel-chair/index.html'),
        cgPrpLabialAugmentation: resolve(__dirname, 'cosmetic-gynecology-cg/prp-labial-augmentation/index.html'),
        cgLabioplasty: resolve(__dirname, 'cosmetic-gynecology-cg/labioplasty/index.html'),
        cgHymenoplasty: resolve(__dirname, 'cosmetic-gynecology-cg/hymenoplasty/index.html'),
        cgClitoralHoodReduction: resolve(__dirname, 'cosmetic-gynecology-cg/clitoral-hood-reduction/index.html'),
        cgOShotTreatment: resolve(__dirname, 'cosmetic-gynecology-cg/o-shot-g-shot-treatment/index.html'),
        cgGShotTreatment: resolve(__dirname, 'cosmetic-gynecology-cg/g-shot-treatment/index.html'),
        cgLowLibido: resolve(__dirname, 'cosmetic-gynecology-cg/low-libido/index.html'),
        cgVaginismus: resolve(__dirname, 'cosmetic-gynecology-cg/vaginismus/index.html')
      }
    }
  }
});
