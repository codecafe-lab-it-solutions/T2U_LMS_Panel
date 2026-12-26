import jsPDF from 'jspdf';
import qrcode from 'qrcode-generator';
import { formatDate } from './date';

export interface CertificatePdfData {
  certificateNo: string;
  studentName: string;
  courseTitle: string;
  issuedAt: string;
  verifyUrl: string;
}

// Positions below are pixels of the blank design, public/images/certificate-template.webp.
const WIDTH = 1536;
const HEIGHT = 1024;
const SCALE = 2;

async function loadFont(family: string, file: string) {
  document.fonts.add(await new FontFace(family, `url(/fonts/${file})`).load());
}

async function loadImage(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

// Drawn on a canvas rather than through downloadPdf.ts: html2canvas drops the script font.
export async function downloadCertificatePdf(c: CertificatePdfData): Promise<void> {
  const [template] = await Promise.all([
    loadImage('/images/certificate-template.webp'),
    loadFont('CertScript', 'great-vibes.woff2'),
    loadFont('CertSans', 'figtree-bold.woff2'),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH * SCALE;
  canvas.height = HEIGHT * SCALE;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(SCALE, SCALE);
  ctx.drawImage(template, 0, 0, WIDTH, HEIGHT);
  ctx.textAlign = 'center';

  // Centered on x, shrunk when needed so long names and titles stay on one line.
  const write = (text: string, x: number, baseline: number, size: number, maxWidth: number, font: string, color: string) => {
    ctx.fillStyle = color;
    ctx.font = `${size}px ${font}`;
    const width = ctx.measureText(text).width;
    if (width > maxWidth) ctx.font = `${size * maxWidth / width}px ${font}`;
    ctx.fillText(text, x, baseline);
  };
  write(c.studentName, 821, 490, 112, 840, 'CertScript, cursive', '#3b1390');
  write(c.courseTitle, 804, 626, 43, 880, 'CertSans, sans-serif', '#4a16a0');
  write(formatDate(c.issuedAt), 413, 881, 31, 210, 'CertSans, sans-serif', '#4a16a0');
  write(c.certificateNo, 741, 863, 27, 262, 'CertSans, sans-serif', '#0d0b33');

  const qr = qrcode(0, 'M');
  qr.addData(c.verifyUrl);
  qr.make();
  const count = qr.getModuleCount();
  const cell = 116 / count;
  ctx.fillStyle = '#0d0b33';
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      // Slight overlap hides hairline gaps between cells.
      if (qr.isDark(row, col)) ctx.fillRect(989 + col * cell, 764 + row * cell, cell + 0.2, cell + 0.2);
    }
  }

  const pdf = new jsPDF({ unit: 'px', format: [WIDTH, HEIGHT], orientation: 'landscape' });
  pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, WIDTH, HEIGHT);
  pdf.save(`${c.certificateNo}.pdf`);
}
