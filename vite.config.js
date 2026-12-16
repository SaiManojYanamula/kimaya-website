import { defineConfig } from 'vite';
import { resolve, dirname, relative } from 'path';
import { readFileSync, writeFileSync, copyFileSync, mkdirSync, existsSync, readdirSync, statSync } from 'fs';

// ── Search-engine indexing (see MIGRATION.md) ─────────────────────────
// Indexing is OFF for every build — local, preview AND production
// (including temporary *.vercel.app production deployments) — unless the
// build environment sets KIMAYA_ALLOW_INDEXING=true exactly. Without it,
// every page gets <meta name="robots" content="noindex, nofollow"> and
// robots.txt disallows crawling. Set it ONLY on the Production environment
// at the approved kimayahospitals.com cutover.
const allowIndexing = process.env.KIMAYA_ALLOW_INDEXING === 'true';

// ── Meta Pixel (hospital marketing team, pixel 1212215524819862) ─────
// Added to all 32 pages on Vercel Production builds only, so preview and
// local test visits never reach the marketing data. The script goes just
// before </head> (meta-pixel-head.html). Its <noscript><img> fallback
// goes right after <body> (meta-pixel-noscript.html): an <img> inside
// <head> is invalid HTML and makes browsers close <head> early, which
// would push the page's own title/meta/stylesheets out of it.
const metaPixelEnabled = process.env.VERCEL_ENV === 'production';

// Default doctor pre-selected on each treatment category's appointment form.
// Hysteroscopy is not listed yet: it keeps the first option (pending decision).
const TREATMENT_DEFAULT_DOCTORS = {
  fertility: 'Dr. Samhitha Alukur',
  cosmetic: 'Dr. Samhitha Alukur',
  laparoscopy: 'Dr. Juhul Patel'
};

// Paths under assets/ that must not be published (see MIGRATION.md):
// the previous vendor's scraped Drupal CSS/JS bundles (Nova IVF theme,
// hard-coded novaivffertility.com / CloudFront URLs), Drupal leftovers and
// an unprocessed HTML partial (raw ROOT_PATH placeholders) — plus every
// path listed in deploy-excluded-assets.txt (unreferenced files carried
// over from the Nova IVF site). Files stay in the repository; they are
// only left out of dist/.
const EXCLUDED_ASSET_PATHS = [
  'css',
  'js',
  'sites',
  'home-page/section-image-buttons.html',
  'home-page/section-image-buttons.css',
  ...readFileSync(resolve(__dirname, 'deploy-excluded-assets.txt'), 'utf-8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
];

function copyDir(src, dest, exclude = []) {
  if (!existsSync(src)) return;
  if (exclude.includes(src)) return;
  const stats = statSync(src);
  if (stats.isDirectory()) {
    if (!existsSync(dest)) {
      mkdirSync(dest, { recursive: true });
    }
    const files = readdirSync(src);
    for (const file of files) {
      copyDir(resolve(src, file), resolve(dest, file), exclude);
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

      // Read header.html, footer.html and welcome.html
      let headerContent = readFileSync(resolve(rootDir, 'header.html'), 'utf-8');
      let footerContent = readFileSync(resolve(rootDir, 'footer.html'), 'utf-8');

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

      // Treatment pages: "Why Choose Kimaya" for the page's category, then the
      // shared "Book an Appointment" form (see treatment-extras/).
      newHtml = newHtml.replace(/<!--\s*TREATMENT_EXTRAS:([a-z]+)\s*-->/g, (match, category) => {
        const whyPath = resolve(rootDir, 'treatment-extras', `why-kimaya-${category}.html`);
        if (!existsSync(whyPath)) throw new Error(`Unknown TREATMENT_EXTRAS category "${category}" in ${ctx.filename}`);
        const why = readFileSync(whyPath, 'utf-8');
        let appt = readFileSync(resolve(rootDir, 'treatment-extras', 'appointment-section.html'), 'utf-8');
        // Treatment-specific default doctor (patients can still pick either).
        // Categories not listed keep the first option as before.
        const defaultDoctor = TREATMENT_DEFAULT_DOCTORS[category];
        if (defaultDoctor) {
          const option = `<option value="${defaultDoctor}">`;
          if (!appt.includes(option)) throw new Error(`Default doctor "${defaultDoctor}" is not an option in appointment-section.html`);
          appt = appt.replace(option, `<option value="${defaultDoctor}" selected>`)
            .replace('DEFAULT_DOCTOR_ATTR', `data-default-doctor="${defaultDoctor}"`);
        } else {
          appt = appt.replace(' DEFAULT_DOCTOR_ATTR', '');
        }
        return (why + '\n' + appt).replace(/ROOT_PATH/g, relativePath);
      });

      if (metaPixelEnabled) {
        const pixelHead = readFileSync(resolve(rootDir, 'meta-pixel-head.html'), 'utf-8');
        const pixelNoscript = readFileSync(resolve(rootDir, 'meta-pixel-noscript.html'), 'utf-8');
        newHtml = newHtml.replace(/<\/head>/i, pixelHead + '</head>');
        newHtml = newHtml.replace(/<body([^>]*)>/i, (m) => m + '\n' + pixelNoscript);
      }

      if (!allowIndexing) {
        const noindex = '<meta name="robots" content="noindex, nofollow">';
        if (/<meta\s+name="robots"[^>]*>/i.test(newHtml)) {
          newHtml = newHtml.replace(/<meta\s+name="robots"[^>]*>/gi, noindex);
        } else {
          newHtml = newHtml.replace(/<head>/i, '<head>\n  ' + noindex);
        }
      }

      return newHtml;
    },
    closeBundle() {
      const rootDir = resolve(__dirname);
      const distDir = resolve(rootDir, 'dist');
      
      // Copy images and assets directories to build output (dist) so that
      // dynamically injected/referenced paths work correctly.
      copyDir(resolve(rootDir, 'images'), resolve(distDir, 'images'));
      copyDir(
        resolve(rootDir, 'assets'),
        resolve(distDir, 'assets'),
        EXCLUDED_ASSET_PATHS.map((p) => resolve(rootDir, 'assets', p))
      );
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

      if (!allowIndexing) {
        writeFileSync(
          resolve(distDir, 'robots.txt'),
          '# Indexing disabled for this build (KIMAYA_ALLOW_INDEXING is not "true"; see MIGRATION.md)\nUser-agent: *\nDisallow: /\n'
        );
      }
    }
  };
}

// Keep og:image / twitter:image values exactly as authored. Vite 5+
// rewrites these meta tags into hashed /assets/ URLs, which would silently
// change the social-share metadata production serves today. Vite skips
// (and then strips) any element carrying `vite-ignore`; this must run in
// an `order: 'pre'` hook, i.e. before Vite's own HTML asset processing.
function preserveSocialImageMetaPlugin() {
  return {
    name: 'preserve-social-image-meta',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return html.replace(
          /<meta(?=[^>]*\b(?:property|name)="(?:og:image(?::url|:secure_url)?|twitter:image)")(?![^>]*\bvite-ignore\b)/gi,
          '<meta vite-ignore'
        );
      }
    }
  };
}

export default defineConfig({
  plugins: [preserveSocialImageMetaPlugin(), htmlSectionLoaderPlugin()],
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
