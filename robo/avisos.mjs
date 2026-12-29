// Robô de avisos do Aprova Nordeste. Roda uma vez por dia no GitHub Actions.
// Lê as revisões e os concursos de cada aluno e manda a notificação para o celular.
// Os registros do GitHub são públicos: aqui só saem números, nunca nome, e-mail ou código de aluno.
import { createHash, createSign } from "node:crypto";
import { readFile } from "node:fs/promises";

const chave = JSON.parse(process.env.FIREBASE_KEY || "{}");
if (!chave.private_key) { console.error("Falta o segredo FIREBASE_KEY."); process.exit(1); }
const TESTE = process.env.TESTE === "true";
const CONTAS_TESTE = ["362aba6275bd92192347", "a25f2b33d76fab928af8"]; // e-mails do responsável, embaralhados
const PROJ = chave.project_id, APP = "https://aprovanordeste.github.io/";
const BASE = `projects/${PROJ}/databases/(default)/documents`, FS = `https://firestore.googleapis.com/v1/${BASE}`;
const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" }).format(new Date());
const falta = d => Math.round((Date.parse(d) - Date.parse(hoje)) / 86400000);
const b64 = x => Buffer.from(typeof x === "string" ? x : JSON.stringify(x)).toString("base64url");

async function acesso() {
  const s = Math.floor(Date.now() / 1000);
  const corpo = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iss: chave.client_email, aud: "https://oauth2.googleapis.com/token", iat: s, exp: s + 3600, scope: "https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging" })}`;
  const ass = createSign("RSA-SHA256").update(corpo).sign(chave.private_key, "base64url");
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${corpo}.${ass}` }) });
  if (!r.ok) throw new Error("A chave do Firebase foi recusada: " + r.status);
  return (await r.json()).access_token;
}
const token = await acesso();
const api = (url, corpo, method = "POST") => fetch(url, { method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: corpo && JSON.stringify(corpo) });

// O que avisar para um aluno
export function mensagem(e, concursos) {
  const rev = [...new Set((e.revisoes || []).filter(r => !r.feita && r.data <= hoje).map(r => r.materia))];
  const meus = new Set([...(e.favs || []), ...(e.planos || []).map(p => p.conc)]), L = [];
  if (rev.length) L.push({ t: rev.length === 1 ? `🔁 Hoje é dia de revisar: ${rev[0]}` : `🔁 Você tem ${rev.length} revisões para hoje`, c: rev.length === 1 ? "Faça o teste rápido e veja se aprendeu." : rev.slice(0, 3).join(", ") + (rev.length > 3 ? " e mais" : "") });
  for (const c of concursos.filter(c => meus.has(c.id))) {
    const i = c.status === "aberto" && c.fimInscricao ? falta(c.fimInscricao) : null, p = c.prova ? falta(c.prova) : null;
    if ([0, 1, 3].includes(i)) L.push({ t: i === 0 ? "⏰ Último dia de inscrição" : `⏰ Inscrições terminam ${i === 1 ? "amanhã" : "em 3 dias"}`, c: c.orgao });
    if ([0, 1, 7, 30].includes(p)) L.push({ t: p === 0 ? "📅 Hoje é a prova. Boa sorte!" : p === 1 ? "📅 A prova é amanhã" : `📅 Faltam ${p} dias para a prova`, c: c.orgao });
  }
  if (!L.length) return null;
  // Uma notificação só por dia, para não incomodar
  return { title: L[0].t, body: [L[0].c, ...L.slice(1, 3).map(x => `${x.t}: ${x.c}`)].join("\n") };
}

const { concursos } = JSON.parse(await readFile(new URL("../data.json", import.meta.url), "utf8"));
const q = await api(`${FS}:runQuery`, { structuredQuery: { from: [{ collectionId: "usuarios" }], where: { fieldFilter: { field: { fieldPath: "push" }, op: "GREATER_THAN", value: { stringValue: "" } } } } });
if (!q.ok) throw new Error("Não consegui ler os alunos: " + q.status);
const alunos = (await q.json()).filter(x => x.document).map(x => x.document);
let ok = 0, erro = 0, nada = 0, saiu = 0;
for (const a of alunos) {
  const f = a.fields, uid = a.name.split("/").pop(), agora = Date.now();
  const criado = Date.parse(f.criado?.timestampValue || 0), ate = Date.parse(f.assinanteAte?.timestampValue || 0);
  if (f.bloqueado?.booleanValue) { nada++; continue; }
  let m = null;
  if (TESTE) { if (!CONTAS_TESTE.includes(createHash("sha256").update((f.email?.stringValue || "").toLowerCase()).digest("hex").slice(0, 20))) continue; m = { title: "Teste do Aprova Nordeste ✅", body: "As notificações estão funcionando." }; }
  else {
    const d = await api(`${FS}/usuarios/${uid}/dados/estudo`, null, "GET");
    if (!d.ok) { if (d.status === 404) nada++; else erro++; continue; }
    let e = {}; try { e = JSON.parse((await d.json()).fields.json.stringValue); } catch { erro++; continue; }
    if (!(ate > agora || agora - criado < 7 * 86400000)) e = { favs: e.favs, planos: e.planos }; // sem acesso: só avisos do Radar, que é livre
    m = mensagem(e, concursos);
  }
  if (!m) { nada++; continue; }
  const r = await api(`https://fcm.googleapis.com/v1/projects/${PROJ}/messages:send`, { message: { token: f.push.stringValue, notification: m, webpush: { headers: { TTL: "43200" }, notification: { icon: APP + "icon-192.png", tag: "aviso-" + hoje }, fcm_options: { link: APP } } } });
  if (r.ok) ok++;
  else if (r.status === 404) { saiu++; await api(`${FS}/usuarios/${uid}?updateMask.fieldPaths=push`, { fields: {} }, "PATCH"); } // desinstalou ou bloqueou
  else erro++;
}
console.log(`${hoje}: ${alunos.length} com notificação ativa, ${ok} enviadas, ${nada} sem aviso hoje, ${saiu} desativadas, ${erro} com erro.`);
if (erro && !ok) process.exit(1);
