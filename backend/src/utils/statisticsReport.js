const path = require('path');
const fs = require('fs');
const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const db = require('../config/database');
const SiteConfig = require('../models/SiteConfig');

const num = (value) => Number.parseInt(value || 0, 10);

const normalizeImageExtension = (extension) => {
  const value = String(extension || '').replace('.', '').toLowerCase();
  if (value === 'jpg') return 'jpeg';
  if (['jpeg', 'png'].includes(value)) return value;
  return null;
};

const queryRows = async (sql, params = []) => {
  try {
    const result = await db.query(sql, params);
    return result.rows || [];
  } catch (error) {
    console.warn('[statisticsReport] Query skipped:', error.message);
    return [];
  }
};

const getLogoData = async () => {
  try {
    const binary = await SiteConfig.getLogoBinary();
    if (binary?.logo_data) {
      const filename = binary.logo_filename || 'logo.png';
      const extension = normalizeImageExtension(path.extname(filename));
      if (!extension) return null;
      return { buffer: binary.logo_data, extension };
    }
    const config = await SiteConfig.getAll();
    const logoUrl = config.logoUrl || config.logo_url;
    if (!logoUrl || !logoUrl.startsWith('/uploads/')) return null;
    const resolved = path.resolve(__dirname, '..', '..', logoUrl.replace(/^\/uploads\//, 'uploads/'));
    if (!fs.existsSync(resolved)) return null;
    const extension = normalizeImageExtension(path.extname(resolved));
    if (!extension) return null;
    return { filename: resolved, extension };
  } catch (error) {
    return null;
  }
};

const rowsToObject = (rows, keyField, valueField = 'count') => rows.reduce((acc, row) => {
  const key = row[keyField] || 'Non renseigne';
  acc[key] = num(row[valueField]);
  return acc;
}, {});

const getCompleteStatistics = async ({ scope = 'admin', userId = null } = {}) => {
  if (scope === 'collaborator' && !userId) throw new Error('userId requis pour les statistiques collaborateur');
  const collaboratorFilter = scope === 'collaborator'
    ? `WHERE EXISTS (
        SELECT 1 FROM signal_moi.collaborator_signalement_types cst
        WHERE cst.collaborator_id = $1 AND cst.type_code = s.type
      )
      AND COALESCE(s.statut, 'nouveau') NOT IN ('ferme', 'fermé', 'closed')`
    : '';
  const signalementParams = scope === 'collaborator' ? [userId] : [];
  const campaignFilter = scope === 'collaborator' ? 'WHERE created_by = $1' : '';
  const campaignParams = scope === 'collaborator' ? [userId] : [];
  const [totalsRows, byStatusRows, byTypeRows, byZoneRows, monthlyRows, usersByRoleRows, usersTotalsRows, campaignRows, plaidoyerRows, recentRows] = await Promise.all([
    queryRows(`SELECT COUNT(*) AS total,
      COUNT(*) FILTER (WHERE statut = 'nouveau') AS nouveaux,
      COUNT(*) FILTER (WHERE statut = 'en_cours') AS en_cours,
      COUNT(*) FILTER (WHERE statut = 'traite') AS traites,
      COUNT(*) FILTER (WHERE statut = 'transfere') AS transferes,
      COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '24 hours') AS last_24h,
      COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days') AS last_7d,
      COUNT(*) FILTER (WHERE latitude IS NOT NULL AND longitude IS NOT NULL) AS avec_gps,
      COUNT(*) FILTER (WHERE est_anonyme = true) AS anonymes
      FROM signal_moi.signalements s ${collaboratorFilter}`, signalementParams),
    queryRows(`SELECT COALESCE(statut, 'non_renseigne') AS statut, COUNT(*) AS count FROM signal_moi.signalements s ${collaboratorFilter} GROUP BY statut ORDER BY count DESC`, signalementParams),
    queryRows(`SELECT COALESCE(type, 'non_renseigne') AS type, COUNT(*) AS count FROM signal_moi.signalements s ${collaboratorFilter} GROUP BY type ORDER BY count DESC`, signalementParams),
    queryRows(`SELECT COALESCE(NULLIF(split_part(localisation, ',', 1), ''), 'Zone inconnue') AS zone, COUNT(*) AS count FROM signal_moi.signalements s ${collaboratorFilter} GROUP BY zone ORDER BY count DESC`, signalementParams),
    queryRows(`SELECT TO_CHAR(date_trunc('month', created_at), 'YYYY-MM') AS month, COUNT(*) AS count FROM signal_moi.signalements s ${collaboratorFilter} GROUP BY month ORDER BY month DESC`, signalementParams),
    scope === 'admin' ? queryRows("SELECT COALESCE(role, 'non_renseigne') AS role, COUNT(*) AS count FROM signal_moi.users GROUP BY role ORDER BY count DESC") : Promise.resolve([]),
    scope === 'admin' ? queryRows(`SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE COALESCE(is_active, true) = true) AS active FROM signal_moi.users`) : Promise.resolve([]),
    queryRows(`SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE est_actif = true) AS actives FROM signal_moi.campagnes ${campaignFilter}`, campaignParams),
    scope === 'admin' ? queryRows('SELECT COUNT(*) AS total FROM signal_moi.plaidoyers') : Promise.resolve([]),
    queryRows(`SELECT titre, type, statut, localisation, created_at FROM signal_moi.signalements s ${collaboratorFilter} ORDER BY created_at DESC LIMIT 10`, signalementParams)
  ]);
  const totals = totalsRows[0] || {};
  const usersTotals = usersTotalsRows[0] || {};
  return {
    generatedAt: new Date().toISOString(), scope,
    totals: {
      signalements: num(totals.total), nouveaux: num(totals.nouveaux), enCours: num(totals.en_cours),
      traites: num(totals.traites), transferes: num(totals.transferes), last24h: num(totals.last_24h),
      last7d: num(totals.last_7d), avecGps: num(totals.avec_gps), anonymes: num(totals.anonymes),
      users: num(usersTotals.total), usersActifs: num(usersTotals.active),
      campagnes: num(campaignRows[0]?.total), campagnesActives: num(campaignRows[0]?.actives),
      plaidoyers: num(plaidoyerRows[0]?.total)
    },
    byStatus: rowsToObject(byStatusRows, 'statut'),
    byType: rowsToObject(byTypeRows, 'type'),
    byZone: rowsToObject(byZoneRows, 'zone'),
    byMonth: monthlyRows.reverse().map((row) => ({ month: row.month, count: num(row.count) })),
    usersByRole: rowsToObject(usersByRoleRows, 'role'),
    recentSignalements: recentRows.map((row) => ({ titre: row.titre, type: row.type, statut: row.statut, localisation: row.localisation, createdAt: row.created_at }))
  };
};

const addExcelRows = (sheet, title, entries) => {
  sheet.addRow([]);
  sheet.addRow([title]);
  entries.forEach(([label, value]) => sheet.addRow([label, value]));
};

const sendStatisticsExport = async (res, stats, format = 'excel') => {
  const logo = await getLogoData();
  const filenameDate = new Date().toISOString().slice(0, 10);

  if (format === 'pdf') {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="statistiques-${stats.scope}-${filenameDate}.pdf"`);
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margins: { top: 42, bottom: 42, left: 42, right: 42 }, bufferPages: true });
    doc.pipe(res);
    const pageWidth = () => doc.page.width;
    const pageBottom = () => doc.page.height - 48;
    const drawHeader = (first = false) => {
      if (logo?.buffer) doc.image(logo.buffer, 42, 24, { fit: [54, 44] });
      else if (logo?.filename) doc.image(logo.filename, 42, 24, { fit: [54, 44] });
      const titleX = logo ? 110 : 42;
      doc.fillColor('#123c32').font('Helvetica-Bold').fontSize(first ? 18 : 11)
        .text(first ? 'Rapport complet des statistiques — Signal-Moi' : 'Signal-Moi · Rapport statistique (suite)', titleX, 34, { width: pageWidth() - titleX - 42 });
      if (first) doc.fillColor('#64748b').font('Helvetica').fontSize(8)
        .text(`Généré le ${new Date(stats.generatedAt).toLocaleString('fr-FR')} · Périmètre : ${stats.scope === 'admin' ? 'Administration' : 'Collaborateur'}`, titleX, 60);
      doc.moveTo(42, 82).lineTo(pageWidth() - 42, 82).strokeColor('#cbd5e1').stroke();
      doc.y = 94;
    };
    drawHeader(true);
    const ensureSpace = (height = 22) => {
      if (doc.y + height > pageBottom()) {
        doc.addPage();
        drawHeader(false);
      }
    };
    const section = (title, entries, formatter = (value) => String(value ?? '—')) => {
      if (!entries || entries.length === 0) return;
      ensureSpace(42);
      doc.moveDown(0.35);
      doc.fillColor('#047857').font('Helvetica-Bold').fontSize(12).text(title, 42, doc.y, { width: pageWidth() - 84 });
      doc.moveDown(0.35);
      entries.forEach(([label, value], index) => {
        const labelText = String(label ?? '—');
        const valueText = String(formatter(value) ?? '—');
        const labelWidth = pageWidth() * 0.57;
        const valueWidth = pageWidth() * 0.29;
        doc.font('Helvetica').fontSize(8.5);
        const labelHeight = doc.heightOfString(labelText, { width: labelWidth, lineGap: 1 });
        doc.font('Helvetica-Bold').fontSize(8.5);
        const valueHeight = doc.heightOfString(valueText, { width: valueWidth, lineGap: 1 });
        const rowHeight = Math.max(19, labelHeight, valueHeight) + 8;
        ensureSpace(rowHeight + 2);
        const rowY = doc.y;
        if (index % 2 === 0) doc.fillColor('#f1f5f9').rect(42, rowY - 2, pageWidth() - 84, rowHeight).fill();
        doc.fillColor('#1e293b').font('Helvetica').fontSize(8.5)
          .text(labelText, 49, rowY + 3, { width: labelWidth, lineGap: 1, lineBreak: true });
        doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8.5)
          .text(valueText, pageWidth() * 0.68, rowY + 3, { width: valueWidth, lineGap: 1, lineBreak: true });
        doc.y = rowY + rowHeight;
      });
    };
    const drawHorizontalChart = (title, entries) => {
      if (!entries || entries.length === 0) return;
      const normalized = entries.map(([label, value]) => [String(label ?? 'Non renseigné'), num(value)]);
      const maxValue = Math.max(1, ...normalized.map((entry) => entry[1]));
      const labelWidth = 190;
      const valueWidth = 58;
      const barX = 42 + labelWidth + 12;
      const barWidth = pageWidth() - 84 - labelWidth - valueWidth - 28;
      ensureSpace(48);
      doc.moveDown(0.4);
      doc.fillColor('#047857').font('Helvetica-Bold').fontSize(12).text(title, 42, doc.y, { width: pageWidth() - 84 });
      doc.moveDown(0.55);
      normalized.forEach(([label, value], index) => {
        doc.font('Helvetica').fontSize(8.5);
        const labelHeight = doc.heightOfString(label, { width: labelWidth, lineGap: 1 });
        const rowHeight = Math.max(22, labelHeight + 8);
        ensureSpace(rowHeight + 4);
        const y = doc.y;
        if (index % 2 === 0) doc.fillColor('#f8fafc').rect(42, y - 2, pageWidth() - 84, rowHeight).fill();
        doc.fillColor('#1e293b').font('Helvetica').fontSize(8.5)
          .text(label, 48, y + 3, { width: labelWidth, lineGap: 1 });
        const width = value > 0 ? Math.max(2, (value / maxValue) * barWidth) : 0;
        doc.fillColor('#d1fae5').rect(barX, y + 6, barWidth, 10).fill();
        if (width > 0) doc.fillColor('#059669').rect(barX, y + 6, width, 10).fill();
        doc.fillColor('#064e3b').font('Helvetica-Bold').fontSize(8.5)
          .text(value.toLocaleString('fr-FR'), barX + barWidth + 8, y + 3, { width: valueWidth, align: 'right' });
        doc.y = y + rowHeight;
      });
      doc.moveDown(0.6);
    };
    drawHorizontalChart('Graphique — signalements par catégorie', Object.entries(stats.byType || {}));
    drawHorizontalChart('Graphique — répartition par statut', Object.entries(stats.byStatus || {}));
    section('Indicateurs principaux', Object.entries(stats.totals || {}));
    section('Signalements par statut', Object.entries(stats.byStatus || {}));
    section('Signalements par type', Object.entries(stats.byType || {}));
    section('Signalements par zone', Object.entries(stats.byZone || {}));
    section('Évolution mensuelle', (stats.byMonth || []).map((row) => [row.month, row.count]));
    if (stats.scope === 'admin') section('Utilisateurs par rôle', Object.entries(stats.usersByRole || {}));
    const recent = (stats.recentSignalements || []).map((item, index) => [
      `${index + 1}. ${item.titre || 'Signalement sans titre'}`,
      [item.type, item.statut, item.localisation, item.createdAt ? new Date(item.createdAt).toLocaleDateString('fr-FR') : null].filter(Boolean).join(' · ') || 'Informations complémentaires non renseignées'
    ]);
    section('Dix signalements les plus récents', recent, (value) => String(value || '—'));
    const range = doc.bufferedPageRange();
    for (let index = range.start; index < range.start + range.count; index += 1) {
      doc.switchToPage(index);
      doc.fillColor('#64748b').font('Helvetica').fontSize(8)
        .text(`Signal-Moi · ${index + 1} / ${range.count}`, 42, doc.page.height - 30, { width: pageWidth() - 84, align: 'right' });
    }
    doc.end();
    return;
  }

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Statistiques');
  sheet.columns = [{ header: 'Indicateur', key: 'label', width: 42 }, { header: 'Valeur / détails', key: 'value', width: 65 }];
  if (logo) {
    const imageId = workbook.addImage(logo.buffer ? { buffer: logo.buffer, extension: logo.extension } : { filename: logo.filename, extension: logo.extension });
    sheet.addImage(imageId, 'A1:B4');
    sheet.getRow(1).height = 55;
    sheet.addRow([]);
    sheet.addRow([]);
  }
  sheet.addRow(['Rapport complet des statistiques', `Généré le ${new Date(stats.generatedAt).toLocaleString('fr-FR')}`]);
  addExcelRows(sheet, 'Indicateurs principaux', Object.entries(stats.totals || {}));
  addExcelRows(sheet, 'Par statut', Object.entries(stats.byStatus || {}));
  addExcelRows(sheet, 'Par type', Object.entries(stats.byType || {}));
  addExcelRows(sheet, 'Par zone', Object.entries(stats.byZone || {}));
  addExcelRows(sheet, 'Par mois', (stats.byMonth || []).map((row) => [row.month, row.count]));
  if (stats.scope === 'admin') addExcelRows(sheet, 'Utilisateurs par rôle', Object.entries(stats.usersByRole || {}));
  addExcelRows(sheet, 'Dix signalements récents', (stats.recentSignalements || []).map((row) => [
    row.titre || 'Signalement sans titre',
    [row.type, row.statut, row.localisation, row.createdAt ? new Date(row.createdAt).toLocaleDateString('fr-FR') : null].filter(Boolean).join(' · ')
  ]));
  sheet.getColumn(1).font = { bold: false };
  sheet.eachRow((row) => { if (row.getCell(1).value && !row.getCell(2).value) row.font = { bold: true }; });
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.eachRow((row, rowNumber) => {
    row.alignment = { vertical: 'top', wrapText: true };
    if (rowNumber > 1 && row.getCell(1).value && !row.getCell(2).value) {
      row.font = { bold: true, color: { argb: 'FF064E3B' } };
      row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1FAE5' } };
    }
  });
  sheet.getColumn(1).alignment = { vertical: 'top', wrapText: true };
  sheet.getColumn(2).alignment = { vertical: 'top', wrapText: true };
  sheet.views = [{ state: 'frozen', ySplit: 1, showGridLines: false }];
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="statistiques-${stats.scope}-${filenameDate}.xlsx"`);
  await workbook.xlsx.write(res);
  res.end();
};

module.exports = { getCompleteStatistics, sendStatisticsExport };
