const express = require('express');
const router = express.Router();
const db = require('../database');

// Page publique (sans login) ouverte depuis le lien WhatsApp : convocation + ordre du jour + pouvoir.
// L'accès est protégé par un jeton aléatoire propre à chaque copropriétaire et à chaque AG.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function fmtDateLong(d) {
  if (!d) return '';
  const dt = new Date(`${String(d).slice(0, 10)}T12:00:00`);
  if (isNaN(dt)) return String(d);
  return dt.toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

router.get('/:token', (req, res) => {
  const token = String(req.params.token || '');
  if (!/^[a-f0-9]{32}$/.test(token)) return res.status(404).type('html').send('<p>Lien invalide.</p>');

  const row = db.prepare(`
    SELECT w.id as wa_id, w.assemblee_id, u.prenom, u.nom, l.numero as lot_numero,
           a.date, a.heure, a.lieu, a.type, a.statut as ag_statut,
           c.nom as copropriete_nom, c.adresse as copropriete_adresse
    FROM ag_convocations_wa w
    JOIN users u ON u.id = w.user_id
    LEFT JOIN lots l ON l.id = u.lot_id
    JOIN assemblees a ON a.id = w.assemblee_id
    JOIN coproprietes c ON c.id = a.copropriete_id
    WHERE w.token = ?
  `).get(token);
  if (!row) return res.status(404).type('html').send('<p>Lien invalide ou expiré.</p>');

  db.prepare('UPDATE ag_convocations_wa SET opened_at = COALESCE(opened_at, CURRENT_TIMESTAMP) WHERE id = ?').run(row.wa_id);

  const points = db.prepare('SELECT numero, libelle, description, type_vote FROM ag_points WHERE assemblee_id = ? ORDER BY numero ASC').all(row.assemblee_id);
  const nomComplet = `${row.prenom || ''} ${row.nom || ''}`.trim();
  const typeAg = row.type === 'Extraordinaire' ? 'Extraordinaire' : 'Ordinaire';

  const pointsHtml = points.map((p) => `
    <li>
      <div class="pt-t">${esc(p.libelle)}</div>
      ${p.description ? `<div class="pt-d">${esc(p.description)}</div>` : ''}
      <div class="pt-v">${esc(p.type_vote)}</div>
    </li>`).join('');

  const html = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>Convocation AG — ${esc(row.copropriete_nom)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&family=Playfair+Display:wght@600;700&display=swap" rel="stylesheet">
<style>
  :root{--encre:#1A1A1A;--rouge:#C8102E;--ivoire:#F0EDE6;--gris:#6b6765}
  *{box-sizing:border-box}
  body{margin:0;background:var(--ivoire);color:var(--encre);font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5}
  .wrap{max-width:760px;margin:0 auto;padding:16px}
  .page{background:#fff;border:1px solid #d9d4c8;margin-bottom:16px}
  .head{background:var(--encre);color:#fff;padding:18px 24px}
  .brand{font-weight:700;font-size:26px;letter-spacing:-.5px;line-height:1}
  .brand small{display:block;font-weight:400;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#b9b5b3;margin-top:6px}
  .body{padding:24px}
  h1{font-family:'Playfair Display',Georgia,serif;font-size:26px;margin:0 0 4px;line-height:1.2}
  .sub{color:var(--gris);margin:0 0 20px}
  .bar{height:3px;background:var(--rouge);width:56px;margin:12px 0 20px}
  .grid{display:grid;grid-template-columns:130px 1fr;column-gap:12px;row-gap:6px;margin-bottom:20px}
  .grid dt{color:var(--gris)}.grid dd{margin:0;font-weight:500}
  h2{font-family:'Playfair Display',Georgia,serif;font-size:19px;margin:24px 0 10px}
  ol{padding-left:22px;margin:0}
  ol li{margin-bottom:12px;padding-left:4px}
  .pt-t{font-weight:700}.pt-d{color:#444;font-size:14px}.pt-v{font-size:12px;color:var(--rouge);text-transform:uppercase;letter-spacing:.8px;margin-top:2px}
  .note{background:var(--ivoire);border-left:3px solid var(--rouge);padding:10px 14px;font-size:13px;margin-top:20px}
  .btn{display:inline-block;background:var(--rouge);color:#fff;border:0;padding:12px 22px;font:700 14px 'DM Sans',sans-serif;cursor:pointer;margin-top:4px}
  .line{border-bottom:1px solid var(--encre);display:inline-block;min-width:260px;height:20px;vertical-align:bottom}
  .pouvoir p{margin:10px 0}
  .sign{display:grid;grid-template-columns:1fr 1fr;column-gap:24px;margin-top:28px}
  .sign div{border:1px solid #bbb;height:110px;padding:8px;font-size:12px;color:var(--gris)}
  .foot{text-align:center;color:var(--gris);font-size:12px;padding:8px 0 24px}
  @media print{
    body{background:#fff}.wrap{padding:0;max-width:none}.page{border:0;margin:0}
    .noprint{display:none!important}.pouvoir{break-before:page}
    .head{-webkit-print-color-adjust:exact;print-color-adjust:exact}
  }
</style></head><body><div class="wrap">

<div class="page">
  <div class="head"><div class="brand">propnex<small>Property Management</small></div></div>
  <div class="body">
    <h1>Convocation à l'Assemblée Générale ${esc(typeAg)}</h1>
    <p class="sub">${esc(row.copropriete_nom)}${row.copropriete_adresse ? ' — ' + esc(row.copropriete_adresse) : ''}</p>
    <div class="bar"></div>
    <dl class="grid">
      <dt>Copropriétaire</dt><dd>${esc(nomComplet)}${row.lot_numero ? ' — Lot ' + esc(row.lot_numero) : ''}</dd>
      <dt>Date</dt><dd>${esc(fmtDateLong(row.date))}</dd>
      <dt>Heure</dt><dd>${esc(row.heure)}</dd>
      <dt>Lieu</dt><dd>${esc(row.lieu)}</dd>
    </dl>
    <h2>Ordre du jour</h2>
    <ol>${pointsHtml || '<li>Ordre du jour à venir.</li>'}</ol>
    <div class="note">Si vous ne pouvez pas assister à l'assemblée, vous pouvez vous faire représenter par un mandataire de votre choix : complétez et signez le pouvoir ci-après, puis remettez-le au mandataire ou retournez-le à Propnex Property Management.</div>
    <p class="noprint" style="margin-top:20px"><button class="btn" onclick="window.print()">Imprimer / enregistrer en PDF</button></p>
  </div>
</div>

<div class="page pouvoir">
  <div class="head"><div class="brand">propnex<small>Property Management</small></div></div>
  <div class="body">
    <h1>Pouvoir de représentation</h1>
    <p class="sub">Assemblée Générale ${esc(typeAg)} — ${esc(row.copropriete_nom)} — ${esc(fmtDateLong(row.date))} à ${esc(row.heure)}</p>
    <div class="bar"></div>
    <p>Je soussigné(e) <strong>${esc(nomComplet)}</strong>, copropriétaire du lot n° <strong>${esc(row.lot_numero || '……')}</strong> de la résidence <strong>${esc(row.copropriete_nom)}</strong>,</p>
    <p>donne pouvoir à : <span class="line"></span></p>
    <p>demeurant à : <span class="line" style="min-width:320px"></span></p>
    <p>à l'effet de me représenter à l'Assemblée Générale ci-dessus désignée, d'y prendre part à toutes délibérations et votes portant sur l'ordre du jour, et de signer tous documents s'y rapportant.</p>
    <p>Sens du vote : ☐ Le mandataire vote librement &nbsp;&nbsp; ☐ Instructions de vote jointes</p>
    <p>Fait à <span class="line" style="min-width:160px"></span>, le <span class="line" style="min-width:140px"></span></p>
    <div class="sign"><div>Signature du mandant<br>(précédée de la mention « Bon pour pouvoir »)</div><div>Signature du mandataire</div></div>
    <div class="note">Le nombre de pouvoirs qu'un mandataire peut détenir et les personnes pouvant être mandataires sont encadrés par la loi 18-00 et par le règlement de copropriété.</div>
  </div>
</div>

<div class="foot">Propnex Property Management — document personnel, ne pas diffuser</div>
</div></body></html>`;

  res.set('Cache-Control', 'no-store').type('html').send(html);
});

module.exports = router;
