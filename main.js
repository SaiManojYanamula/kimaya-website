// Compatibility shim — kept so the other pages (still on the old
// root-level ../main.js / ../../main.js references) keep working
// unchanged. The real entry point now lives at src/scripts/main.js,
// split into one module per feature. New pages should link
// src/scripts/main.js directly; this file can be deleted once every
// page's <script> is updated to do so.
import './src/scripts/main.js';
