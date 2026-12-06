/*
 * Evidéncies d’aprenentatge · servidor (Google Apps Script, ADR 0023).
 *
 * Web app publicada «Ejecutar como: yo» (la cuenta del centro, dueña de la carpeta de Drive y remitente de los
 * correos) y «Quién tiene acceso: cualquier usuario de escolagarona.com». Así Google identifica al alumno
 * (Session.getActiveUser) y nadie puede enviar fichas en nombre de otro ni desde fuera del centro.
 *
 * El servidor valida siempre con las mismas reglas que la página (`ReglasEvidencias`, fichero generado Regles.js).
 * Propiedades del script (opcionales): CARPETA_ARREL (id de la carpeta raíz; si falta, se crea y se guarda) y
 * DOMINI (por defecto el de las reglas).
 */

var R = ReglasEvidencias;
var ZONA = 'Europe/Madrid';

/* ---------- Página ---------- */

// oxlint-disable-next-line no-unused-vars -- entrada de Apps Script
function doGet() {
  var t = HtmlService.createTemplateFromFile('Index');
  t.correu = usuari_();
  t.domini = domini_();
  return t.evaluate()
    .setTitle("Evidéncies d’aprenentatge")
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** La página incluye otros ficheros HTML del proyecto (reglas generadas y logo). */
// oxlint-disable-next-line no-unused-vars -- entrada de Apps Script
function include_(nom) {
  return HtmlService.createHtmlOutputFromFile(nom).getContent();
}

/* ---------- Llamadas desde la página (google.script.run) ---------- */

/**
 * Guarda el audio en la carpeta del alumno y devuelve su enlace (para el QR de la ficha).
 * `audio` = { mime, b64 }.
 */
// oxlint-disable-next-line no-unused-vars -- entrada de Apps Script
function pujarAudio(ficha, audio) {
  var ctx = preparar_(ficha);
  if (!ctx.ficha.audio) throw new Error('Aguest tipe de ficha non admet àudio.');
  var bytes = Utilities.base64Decode(String((audio && audio.b64) || ''));
  var mime = String((audio && audio.mime) || '');
  if (!R.audioAceptado(mime, bytes.length)) throw new Error('Non s’a pogut sauvar er àudio. Revisa eth format der archiu o era sua mida. Màxim: 15 MB.');
  var carpeta = carpetaAlumne_(ctx.ficha, ctx.correu);
  var fitxer = carpeta.createFile(Utilities.newBlob(bytes, mime, R.nombreArchivo(ctx.ficha, R.extensionAudio(mime))));
  var public_ = true;
  try {
    fitxer.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch {
    // El administrador de Google del centro puede prohibir compartir fuera del dominio.
    public_ = false;
    fitxer.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW);
  }
  return { id: fitxer.getId(), url: 'https://drive.google.com/file/d/' + fitxer.getId() + '/view', public: public_ };
}

/**
 * Guarda el PDF en la carpeta del alumno y lo envía por correo al alumno (y al maestro, si lo ha escrito).
 * `pdfB64` = el PDF en base64; `audioId` = el id que devolvió `pujarAudio`, si hay audio.
 */
// oxlint-disable-next-line no-unused-vars -- entrada de Apps Script
function enviarFitxa(ficha, pdfB64, audioId) {
  var ctx = preparar_(ficha);
  var bytes = Utilities.base64Decode(String(pdfB64 || ''));
  if (bytes.length < 5 || bytes.length > R.LIMITES.pdf || String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) !== '%PDF') {
    throw new Error('Eth PDF non ei corrècte. Torna-ac a ensajar.');
  }
  var carpeta = carpetaAlumne_(ctx.ficha, ctx.correu);
  var audioUrl = '';
  if (audioId) {
    var audio = DriveApp.getFileById(String(audioId));
    if (!dinsCarpeta_(audio, carpeta)) throw new Error('Er àudio non ei deth tòn dossièr.');
    audioUrl = 'https://drive.google.com/file/d/' + audio.getId() + '/view';
  }
  var pdf = carpeta.createFile(Utilities.newBlob(bytes, 'application/pdf', R.nombreArchivo(ctx.ficha)));
  var pdfUrl = pdf.getUrl();
  var destinataris = [ctx.correu].concat(ctx.ficha.prof && ctx.ficha.prof !== ctx.correu ? [ctx.ficha.prof] : []);
  var enviat = false;
  if (MailApp.getRemainingDailyQuota() >= destinataris.length) {
    MailApp.sendEmail({
      to: ctx.correu,
      cc: destinataris.length > 1 ? destinataris[1] : undefined,
      subject: R.asuntoCorreo(ctx.ficha),
      htmlBody: R.cuerpoCorreo(ctx.ficha, { audio: audioUrl || undefined }),
      name: 'Escòla Garona',
      attachments: [pdf.getBlob()],
    });
    enviat = true;
  }
  return { pdf: pdfUrl, carpeta: carpeta.getUrl(), correus: enviat ? destinataris : [], enviat: enviat };
}

/* ---------- Internas ---------- */

function domini_() {
  return PropertiesService.getScriptProperties().getProperty('DOMINI') || R.DOMINIO;
}

/** Correo del alumno que ha entrado, solo si es del centro; si no, ''. */
function usuari_() {
  var c = String(Session.getActiveUser().getEmail() || '').toLowerCase();
  return R.correoValido(c, domini_()) ? c : '';
}

function avui_() {
  return Utilities.formatDate(new Date(), ZONA, 'yyyy-MM-dd');
}

/** Identifica, limita y valida. Devuelve la ficha normalizada y el correo del alumno. */
function preparar_(fichaCruda) {
  var correu = usuari_();
  if (!correu) throw new Error('Entra damb eth tòn compde dera escòla (@' + domini_() + ').');
  limitar_(correu);
  var ficha = R.normalizarFicha(fichaCruda || {});
  var errors = R.validarFicha(ficha, { hoy: avui_(), dominio: domini_() });
  var claus = Object.keys(errors);
  if (claus.length) throw new Error('Revisa era ficha: ' + errors[claus[0]]);
  return { ficha: ficha, correu: correu };
}

function limitar_(correu) {
  var cache = CacheService.getScriptCache();
  var clau = 'envios:' + correu;
  var marques = [];
  try { marques = JSON.parse(cache.get(clau) || '[]'); } catch { marques = []; }
  var noves = R.anotarEnvio(Array.isArray(marques) ? marques : [], Date.now());
  if (!noves) throw new Error('As enviat massa fiches en pòc temps. Demora ua ora.');
  cache.put(clau, JSON.stringify(noves), 3600);
}

function arrel_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('CARPETA_ARREL');
  if (id) return DriveApp.getFolderById(id);
  var carpeta = DriveApp.createFolder(R.CARPETA_RAIZ);
  props.setProperty('CARPETA_ARREL', carpeta.getId());
  return carpeta;
}

function filla_(pare, nom) {
  var it = pare.getFoldersByName(nom);
  return it.hasNext() ? it.next() : pare.createFolder(nom);
}

/**
 * Carpeta raíz › curso escolar › curso › alumno. La del alumno se reconoce por su correo (descripción de la
 * carpeta), no por el nombre que escribe: si un día lo escribe distinto, sus fichas siguen en la misma carpeta.
 * Con bloqueo, para que dos envíos a la vez no creen carpetas repetidas.
 */
function carpetaAlumne_(ficha, correu) {
  var bloqueig = LockService.getScriptLock();
  bloqueig.waitLock(20000);
  try {
    var ruta = R.rutaCarpeta(ficha);
    var curs = filla_(filla_(arrel_(), ruta[0]), ruta[1]);
    var it = curs.getFolders();
    while (it.hasNext()) {
      var c = it.next();
      if (c.getDescription() === correu) return c;
    }
    var nova = curs.createFolder(ruta[2]);
    nova.setDescription(correu);
    return nova;
  } finally {
    bloqueig.releaseLock();
  }
}

function dinsCarpeta_(fitxer, carpeta) {
  var pares = fitxer.getParents();
  while (pares.hasNext()) if (pares.next().getId() === carpeta.getId()) return true;
  return false;
}
