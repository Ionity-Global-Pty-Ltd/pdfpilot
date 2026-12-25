/* Generates tests/fixtures/*.pdf with selectable text, distinct pages, and a link annotation. */
const { PDFDocument, StandardFonts, rgb } = require('../app/node_modules/pdf-lib');
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, 'fixtures');

(async () => {
  // simple.pdf: 3 pages, text + title
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  doc.setTitle('PDFPilot test document');
  doc.setSubject('Selectable text across three pages');
  for (let i = 1; i <= 3; i++) {
    const p = doc.addPage([595.28, 841.89]);
    p.drawRectangle({ x: 0, y: 811.89, width: 595.28, height: 30, color: rgb(0.34, 0.27, 0.89) });
    p.drawText('PDFPilot Test Document', { x: 48, y: 740, size: 26, font: bold, color: rgb(0.08, 0.09, 0.14) });
    p.drawText(`Page ${i} of 3`, { x: 48, y: 700, size: 16, font, color: rgb(0.35, 0.38, 0.46) });
    p.drawText('The quick brown fox jumps over the lazy dog while PDFPilot signs, compresses and converts.', { x: 48, y: 660, size: 11, font });
    p.drawText(`Signature line (page ${i}): ______________________________`, { x: 48, y: 120, size: 11, font });
    if (i === 1) {
      p.drawText('Invoice Number INV-1042   Amount R 1 250.00   VAT 15%', { x: 48, y: 620, size: 11, font });
    }
  }
  fs.writeFileSync(path.join(OUT, 'simple.pdf'), await doc.save());

  // second.pdf: 2 pages for merging
  const two = await PDFDocument.create();
  const f2 = await two.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 2; i++) {
    const p = two.addPage([420, 595]);
    p.drawText(`SECOND DOCUMENT - APPENDIX ${i}`, { x: 40, y: 500, size: 18, font: f2 });
    p.drawText('Merged content for the PDFPilot merge test.', { x: 40, y: 460, size: 11, font: f2 });
  }
  fs.writeFileSync(path.join(OUT, 'second.pdf'), await two.save());

  // scanned-like.pdf: one page with a rendered image and no text layer (for "no text" detection)
  const img = fs.readFileSync(path.join(OUT, 'sample.jpg'));
  const scan = await PDFDocument.create();
  const jpg = await scan.embedJpg(img);
  const sp = scan.addPage([595.28, 841.89]);
  sp.drawImage(jpg, { x: 40, y: 300, width: 515, height: 343 });
  fs.writeFileSync(path.join(OUT, 'scan.pdf'), await scan.save());

  console.log('pdfs written', fs.readdirSync(OUT));
})();
