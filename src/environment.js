const PALETTE = Object.freeze({
  void: '#0b100d',
  wall: '#151d18',
  wallLight: '#27332a',
  steel: '#354138',
  steelLight: '#657266',
  steelDark: '#202922',
  amber: '#e3a64d',
  amberDim: '#8f6837',
  cyan: '#69c9c3',
  grain: '#be8a3f',
  grainLight: '#e1b65f',
});

function fillLinear(ctx, x, y, width, height, stops, vertical = false) {
  const gradient = vertical
    ? ctx.createLinearGradient(x, y, x, y + height)
    : ctx.createLinearGradient(x, y, x + width, y);
  for (const [position, color] of stops) gradient.addColorStop(position, color);
  return gradient;
}

function drawBackground(ctx) {
  ctx.fillStyle = fillLinear(ctx, 0, 0, 0, 600, [
    [0, '#1a241c'], [0.45, '#111813'], [1, PALETTE.void],
  ], true);
  ctx.fillRect(0, 0, 960, 600);

  const chamberGlow = ctx.createRadialGradient(480, 240, 20, 480, 240, 530);
  chamberGlow.addColorStop(0, 'rgba(112, 130, 87, 0.16)');
  chamberGlow.addColorStop(0.62, 'rgba(66, 83, 63, 0.045)');
  chamberGlow.addColorStop(1, 'rgba(4, 8, 6, 0.46)');
  ctx.fillStyle = chamberGlow;
  ctx.fillRect(0, 0, 960, 600);

  // Riveted wall panels, suspended girders and soft industrial work lights.
  ctx.fillStyle = 'rgba(5, 8, 6, 0.28)';
  for (let x = 0; x < 960; x += 160) {
    ctx.fillRect(x + 4, 0, 1, 420);
    ctx.fillStyle = 'rgba(86, 101, 83, 0.055)';
    ctx.fillRect(x + 6, 0, 146, 396);
    ctx.fillStyle = 'rgba(5, 8, 6, 0.28)';
    for (const y of [32, 116, 202, 288, 374]) drawRivet(ctx, x + 13, y, 1.2, '#748170', 0.3);
  }

  ctx.fillStyle = '#202b22';
  ctx.fillRect(0, 58, 960, 9);
  ctx.fillStyle = '#536153';
  ctx.globalAlpha = 0.45;
  ctx.fillRect(0, 58, 960, 1);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#111711';
  ctx.fillRect(0, 67, 960, 8);

  drawTruss(ctx, 0, 89, 960, 56, 'rgba(103, 121, 103, 0.25)');
  drawLamp(ctx, 174, 77, PALETTE.amber, 0.3);
  drawLamp(ctx, 480, 77, PALETTE.cyan, 0.24);
  drawLamp(ctx, 786, 77, PALETTE.amber, 0.3);

  // Distant tank crowns establish scale behind the main vessels.
  drawSilo(ctx, { x: -14, y: 130, width: 138, height: 280, distant: true, grainWindow: false });
  drawSilo(ctx, { x: 835, y: 115, width: 142, height: 298, distant: true, grainWindow: false });
}

function drawMidground(ctx) {
  // Large bins and smaller elevated storage vessels frame the dark central chamber.
  drawSilo(ctx, { x: 35, y: 152, width: 205, height: 355, grainWindow: true, grainLevel: 0.62, label: 'BIN 04' });
  drawSilo(ctx, { x: 730, y: 143, width: 194, height: 364, grainWindow: true, grainLevel: 0.43, label: 'BIN 07' });
  drawSilo(ctx, { x: 285, y: 206, width: 108, height: 242, distant: true, grainWindow: true, grainLevel: 0.71 });
  drawSilo(ctx, { x: 572, y: 197, width: 120, height: 251, distant: true, grainWindow: true, grainLevel: 0.56 });

  drawPipeRun(ctx, [[0, 178], [258, 178], [276, 196], [407, 196]], 13, '#3d4940');
  drawPipeRun(ctx, [[553, 181], [691, 181], [710, 164], [960, 164]], 11, '#465148');
  drawPipeRun(ctx, [[82, 120], [82, 101], [627, 101], [627, 158]], 8, '#596358');
  drawValve(ctx, 625, 101);
  drawPipeFlange(ctx, 258, 178, 13);
  drawPipeFlange(ctx, 691, 181, 12);

  drawCatwalk(ctx, 0, 302, 312, 24);
  drawCatwalk(ctx, 648, 282, 312, 24);
  drawCatwalk(ctx, 0, 407, 960, 24, { centralGap: [390, 570] });
  drawCatwalk(ctx, 184, 488, 592, 23, { rails: false });

  drawConveyor(ctx, 238, 345, 238, -65, 33);
  drawConveyor(ctx, 496, 356, 228, 58, 32);

  drawSiloChute(ctx, 259, 428, 72, 103, 'N');
  drawSiloChute(ctx, 626, 428, 72, 103, 'S');
}

function drawForeground(ctx) {
  // Primary support columns and cross-bracing create a strong foreground frame.
  drawSteelBeam(ctx, 18, 260, 31, 340, 'vertical');
  drawSteelBeam(ctx, 911, 246, 31, 354, 'vertical');
  drawTruss(ctx, 0, 529, 960, 36, 'rgba(91, 108, 94, 0.58)');
  drawDiagonalBrace(ctx, 45, 500, 169, 598, '#3b463d');
  drawDiagonalBrace(ctx, 915, 495, 787, 598, '#3b463d');

  // Foreground edge channel and riveted floor plates.
  ctx.fillStyle = fillLinear(ctx, 0, 554, 0, 46, [[0, '#303b32'], [0.15, '#1c251e'], [1, '#101611']], true);
  ctx.fillRect(0, 554, 960, 46);
  ctx.fillStyle = '#5f694f';
  ctx.globalAlpha = 0.52;
  ctx.fillRect(0, 554, 960, 2);
  ctx.globalAlpha = 1;
  for (let x = 28; x < 960; x += 48) {
    drawRivet(ctx, x, 582, 1.6, '#7b8778', 0.56);
    ctx.fillStyle = 'rgba(124, 139, 121, 0.11)';
    ctx.fillRect(x + 7, 570, 30, 1);
  }

  drawGrainPile(ctx, 0, 566, 250, 34, 0.7);
  drawGrainPile(ctx, 710, 571, 250, 29, 0.42);
  drawAugerScrew(ctx, 481, 508, 180, 17);
  drawAugerMachine(ctx, 736, 470);
}

function drawSilo(ctx, { x, y, width, height, distant = false, grainWindow = false, grainLevel = 0.5, label = '' }) {
  const alpha = distant ? 0.62 : 1;
  const capHeight = Math.max(15, width * 0.12);
  const inset = width * 0.08;
  const bodyX = x + inset;
  const bodyWidth = width - inset * 2;
  const bodyTop = y + capHeight * 0.43;
  const bodyBottom = y + height - capHeight * 0.63;

  ctx.save();
  ctx.globalAlpha *= alpha;

  ctx.beginPath();
  ctx.moveTo(bodyX, bodyTop + 2);
  ctx.quadraticCurveTo(bodyX, bodyTop - capHeight * 0.12, x, y + capHeight * 0.48);
  ctx.quadraticCurveTo(x, y, x + width / 2, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + capHeight * 0.48);
  ctx.quadraticCurveTo(x + width - inset, bodyTop - capHeight * 0.12, x + width - inset, bodyTop + 2);
  ctx.lineTo(x + width - inset, bodyBottom);
  ctx.quadraticCurveTo(x + width - inset, bodyBottom + capHeight * 0.55, x + width - inset - 7, bodyBottom + capHeight * 0.6);
  ctx.lineTo(bodyX + 7, bodyBottom + capHeight * 0.6);
  ctx.quadraticCurveTo(bodyX, bodyBottom + capHeight * 0.55, bodyX, bodyBottom);
  ctx.closePath();

  ctx.fillStyle = fillLinear(ctx, bodyX, bodyTop, bodyWidth, bodyBottom - bodyTop, [
    [0, '#667267'], [0.11, '#354238'], [0.38, '#202a22'], [0.76, '#18211b'], [1, '#455147'],
  ]);
  ctx.fill();
  ctx.strokeStyle = '#899285';
  ctx.globalAlpha *= 0.48;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.globalAlpha = alpha;

  // Raised vertical corrugations and bright outer seams give the shells metal depth.
  ctx.save();
  ctx.beginPath();
  ctx.rect(bodyX + 2, bodyTop + 4, bodyWidth - 4, bodyBottom - bodyTop - 4);
  ctx.clip();
  for (let ribX = bodyX + 8; ribX < bodyX + bodyWidth - 5; ribX += Math.max(10, width * 0.095)) {
    ctx.strokeStyle = 'rgba(153, 166, 149, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ribX, bodyTop + 5);
    ctx.lineTo(ribX, bodyBottom);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(5, 9, 6, 0.28)';
    ctx.beginPath();
    ctx.moveTo(ribX + 3, bodyTop + 5);
    ctx.lineTo(ribX + 3, bodyBottom);
    ctx.stroke();
  }
  ctx.restore();

  for (const bandY of [bodyTop + 12, bodyTop + (bodyBottom - bodyTop) * 0.51, bodyBottom - 8]) {
    ctx.fillStyle = fillLinear(ctx, bodyX, bandY, bodyWidth, 6, [[0, '#566257'], [0.5, '#242e26'], [1, '#566257']]);
    ctx.fillRect(bodyX, bandY, bodyWidth, 6);
    ctx.fillStyle = 'rgba(188, 198, 180, 0.44)';
    ctx.fillRect(bodyX, bandY, bodyWidth, 1);
    for (let rivetX = bodyX + 8; rivetX < bodyX + bodyWidth - 4; rivetX += 19) drawRivet(ctx, rivetX, bandY + 3, 1.1, '#b4bdad', 0.48);
  }

  // Domed roof, cap ring, inspection hatch and understated serial plaque.
  ctx.fillStyle = fillLinear(ctx, x, y, width, capHeight, [[0, '#667268'], [0.45, '#39463b'], [1, '#222d25']], true);
  ctx.beginPath();
  ctx.ellipse(x + width / 2, y + capHeight * 0.46, width / 2, capHeight * 0.46, 0, Math.PI, Math.PI * 2);
  ctx.lineTo(x + width, y + capHeight * 0.61);
  ctx.ellipse(x + width / 2, y + capHeight * 0.61, width / 2, capHeight * 0.31, 0, 0, Math.PI, true);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(168, 180, 162, 0.56)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#788475';
  ctx.fillRect(x + width * 0.34, y + capHeight * 0.18, width * 0.32, 3);
  ctx.fillStyle = '#151c17';
  ctx.fillRect(x + width * 0.45, y + capHeight * 0.08, width * 0.1, capHeight * 0.15);

  ctx.fillStyle = fillLinear(ctx, bodyX - 3, bodyBottom + 3, bodyWidth + 6, 11, [[0, '#687368'], [0.42, '#303b32'], [1, '#1b231d']], true);
  ctx.fillRect(bodyX - 3, bodyBottom + 3, bodyWidth + 6, 11);
  ctx.fillStyle = 'rgba(181, 192, 176, 0.56)';
  ctx.fillRect(bodyX - 3, bodyBottom + 3, bodyWidth + 6, 1);

  if (grainWindow) drawGrainWindow(ctx, bodyX + bodyWidth * 0.68, bodyTop + (bodyBottom - bodyTop) * 0.37, bodyWidth * 0.16, (bodyBottom - bodyTop) * 0.3, grainLevel);
  if (label) drawSiloPlaque(ctx, bodyX + bodyWidth * 0.1, bodyTop + (bodyBottom - bodyTop) * 0.36, label);

  drawRivet(ctx, x + width * 0.13, y + capHeight * 0.57, 1.4, PALETTE.amber, 0.55);
  drawRivet(ctx, x + width * 0.87, y + capHeight * 0.57, 1.4, PALETTE.amber, 0.55);
  ctx.restore();
}

function drawGrainWindow(ctx, x, y, width, height, level) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, width / 2);
  ctx.clip();
  ctx.fillStyle = '#121812';
  ctx.fillRect(x, y, width, height);
  const fillHeight = height * Math.max(0, Math.min(1, level));
  const grainY = y + height - fillHeight;
  ctx.fillStyle = fillLinear(ctx, x, grainY, width, fillHeight, [[0, '#d6a34f'], [0.4, '#9d6b32'], [1, '#6d4925']], true);
  ctx.fillRect(x, grainY, width, fillHeight);
  ctx.strokeStyle = 'rgba(255, 217, 134, 0.45)';
  ctx.lineWidth = 1;
  for (let lineY = grainY + 4; lineY < y + height; lineY += 7) {
    ctx.beginPath();
    ctx.moveTo(x - 2, lineY);
    ctx.lineTo(x + width + 2, lineY - 2);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = '#859083';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, width / 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(220, 231, 213, 0.4)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 2, y + 5);
  ctx.lineTo(x + 2, y + height - 5);
  ctx.stroke();
}

function drawSiloPlaque(ctx, x, y, text) {
  ctx.fillStyle = '#171e18';
  ctx.fillRect(x, y, 33, 14);
  ctx.strokeStyle = '#586459';
  ctx.strokeRect(x + 0.5, y + 0.5, 32, 13);
  ctx.fillStyle = '#c0b990';
  ctx.font = '6px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(text, x + 16.5, y + 9.5);
}

function drawCatwalk(ctx, x, y, width, height, { rails = true, centralGap = null } = {}) {
  const sections = centralGap ? [[x, centralGap[0]], [centralGap[1], x + width]] : [[x, x + width]];
  for (const [start, end] of sections) {
    const segmentWidth = end - start;
    ctx.fillStyle = fillLinear(ctx, start, y, segmentWidth, height, [[0, '#687368'], [0.13, '#303c32'], [0.5, '#1d271f'], [0.9, '#455146'], [1, '#202a22']]);
    ctx.fillRect(start, y, segmentWidth, height);
    ctx.fillStyle = '#849082';
    ctx.globalAlpha = 0.62;
    ctx.fillRect(start, y, segmentWidth, 2);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#111712';
    ctx.fillRect(start, y + height - 3, segmentWidth, 3);

    for (let plateX = start + 12; plateX < end; plateX += 28) {
      ctx.fillStyle = 'rgba(182, 193, 176, 0.2)';
      ctx.fillRect(plateX, y + 5, 14, 1);
      drawRivet(ctx, plateX + 2, y + height / 2, 1, '#a2ad9e', 0.55);
    }

    if (rails) {
      ctx.strokeStyle = '#687568';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(start, y - 23);
      ctx.lineTo(end, y - 23);
      ctx.moveTo(start, y - 14);
      ctx.lineTo(end, y - 14);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(153, 166, 150, 0.62)';
      ctx.lineWidth = 1;
      for (let postX = start + 8; postX < end; postX += 30) {
        ctx.beginPath();
        ctx.moveTo(postX, y - 23);
        ctx.lineTo(postX, y);
        ctx.stroke();
      }
    }

    for (let supportX = start + 28; supportX < end; supportX += 84) {
      drawSteelBeam(ctx, supportX, y + height, 10, 45, 'vertical');
      drawDiagonalBrace(ctx, supportX + 5, y + height + 8, supportX + 38, y + height + 43, '#303a31');
    }
  }
}

function drawConveyor(ctx, x, y, width, rise, beltHeight) {
  const angle = Math.atan2(rise, width);
  const length = Math.hypot(width, rise);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  ctx.fillStyle = '#101611';
  ctx.beginPath();
  ctx.roundRect(-3, -beltHeight * 0.52, length + 6, beltHeight, 8);
  ctx.fill();
  ctx.strokeStyle = '#6f7b6e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(4, -beltHeight * 0.52);
  ctx.lineTo(length - 4, -beltHeight * 0.52);
  ctx.moveTo(4, beltHeight * 0.48);
  ctx.lineTo(length - 4, beltHeight * 0.48);
  ctx.stroke();

  ctx.fillStyle = fillLinear(ctx, 0, -beltHeight * 0.35, length, beltHeight * 0.7, [[0, '#39463b'], [0.5, '#1b241d'], [1, '#4a564a']], true);
  ctx.fillRect(5, -beltHeight * 0.35, length - 10, beltHeight * 0.7);
  ctx.strokeStyle = 'rgba(187, 198, 179, 0.27)';
  ctx.lineWidth = 1;
  for (let cleatX = 16; cleatX < length - 10; cleatX += 17) {
    ctx.beginPath();
    ctx.moveTo(cleatX, -beltHeight * 0.3);
    ctx.lineTo(cleatX, beltHeight * 0.3);
    ctx.stroke();
  }
  for (let rollerX = 20; rollerX < length - 15; rollerX += 48) {
    ctx.fillStyle = '#849080';
    ctx.beginPath();
    ctx.arc(rollerX, beltHeight * 0.51, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#182019';
    ctx.beginPath();
    ctx.arc(rollerX, beltHeight * 0.51, 1.5, 0, Math.PI * 2);
    ctx.fill();
    drawSteelBeam(ctx, rollerX - 3, beltHeight * 0.52, 6, 30, 'vertical');
  }

  ctx.strokeStyle = '#a4ad9e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(7, 0, beltHeight * 0.41, Math.PI / 2, Math.PI * 1.5);
  ctx.arc(length - 7, 0, beltHeight * 0.41, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  ctx.restore();
}

function drawPipeRun(ctx, points, diameter, color) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#0c110d';
  ctx.lineWidth = diameter + 7;
  strokePolyline(ctx, points);
  ctx.strokeStyle = color;
  ctx.lineWidth = diameter;
  strokePolyline(ctx, points);
  ctx.strokeStyle = 'rgba(192, 204, 188, 0.38)';
  ctx.lineWidth = Math.max(1, diameter * 0.12);
  const upperPoints = points.map(([x, y]) => [x, y - diameter * 0.25]);
  strokePolyline(ctx, upperPoints);
  for (let index = 1; index < points.length; index += 1) {
    const [x, y] = points[index];
    drawPipeFlange(ctx, x, y, diameter);
  }
}

function strokePolyline(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
  ctx.stroke();
}

function drawPipeFlange(ctx, x, y, diameter) {
  ctx.save();
  ctx.fillStyle = '#566357';
  ctx.strokeStyle = '#111711';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, diameter * 0.78, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(198, 208, 191, 0.58)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, diameter * 0.54, 0, Math.PI * 2);
  ctx.stroke();
  for (let bolt = 0; bolt < 6; bolt += 1) {
    const angle = bolt * Math.PI / 3;
    drawRivet(ctx, x + Math.cos(angle) * diameter * 0.62, y + Math.sin(angle) * diameter * 0.62, 1.1, '#d0d6c7', 0.72);
  }
  ctx.restore();
}

function drawValve(ctx, x, y) {
  ctx.strokeStyle = '#a5aea0';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y - 4);
  ctx.lineTo(x, y - 24);
  ctx.stroke();
  ctx.fillStyle = '#38443a';
  ctx.strokeStyle = '#9aa695';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y - 28, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 5, y - 28);
  ctx.lineTo(x + 5, y - 28);
  ctx.moveTo(x, y - 33);
  ctx.lineTo(x, y - 23);
  ctx.stroke();
}

function drawSiloChute(ctx, x, y, width, height, mark) {
  const upperWidth = width;
  const lowerWidth = width * 0.38;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + upperWidth, y);
  ctx.lineTo(x + width / 2 + lowerWidth / 2, y + height * 0.62);
  ctx.lineTo(x + width / 2 + lowerWidth / 2, y + height);
  ctx.lineTo(x + width / 2 - lowerWidth / 2, y + height);
  ctx.lineTo(x + width / 2 - lowerWidth / 2, y + height * 0.62);
  ctx.closePath();
  ctx.fillStyle = fillLinear(ctx, x, y, width, height, [[0, '#667267'], [0.3, '#354138'], [0.7, '#202922'], [1, '#536052']]);
  ctx.fill();
  ctx.strokeStyle = '#8a9484';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(10, 14, 11, 0.7)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x + 7, y + 7);
  ctx.lineTo(x + width - 7, y + 7);
  ctx.stroke();
  for (let ribY = y + 20; ribY < y + height * 0.6; ribY += 18) {
    const t = (ribY - y) / (height * 0.62);
    const currentWidth = upperWidth - (upperWidth - lowerWidth) * t;
    ctx.strokeStyle = 'rgba(174, 185, 166, 0.32)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + (width - currentWidth) / 2 + 3, ribY);
    ctx.lineTo(x + (width + currentWidth) / 2 - 3, ribY);
    ctx.stroke();
  }

  ctx.fillStyle = '#111711';
  ctx.fillRect(x + width / 2 - lowerWidth / 2 - 5, y + height - 2, lowerWidth + 10, 9);
  ctx.fillStyle = mark === 'N' ? PALETTE.amber : PALETTE.cyan;
  ctx.globalAlpha = 0.75;
  ctx.fillRect(x + width / 2 - 2, y + height - 1, 4, 7);
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawAugerMachine(ctx, x, y) {
  // Bolted gearbox and screw housing; purely decorative in this environment pass.
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#111711';
  ctx.beginPath();
  ctx.roundRect(x + 12, y + 26, 166, 69, 8);
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.fillStyle = fillLinear(ctx, x + 13, y + 22, 164, 66, [[0, '#748071'], [0.2, '#3c493e'], [0.7, '#202a22'], [1, '#536050']], true);
  ctx.beginPath();
  ctx.roundRect(x + 13, y + 22, 164, 66, 7);
  ctx.fill();
  ctx.strokeStyle = '#899584';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = '#1a211b';
  ctx.beginPath();
  ctx.roundRect(x + 28, y + 34, 113, 40, 18);
  ctx.fill();
  ctx.strokeStyle = '#9aa694';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(204, 214, 196, 0.67)';
  ctx.lineWidth = 1.2;
  for (let coilX = x + 43; coilX < x + 128; coilX += 12) {
    ctx.beginPath();
    ctx.ellipse(coilX, y + 54, 8, 16, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = fillLinear(ctx, x + 136, y + 20, 55, 80, [[0, '#778273'], [0.5, '#39453b'], [1, '#172019']]);
  ctx.beginPath();
  ctx.roundRect(x + 140, y + 31, 44, 55, 6);
  ctx.fill();
  ctx.strokeStyle = '#8a9685';
  ctx.stroke();
  ctx.fillStyle = '#1a211b';
  ctx.beginPath();
  ctx.arc(x + 162, y + 58, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#a7b09d';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = '#d3a14d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let angle = 0; angle <= Math.PI * 4; angle += 0.16) {
    const radius = 1 + angle * 1.15;
    const px = x + 162 + Math.cos(angle) * Math.min(radius, 15);
    const py = y + 58 + Math.sin(angle) * Math.min(radius, 15);
    if (angle === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();

  ctx.fillStyle = '#151c16';
  ctx.fillRect(x + 22, y + 88, 150, 10);
  for (const footX of [x + 32, x + 150]) {
    ctx.fillStyle = '#667264';
    ctx.fillRect(footX, y + 88, 12, 17);
    drawRivet(ctx, footX + 6, y + 94, 1.4, '#c3cbbb', 0.8);
  }
  drawLamp(ctx, x + 175, y + 25, PALETTE.amber, 0.6);
  ctx.restore();
}

function drawAugerScrew(ctx, x, y, length, radius) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#121813';
  ctx.lineWidth = radius * 1.5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + length, y);
  ctx.stroke();
  ctx.strokeStyle = '#8c9889';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + length, y);
  ctx.stroke();
  ctx.strokeStyle = '#b1823f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let step = 0; step <= length; step += 2) {
    const px = x + step;
    const py = y + Math.sin(step * Math.PI * 2 / 25) * radius;
    if (step === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.restore();
}

function drawGrainPile(ctx, x, y, width, height, opacity) {
  ctx.save();
  ctx.globalAlpha *= opacity;
  ctx.beginPath();
  ctx.moveTo(x, y + height);
  ctx.lineTo(x, y + height * 0.68);
  ctx.quadraticCurveTo(x + width * 0.2, y + height * 0.08, x + width * 0.49, y + height * 0.54);
  ctx.quadraticCurveTo(x + width * 0.75, y + height * 0.12, x + width, y + height * 0.5);
  ctx.lineTo(x + width, y + height);
  ctx.closePath();
  ctx.fillStyle = fillLinear(ctx, x, y, width, height, [[0, '#e2b45d'], [0.35, '#a87534'], [1, '#4b3420']], true);
  ctx.fill();
  ctx.clip();
  for (let row = 0; row < 4; row += 1) {
    for (let grainX = x + ((row % 2) * 6); grainX < x + width; grainX += 13) {
      const grainY = y + 13 + row * 7;
      ctx.fillStyle = row % 2 ? '#e5bd69' : '#83582c';
      ctx.globalAlpha *= 0.52;
      ctx.beginPath();
      ctx.ellipse(grainX, grainY, 2.2, 1, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha /= 0.52;
    }
  }
  ctx.restore();
}

function drawSteelBeam(ctx, x, y, width, height, orientation = 'vertical') {
  const beamWidth = orientation === 'vertical' ? width : height;
  const beamHeight = orientation === 'vertical' ? height : width;
  ctx.fillStyle = fillLinear(ctx, x, y, beamWidth, beamHeight, [[0, '#778375'], [0.18, '#3c493e'], [0.48, '#1d271f'], [0.82, '#465246'], [1, '#879181']]);
  ctx.fillRect(x, y, beamWidth, beamHeight);
  ctx.fillStyle = 'rgba(205, 215, 199, 0.45)';
  ctx.fillRect(x, y, Math.min(2, beamWidth), beamHeight);
  ctx.fillStyle = 'rgba(4, 8, 5, 0.52)';
  ctx.fillRect(x + beamWidth - 2, y, 2, beamHeight);
  for (let rivetY = y + 12; rivetY < y + beamHeight - 6; rivetY += 23) drawRivet(ctx, x + beamWidth / 2, rivetY, 1.1, '#c0c9b8', 0.68);
}

function drawDiagonalBrace(ctx, x1, y1, x2, y2, color) {
  ctx.strokeStyle = '#101611';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(x1 + 2, y1 + 3);
  ctx.lineTo(x2 + 2, y2 + 3);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(178, 190, 171, 0.38)';
  ctx.lineWidth = 1;
  ctx.stroke();
  drawRivet(ctx, x1, y1, 2, '#bcc7b7', 0.7);
  drawRivet(ctx, x2, y2, 2, '#bcc7b7', 0.7);
}

function drawTruss(ctx, x, y, width, height, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + width, y);
  ctx.moveTo(x, y + height);
  ctx.lineTo(x + width, y + height);
  for (let pointX = x; pointX < x + width; pointX += 48) {
    const nextX = Math.min(pointX + 48, x + width);
    ctx.moveTo(pointX, y);
    ctx.lineTo(nextX, y + height);
    ctx.moveTo(pointX, y + height);
    ctx.lineTo(nextX, y);
  }
  ctx.stroke();
  for (let pointX = x + 12; pointX < x + width; pointX += 48) drawRivet(ctx, pointX, y + height / 2, 1.4, '#a8b39f', 0.54);
  ctx.restore();
}

function drawLamp(ctx, x, y, color, strength) {
  const halo = ctx.createRadialGradient(x, y + 6, 1, x, y + 6, 78);
  halo.addColorStop(0, color === PALETTE.cyan ? `rgba(105, 201, 195, ${strength * 0.3})` : `rgba(227, 166, 77, ${strength * 0.27})`);
  halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(x - 80, y - 10, 160, 95);
  ctx.fillStyle = '#38443a';
  ctx.fillRect(x - 9, y - 5, 18, 5);
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.82;
  ctx.fillRect(x - 5, y, 10, 3);
  ctx.globalAlpha = 1;
}

function drawRivet(ctx, x, y, radius, color, alpha = 1) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = '#101510';
  ctx.beginPath();
  ctx.arc(x + 0.6, y + 0.8, radius + 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSensorStation(ctx, station, active) {
  ctx.save();
  ctx.translate(station.x, station.y);
  ctx.globalAlpha = active ? 1 : 0.72;

  ctx.fillStyle = 'rgba(8, 12, 9, 0.72)';
  ctx.beginPath();
  ctx.ellipse(0, 5, 34, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#252f28';
  ctx.fillRect(-24, -18, 48, 19);
  ctx.strokeStyle = active ? '#79dcd4' : '#7d8977';
  ctx.lineWidth = active ? 2 : 1;
  ctx.strokeRect(-24.5, -18.5, 49, 20);

  ctx.fillStyle = '#111713';
  ctx.fillRect(-17, -13, 34, 9);
  ctx.fillStyle = active ? '#79dcd4' : '#d9a64f';
  ctx.fillRect(-13, -10, 26, 3);

  ctx.strokeStyle = '#9ba68f';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-24, 1);
  ctx.lineTo(-31, 17);
  ctx.moveTo(24, 1);
  ctx.lineTo(31, 17);
  ctx.stroke();

  ctx.fillStyle = active ? '#79dcd4' : '#b8a172';
  ctx.font = '7px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(active ? 'DEPLOYED' : 'SENSOR STATION', 0, -23);
  ctx.restore();
}

function drawCloggedHopper(ctx, hopper) {
  ctx.save();
  ctx.translate(hopper.x, hopper.y);
  ctx.strokeStyle = '#dc765c';
  ctx.fillStyle = 'rgba(25, 13, 10, 0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f08c70';
  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('!', 0, 0);
  ctx.font = '8px monospace';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`CLOG · ${hopper.label}`, 0, -18);
  ctx.restore();
}

function drawSplitLaneMidground(ctx) {
  drawSilo(ctx, {
    x: 34, y: 145, width: 220, height: 370, grainWindow: true, grainLevel: 0.7, label: 'WEST BIN',
  });
  drawSilo(ctx, {
    x: 706, y: 145, width: 220, height: 370, grainWindow: true, grainLevel: 0.46, label: 'EAST BIN',
  });
  drawSilo(ctx, {
    x: 284, y: 208, width: 150, height: 245, distant: true, grainWindow: true, grainLevel: 0.6,
  });
  drawSilo(ctx, {
    x: 526, y: 208, width: 150, height: 245, distant: true, grainWindow: true, grainLevel: 0.5,
  });

  drawPipeRun(ctx, [[0, 176], [286, 176], [305, 195], [444, 195]], 12, '#3d4940');
  drawPipeRun(ctx, [[516, 195], [655, 195], [674, 176], [960, 176]], 12, '#465148');
  drawCatwalk(ctx, 245, 314, 224, 22);
  drawCatwalk(ctx, 491, 314, 224, 22);
  drawCatwalk(ctx, 250, 405, 212, 22);
  drawCatwalk(ctx, 498, 405, 212, 22);
  drawConveyor(ctx, 262, 355, 206, -28, 29);
  drawConveyor(ctx, 492, 355, 206, 28, 29);
  drawSiloChute(ctx, 322, 426, 68, 96, 'N');
  drawSiloChute(ctx, 570, 426, 68, 96, 'S');

  ctx.save();
  ctx.fillStyle = '#b7c1ae';
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('WEST LANE', 360, 238);
  ctx.fillText('EAST LANE', 600, 238);
  ctx.fillStyle = '#526055';
  ctx.fillRect(476, 174, 8, 205);
  ctx.fillStyle = '#81907f';
  ctx.fillRect(478, 174, 2, 205);
  ctx.restore();
}

function drawSplitLaneForeground(ctx) {
  drawSteelBeam(ctx, 18, 260, 31, 340, 'vertical');
  drawSteelBeam(ctx, 911, 246, 31, 354, 'vertical');
  drawTruss(ctx, 0, 529, 960, 36, 'rgba(91, 108, 94, 0.58)');
  drawDiagonalBrace(ctx, 45, 500, 169, 598, '#3b463d');
  drawDiagonalBrace(ctx, 915, 495, 787, 598, '#3b463d');

  ctx.fillStyle = fillLinear(ctx, 0, 554, 0, 46, [
    [0, '#303b32'], [0.15, '#1c251e'], [1, '#101611'],
  ], true);
  ctx.fillRect(0, 554, 960, 46);
  ctx.fillStyle = '#5f694f';
  ctx.globalAlpha = 0.52;
  ctx.fillRect(0, 554, 960, 2);
  ctx.globalAlpha = 1;
  for (let x = 28; x < 960; x += 48) {
    drawRivet(ctx, x, 582, 1.6, '#7b8778', 0.56);
    ctx.fillStyle = 'rgba(124, 139, 121, 0.11)';
    ctx.fillRect(x + 7, 570, 30, 1);
  }
  drawGrainPile(ctx, 0, 566, 250, 34, 0.7);
  drawGrainPile(ctx, 710, 571, 250, 29, 0.42);
  drawAugerScrew(ctx, 404, 508, 120, 14);
  drawAugerMachine(ctx, 410, 470);
  drawAugerScrew(ctx, 556, 508, 120, 14);
  drawAugerMachine(ctx, 550, 470);
}

export function renderEnvironment(ctx, {
  activeStation = null,
  stations = [],
  hoppers = [],
  layout = 'training',
} = {}) {
  if (layout !== 'training' && layout !== 'split-lanes') {
    throw new RangeError(`Unknown environment layout: ${layout}`);
  }
  drawBackground(ctx);
  if (layout === 'split-lanes') {
    drawSplitLaneMidground(ctx);
    drawSplitLaneForeground(ctx);
  } else {
    drawMidground(ctx);
    drawForeground(ctx);
  }
  for (const station of stations) {
    drawSensorStation(ctx, station, activeStation?.id === station.id);
  }
  for (const hopper of hoppers) {
    if (hopper.state === 'clogged') drawCloggedHopper(ctx, hopper);
  }
}
