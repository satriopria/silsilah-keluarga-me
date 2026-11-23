const fs = require('fs');
const path = require('path');
const { createCanvas } = require('canvas');

function drawIcon(canvas, size) {
  const ctx = canvas.getContext('2d');

  // Background gradient
  const gradient = ctx.createLinearGradient(0, 0, size, size);
  gradient.addColorStop(0, '#2563eb');
  gradient.addColorStop(1, '#7c3aed');

  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 4, 0, Math.PI * 2);
  ctx.fill();

  // Tree trunk
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  const trunkW = size * 0.12;
  const trunkH = size * 0.25;
  ctx.fillRect(size / 2 - trunkW / 2, size / 2 + size * 0.1, trunkW, trunkH);

  // Leaves
  ctx.beginPath();
  ctx.arc(size / 2, size / 2 - size * 0.05, size * 0.28, 0, Math.PI * 2);
  ctx.fill();

  // Center person
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2 - size * 0.05, size * 0.1, 0, Math.PI * 2);
  ctx.fill();

  // Two children
  ctx.beginPath();
  ctx.arc(size / 2 - size * 0.18, size / 2 + size * 0.15, size * 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(size / 2 + size * 0.18, size / 2 + size * 0.15, size * 0.06, 0, Math.PI * 2);
  ctx.fill();
}

const sizes = [192, 512];
const publicDir = path.join(__dirname, '..', 'public');

if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true });
}

for (const size of sizes) {
  const canvas = createCanvas(size, size);
  drawIcon(canvas, size);

  const buffer = canvas.toBuffer('image/png');
  const outputPath = path.join(publicDir, `pwa-${size}x${size}.png`);
  fs.writeFileSync(outputPath, buffer);
  console.log(`Generated: ${outputPath}`);
}

console.log('\nDone! Icons saved to public/ folder.');