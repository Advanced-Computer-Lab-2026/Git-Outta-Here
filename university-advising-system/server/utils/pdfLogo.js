// Requirements: 56, 94 — university logo and top stripe on the generated PDFs

const fs = require('fs');
const path = require('path');

const LOGO_PATH = path.join(__dirname, '..', 'assets', 'guc.png');
const LOGO_W = 44;
const LOGO_H = Math.round((LOGO_W * 219) / 250); // guc.png is 250 x 219

/**
 * Draws the university logo at the top right of the current page, inside the right margin line.
 * Silently does nothing if the image file is missing, so a PDF is never blocked by the logo.
 */
function drawLogo(doc, { top = 30 } = {}) {
  if (!fs.existsSync(LOGO_PATH)) return;
  const x = doc.page.width - doc.page.margins.right - LOGO_W;
  doc.image(LOGO_PATH, x, top, { width: LOGO_W });
}

const STRIPE_COLORS = ['#171717', '#b91c1c', '#e2be42']; // black, red, gold
const STRIPE_H = 6;

/** Draws the black / red / gold stripe across the very top of the current page, left to right. */
function drawStripe(doc) {
  const third = doc.page.width / 3;
  STRIPE_COLORS.forEach((color, i) => {
    doc.rect(third * i, 0, third, STRIPE_H).fill(color);
  });
}

module.exports = { drawLogo, drawStripe, LOGO_H };
