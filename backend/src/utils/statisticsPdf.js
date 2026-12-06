const path = require('path');
const fs = require('fs');
const PDFDocument = require('pdfkit');
const sharp = require('sharp');
const SiteConfig = require('../models/SiteConfig');

const n = (v) => Number.parseInt(v || 0, 10);
const W = 841.89;
const H = 595.28;
const M = 34;
const GREEN = '#07845f';
const DARK = '#123c32';
const MUTED = '#64748b';
const PALE = '#e8f5ef';

async function loadLogo() {
  try {
    const record = await SiteConfig.getLogoBinary();
    if (record && record.logo_data) {
      const input = Buffer.isBuffer(record.logo_data) ? record.logo_data : Buffer.from(record.logo_data);
      return await sharp(input).rotate().resize({ width: 420, height: 180, fit: 'inside', withoutEnlargement: true }).png().toBuffer();
    }
    const config = await SiteConfig.getAll();
    const url = config.logoUrl || config.logo_url;
    if (typeof url === 'string' && url.startsWith('/uploads/')) {
      const file = path.resolve(__dirname, '..', '..', url.replace(/^\/uploads\//, 'uploads/'));
      if (fs.existsSync(file)) return await sharp(file).resize({ width: 420, height: 180, fit: 'inside' }).png().toBuffer();
    }
  } catch (error) {
    console.warn('[statisticsPdf] Logo unavailable:', error.message);
  }
  return null;
}

function entries(object) {
  return Object.entries(object || {}).map(([label, value]) => [String(label), n(value)]);
}

function createStatisticsPdf(res, stats) {
  return loadLogo().then((logo) => new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: [W, H], layout: 'landscape', margins: { top: 34, bottom: 36, left: M, right: M }, bufferPages: true, autoFirstPage: true });
    doc.on('error', reject);
    res.on('finish', resolve);
    doc.pipe(res);
    let pageNumber = 0;
    const usable = W - 2 * M;
    const bottom = H - 48;

    function header(first = false) {
      pageNumber += 1;
      if (logo) {
        try { doc.image(logo, M, 18, { fit: [66, 44], align: 'center', valign: 'center' }); } catch (e) { /* keep report readable without logo */ }
      }
      const x = logo ? M + 82 : M;
      doc.fillColor(DARK).font('Helvetica-Bold').fontSize(first ? 17 : 11)
        .text(first ? 'Rapport complet des statistiques — Signal-Moi' : 'Signal-Moi — Rapport statistique (suite)', x, 27, { width: W - x - M, lineBreak: false });
      if (first) doc.fillColor(MUTED).font('Helvetica').fontSize(7.5)
        .text('Généré le ' + new Date(stats.generatedAt).toLocaleString('fr-FR') + ' · Périmètre : ' + (stats.scope === 'admin' ? 'Administration' : 'Collaborateur'), x, 51);
      doc.moveTo(M, 73).lineTo(W - M, 73).lineWidth(0.7).strokeColor('#cbd5e1').stroke();
      doc.y = 84;
    }

    function newPage() {
      doc.addPage({ size: [W, H], layout: 'landscape', margins: { top: 34, bottom: 36, left: M, right: M } });
      header(false);
    }

    function ensure(height) {
      if (doc.y + height > bottom) newPage();
    }

    function sectionTitle(title) {
      ensure(32);
      doc.moveDown(0.25);
      doc.fillColor(GREEN).font('Helvetica-Bold').fontSize(11).text(title, M, doc.y, { width: usable });
      doc.moveDown(0.35);
    }

    function table(title, rows) {
      if (!rows || !rows.length) return;
      sectionTitle(title);
      rows.forEach(([label, value], i) => {
        const labelText = String(label ?? '—');
        const valueText = String(value ?? '—');
        doc.font('Helvetica').fontSize(8);
        const lh = doc.heightOfString(labelText, { width: usable * 0.62 });
        doc.font('Helvetica-Bold').fontSize(8);
        const vh = doc.heightOfString(valueText, { width: usable * 0.32 });
        const rh = Math.max(18, lh, vh) + 5;
        ensure(rh + 2);
        const y = doc.y;
        if (i % 2 === 0) doc.fillColor('#f1f5f9').rect(M, y - 1, usable, rh).fill();
        doc.fillColor('#1e293b').font('Helvetica').fontSize(8).text(labelText, M + 7, y + 3, { width: usable * 0.62 });
        doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8).text(valueText, M + usable * 0.68, y + 3, { width: usable * 0.29 });
        doc.y = y + rh;
      });
      doc.moveDown(0.35);
    }

    function barChart(title, rows) {
      if (!rows.length) return;
      const chartHeight = 34 + rows.length * 25;
      ensure(Math.min(chartHeight, bottom - 90));
      sectionTitle(title);
      const max = Math.max(1, ...rows.map((r) => r[1]));
      const labelW = 170;
      const valueW = 45;
      const x = M + labelW + 12;
      const bw = usable - labelW - valueW - 28;
      rows.forEach(([label, value], i) => {
        ensure(25);
        const y = doc.y + 1;
        doc.fillColor('#334155').font('Helvetica').fontSize(8).text(label, M + 4, y + 3, { width: labelW - 8 });
        doc.fillColor(PALE).roundedRect(x, y + 4, bw, 11, 5).fill();
        if (value > 0) doc.fillColor(GREEN).roundedRect(x, y + 4, Math.max(4, bw * value / max), 11, 5).fill();
        doc.fillColor(DARK).font('Helvetica-Bold').fontSize(8).text(String(value), x + bw + 7, y + 3, { width: valueW, align: 'right' });
        doc.y = y + 23;
      });
      doc.moveDown(0.3);
    }

    function donutChart(title, rows) {
      if (!rows.length) return;
      ensure(190);
      sectionTitle(title);
      const total = rows.reduce((s, r) => s + r[1], 0) || 1;
      const cx = M + 105, cy = doc.y + 72, radius = 48;
      const colors = ['#07845f', '#38a169', '#60a5fa', '#f59e0b', '#8b5cf6', '#ef6b6b', '#0f766e'];
      let start = -90;
      rows.forEach(([label, value], i) => {
        const sweep = 360 * value / total;
        if (sweep > 0) {
          doc.save().lineWidth(18).strokeColor(colors[i % colors.length])
            .path().arc(cx, cy, radius, start, start + sweep).stroke().restore();
        }
        start += sweep;
      });
      doc.fillColor(DARK).font('Helvetica-Bold').fontSize(15).text(String(total), cx - 25, cy - 9, { width: 50, align: 'center' });
      const lx = M + 205;
      rows.forEach(([label, value], i) => {
        const y = doc.y - 6 + i * 20;
        doc.fillColor(colors[i % colors.length]).circle(lx, y + 6, 4).fill();
        doc.fillColor('#334155').font('Helvetica').fontSize(8.5).text(label + '  ·  ' + value + ' (' + Math.round(value * 100 / total) + '%)', lx + 12, y, { width: 360 });
      });
      doc.y = cy + 70;
    }

    function lineChart(title, rows) {
      if (!rows.length) return;
      ensure(170);
      sectionTitle(title);
      const x0 = M + 40, y0 = doc.y + 96, width = usable - 80, height = 88;
      const max = Math.max(1, ...rows.map((r) => n(r.count)));
      doc.save().lineWidth(0.7).strokeColor('#cbd5e1');
      for (let i = 0; i <= 4; i++) {
        const y = y0 - height * i / 4;
        doc.moveTo(x0, y).lineTo(x0 + width, y).stroke();
      }
      doc.restore();
      const points = rows.map((r, i) => ({
        x: x0 + (rows.length === 1 ? width / 2 : width * i / (rows.length - 1)),
        y: y0 - height * n(r.count) / max,
        label: String(r.month || '')
      }));
      if (points.length > 1) {
        doc.save().lineWidth(2.5).strokeColor(GREEN).moveTo(points[0].x, points[0].y);
        points.slice(1).forEach((p) => doc.lineTo(p.x, p.y));
        doc.stroke().restore();
      }
      points.forEach((p) => {
        doc.fillColor(GREEN).circle(p.x, p.y, 3.5).fill();
        doc.fillColor('#475569').font('Helvetica').fontSize(7).text(p.label, p.x - 28, y0 + 7, { width: 56, align: 'center' });
        doc.fillColor(DARK).font('Helvetica-Bold').fontSize(7).text(String(rows[points.indexOf(p)].count), p.x - 12, p.y - 15, { width: 24, align: 'center' });
      });
      doc.y = y0 + 25;
    }

    header(true);
    barChart('Signalements par catégorie — vue comparative', entries(stats.byType));
    donutChart('Répartition des signalements par statut', entries(stats.byStatus));
    lineChart('Évolution mensuelle des signalements', stats.byMonth || []);
    table('Indicateurs principaux', entries(stats.totals));
    table('Signalements par statut', entries(stats.byStatus));
    table('Signalements par catégorie', entries(stats.byType));
    table('Signalements par zone', entries(stats.byZone));
    if (stats.scope === 'admin') table('Utilisateurs par rôle', entries(stats.usersByRole));
    const recent = (stats.recentSignalements || []).map((item, i) => [
      (i + 1) + '. ' + (item.titre || 'Signalement sans titre'),
      [item.type, item.statut, item.localisation, item.createdAt ? new Date(item.createdAt).toLocaleDateString('fr-FR') : null].filter(Boolean).join(' · ') || 'Informations non renseignées'
    ]);
    table('Dix signalements les plus récents', recent);

    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc.fillColor(MUTED).font('Helvetica').fontSize(7.5)
        .text('Signal-Moi · ' + (i + 1) + ' / ' + range.count, M, H - 25, { width: usable, align: 'right' });
    }
    doc.end();
  }));
}

module.exports = { createStatisticsPdf };
