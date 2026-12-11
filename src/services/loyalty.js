// Fidelisation : rappels d'anniversaire (offre) et invitations aux evenements.
// Envoi par e-mail via le SMTP deja configure (services/mailer.js).
const Customer = require('../models/Customer');
const { sendSiteMail } = require('./mailer');

const SITE = (process.env.FRONTEND_URL || 'https://www.wenamfood.com').replace(/\/$/, '');

// Gabarit d'e-mail simple et sobre (sans emoji), bilingue selon la langue du client
function wrap(title, bodyHtml) {
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;color:#2A1606">
    <h2 style="color:#8a5a1c">${title}</h2>
    ${bodyHtml}
    <p style="margin-top:28px;font-size:13px;color:#777">Wênam &middot; <a href="${SITE}" style="color:#8a5a1c">${SITE.replace(/^https?:\/\//, '')}</a></p>
  </div>`;
}

function birthdayMail(c) {
  const en = c.lang === 'en';
  const subject = en ? 'Happy birthday from Wênam!' : 'Joyeux anniversaire de la part de Wênam !';
  const body = en
    ? `<p>Dear ${c.name},</p><p>The whole Wênam team wishes you a wonderful birthday. To celebrate, enjoy a little treat on your next visit: show this message to get a surprise from our kitchen.</p><p>See you soon,<br/>Wênam</p>`
    : `<p>Cher(e) ${c.name},</p><p>Toute l'équipe Wênam vous souhaite un très joyeux anniversaire. Pour fêter ça, un petit plaisir vous attend lors de votre prochaine visite : présentez ce message pour recevoir une surprise de notre cuisine.</p><p>À très bientôt,<br/>Wênam</p>`;
  return { subject, html: wrap(subject, body) };
}

function invitationMail(c, ev) {
  const en = c.lang === 'en';
  const subject = en ? `You're invited: ${ev.title}` : `Vous êtes invité(e) : ${ev.title}`;
  const when = ev.when ? `<p><strong>${en ? 'When' : 'Quand'} :</strong> ${ev.when}</p>` : '';
  const where = ev.where ? `<p><strong>${en ? 'Where' : 'Où'} :</strong> ${ev.where}</p>` : '';
  const link = ev.url ? `<p><a href="${ev.url}" style="background:#8a5a1c;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">${en ? 'More & tickets' : 'Infos & billets'}</a></p>` : '';
  const intro = en ? `<p>Dear ${c.name},</p><p>${ev.message || 'We would love to see you at our next event.'}</p>`
    : `<p>Cher(e) ${c.name},</p><p>${ev.message || 'Nous serions ravis de vous accueillir à notre prochain évènement.'}</p>`;
  return { subject, html: wrap(subject, `${intro}${when}${where}${link}`) };
}

// Envoie les voeux d'anniversaire du jour (idempotent sur l'annee en cours)
async function runBirthdayGreetings(now = new Date()) {
  const day = now.getDate();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  const list = await Customer.find({
    birthdayDay: day, birthdayMonth: month, consentEmail: true,
    email: { $nin: ['', null] },
    $or: [{ lastBirthdayGreetingYear: { $exists: false } }, { lastBirthdayGreetingYear: { $ne: year } }],
  });
  let sent = 0;
  for (const c of list) {
    try {
      const { subject, html } = birthdayMail(c);
      await sendSiteMail({ to: c.email, subject, html }); // eslint-disable-line no-await-in-loop
      c.lastBirthdayGreetingYear = year;
      await c.save(); // eslint-disable-line no-await-in-loop
      sent += 1;
    } catch (err) { console.warn('[loyalty] anniv', c.email, err.message); }
  }
  if (sent) console.log(`[loyalty] ${sent} voeu(x) d'anniversaire envoye(s)`);
  return sent;
}

// Envoie une invitation a tous les clients consentants (ou a une langue donnee)
async function sendInvitations(ev, filter = {}) {
  const q = { consentEmail: true, email: { $nin: ['', null] }, ...filter };
  const list = await Customer.find(q);
  let sent = 0;
  for (const c of list) {
    try {
      const { subject, html } = invitationMail(c, ev);
      await sendSiteMail({ to: c.email, subject, html }); // eslint-disable-line no-await-in-loop
      sent += 1;
    } catch (err) { console.warn('[loyalty] invit', c.email, err.message); }
  }
  console.log(`[loyalty] ${sent} invitation(s) envoyee(s)`);
  return sent;
}

// Planificateur simple : verifie les anniversaires une fois par jour.
let timer = null;
function startScheduler() {
  if (timer) return;
  const tick = () => { runBirthdayGreetings().catch((e) => console.warn('[loyalty]', e.message)); };
  // premier passage peu apres le demarrage, puis toutes les 24 h
  setTimeout(tick, 60 * 1000);
  timer = setInterval(tick, 24 * 60 * 60 * 1000);
  console.log('[loyalty] planificateur anniversaires actif');
}

module.exports = { runBirthdayGreetings, sendInvitations, startScheduler };
