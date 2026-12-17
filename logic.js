// Logica pura dell'app: nel browser sono funzioni globali, in Node un modulo.

// Il giorno di un istante a Roma, "aaaa-mm-gg".
const giornoRoma = (d) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(new Date(d));

// Quello che si scrive in un campo: virgola o punto. null se non è un numero.
function numero(testo) {
  const t = String(testo ?? '').trim().replace(',', '.');
  return t !== '' && Number.isFinite(Number(t)) ? Number(t) : null;
}

// Blocco: A1/A2 -> A, 2A/2B -> 2.
const prefisso = (b) => (/^[A-Z]/.test(b) ? b.replace(/\d+$/, '') : b.replace(/[A-Za-z]+$/, ''));

// A casa gli esercizi di fila nello stesso blocco sono un superset.
function blocchi(righe) {
  const out = [];
  for (const r of righe) {
    if (r.tipo !== 'Esercizio') {
      out.push({ tipo: 'cambio', righe: [r] });
      continue;
    }
    const ultimo = out.at(-1);
    const prima = ultimo?.tipo !== 'cambio' && ultimo?.righe[0];
    if (prima && r.luogo === 'A casa' && prima.luogo === 'A casa' && r.blocco && prefisso(prima.blocco) === prefisso(r.blocco)) {
      ultimo.tipo = 'superset';
      ultimo.righe.push(r);
    } else out.push({ tipo: 'singolo', righe: [r] });
  }
  return out;
}

// Serie dal piano, valori dal piano o dall'ultima seduta (serie per serie).
function valoriIniziali(riga, sedute) {
  const ultime = sedute?.[0]?.serie ?? [];
  return Array.from({ length: riga.serie }, (_, i) => {
    const prima = ultime[i] ?? ultime.at(-1);
    return {
      kg: riga.kg ?? prima?.kg ?? '',
      rip: (riga.max == null || riga.min == null ? prima?.rip : riga.min) ?? '',
      ok: false,
    };
  });
}

function cambiaPeso(serie, i, kg) {
  const vecchio = String(serie[i].kg);
  serie[i].kg = kg;
  for (let j = i + 1; j < serie.length && String(serie[j].kg) === vecchio; j++) serie[j].kg = kg;
}

// La giornata di casa di oggi; nei giorni senza, la prima, segnata "riposo".
function giornoPrevisto(piano, data) {
  const oggi = new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', weekday: 'long' }).format(data);
  const casa = piano.filter((r) => r.luogo === 'A casa');
  const riga = casa.find((r) => r.giorno.toLowerCase() === oggi);
  return { giornata: (riga ?? casa[0] ?? piano[0])?.giornata ?? '', riposo: !riga };
}

// La bozza diventa la seduta da mandare: solo gli esercizi "Fatto", solo le serie con ripetizioni.
function sessione(bozza, id) {
  const righe = Object.entries(bozza.esercizi)
    .sort(([a], [b]) => a - b)
    .map(([, e]) => ({
      fatto: e.fatto,
      nome: e.nome,
      serie: e.serie.map((s) => ({ rip: numero(s.rip), kg: numero(s.kg) })).filter((s) => s.rip !== null),
      nota: e.nota.trim().slice(0, 500),
    }))
    .filter((e) => e.fatto && e.serie.length)
    .map(({ nome, serie, nota }, n) => ({ n, nome, serie, nota }));
  return { id, data: bozza.data || giornoRoma(bozza.inizio), giornata: bozza.giornata, righe };
}

// Esercizi "Fatto" con un peso che lo script rifiuterebbe, o che si leggerebbe come "nessun peso".
const pesiSbagliati = (bozza) => Object.values(bozza.esercizi)
  .filter((e) => e.fatto && e.serie.some((s) => {
    const n = numero(s.kg);
    return String(s.kg ?? '').trim() !== '' && (n === null || n < 0 || n > 500);
  }))
  .map((e) => e.nome);

const secondiRimasti = (fine, adesso) => Math.max(0, Math.ceil((fine - adesso) / 1000));

// Toglie l'ultima seduta salvata. Se può essere già partita, va detto anche allo script.
function annullaUltimo({ coda, storico, daAnnullare }, adesso) {
  const [ultima, ...resto] = storico;
  const voce = coda.find((v) => v.id === ultima.id);
  // Una rifiutata può aver già scritto qualche riga.
  const partita = !voce || !!voce.errore || voce.nonPrima <= adesso;
  return {
    coda: coda.filter((v) => v.id !== ultima.id),
    storico: resto,
    daAnnullare: partita ? [...daAnnullare, ultima.id] : daAnnullare,
  };
}

const daInviare = (coda, adesso) => coda.filter((v) => !v.errore && v.nonPrima <= adesso);

// Le scartate restano nel telefono con il motivo: si ritentano alla prossima apertura.
function dopoInvio(coda, salvati, scartati, annullati) {
  const errori = new Map(scartati.map((s) => [s.id, s.errore]));
  return coda
    .filter((v) => !salvati.includes(v.id) && !annullati.includes(v.id))
    .map((v) => (errori.has(v.id) ? { ...v, errore: errori.get(v.id) } : v));
}

// Quante tacche accese su `n` per un progresso 0-1 (quello che arriva da Notion potrebbe essere strano).
const tacche = (progresso, n) => Math.max(0, Math.min(n, Math.round((Number(progresso) || 0) * n)));

if (typeof module !== 'undefined') {
  module.exports = {
    giornoRoma, numero, prefisso, blocchi, valoriIniziali, cambiaPeso, giornoPrevisto, sessione,
    pesiSbagliati, secondiRimasti, annullaUltimo, daInviare, dopoInvio, tacche,
  };
}
