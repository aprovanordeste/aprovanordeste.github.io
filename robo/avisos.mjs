// Robô de avisos do Aprova Nordeste. Roda no GitHub Actions de hora em hora e quando o app é atualizado.
// Manda para o celular os mesmos avisos que aparecem no sininho do app.
// Os registros do GitHub são públicos: aqui só saem números, nunca nome, e-mail ou código de aluno.
import { createHash, createSign } from "node:crypto";
import { readFile } from "node:fs/promises";

const chave = JSON.parse(process.env.FIREBASE_KEY || "{}");
if (!chave.private_key) { console.error("Falta o segredo FIREBASE_KEY."); process.exit(1); }
const TESTE = process.env.TESTE === "true", DIA = 86400000, agora = Date.now();
const CONTAS_TESTE = ["362aba6275bd92192347", "a25f2b33d76fab928af8"]; // e-mails do responsável, embaralhados
const PROJ = chave.project_id, APP = "https://aprovanordeste.github.io/";
const FS = `https://firestore.googleapis.com/v1/projects/${PROJ}/databases/(default)/documents`;
const local = o => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza", ...o }).format(new Date());
const hoje = local({}), hora = Number(local({ hour: "2-digit", hourCycle: "h23" }));
const falta = d => Math.round((Date.parse(d) - Date.parse(hoje)) / DIA);
const corta = (s, n) => s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s;
const b64 = x => Buffer.from(typeof x === "string" ? x : JSON.stringify(x)).toString("base64url");

if (!TESTE && (hora < 8 || hora > 21)) { console.log("Fora do horário de avisos (8h às 21h). Fica para a próxima."); process.exit(0); }

async function acesso() {
  const s = Math.floor(agora / 1000);
  const corpo = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iss: chave.client_email, aud: "https://oauth2.googleapis.com/token", iat: s, exp: s + 3600, scope: "https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging" })}`;
  const ass = createSign("RSA-SHA256").update(corpo).sign(chave.private_key, "base64url");
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${corpo}.${ass}` }) });
  if (!r.ok) throw new Error("A chave do Firebase foi recusada: " + r.status);
  return (await r.json()).access_token;
}
const token = await acesso();
const api = (url, corpo, method = "POST") => fetch(url, { method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: corpo && JSON.stringify(corpo) });

// ===== O que há de novo para todo mundo =====
const ler = f => readFile(new URL("../" + f, import.meta.url), "utf8");
const { concursos, noticias } = JSON.parse(await ler("data.json")), html = await ler("index.html");
const versao = html.match(/const VERSAO = "([^"]+)"/)?.[1] || "";
let novidade = ""; try { novidade = JSON.parse(`"${html.match(/const NOVIDADES = \[\s*\{v:"[^"]+", d:"[^"]+", itens:\["((?:[^"\\]|\\.)*)"/)[1]}"`); } catch {}
const QS = JSON.parse(html.match(/<script[^>]*id="questoes"[^>]*>([\s\S]*?)<\/script>/)[1]);
const qdia = QS[Math.floor(agora / DIA) % QS.length];

const r0 = await api(`${FS}/robo/estado`, null, "GET");
if (!r0.ok && r0.status !== 404) throw new Error("Não consegui ler o estado: " + r0.status);
const antes = r0.ok ? JSON.parse((await r0.json()).fields.json.stringValue) : null;
const estado = { dia: hoje, versao, concursos: Object.fromEntries(concursos.map(c => [c.id, c.status])), noticias: noticias.map(n => n.fonte) };
const manha = !antes || antes.dia !== hoje;

const geral = [];
if (antes) {
  const novos = concursos.filter(c => !(c.id in antes.concursos)), abriu = concursos.filter(c => c.status === "aberto" && c.id in antes.concursos && antes.concursos[c.id] !== "aberto");
  if (novos.length) geral.push({ tag: "concursos", aba: "concursos", t: novos.length === 1 ? "📢 Concurso novo no Radar" : `📢 ${novos.length} concursos novos no Radar`, c: novos.slice(0, 3).map(c => c.orgao).join(", ") + (novos.length > 3 ? " e mais" : "") });
  if (abriu.length) geral.push({ tag: "abriu", aba: "concursos", t: "📝 Inscrições abertas", c: abriu.slice(0, 3).map(c => c.orgao).join(", ") });
  const nov = noticias.filter(n => !antes.noticias.includes(n.fonte));
  if (nov.length) geral.push({ tag: "noticias", aba: "noticias", t: nov.length === 1 ? `📰 ${nov[0].titulo}` : `📰 ${nov.length} notícias novas`, c: nov.length === 1 ? nov[0].texto : nov.slice(0, 3).map(n => n.titulo).join("\n") });
  if (versao && antes.versao !== versao) geral.push({ tag: "versao", aba: "novidades", t: "🆕 O app foi atualizado", c: novidade });
}

// ===== O que é de cada aluno =====
function pessoais(e, a) {
  const L = [], meus = new Set([...(e.favs || []), ...(e.planos || []).map(p => p.conc)]);
  if (a.ok) {
    const rev = [...new Set((e.revisoes || []).filter(r => !r.feita && r.data <= hoje).map(r => r.materia))];
    if (rev.length) L.push({ aba: "cronograma", t: rev.length === 1 ? `🔁 Hoje é dia de revisar: ${rev[0]}` : `🔁 Você tem ${rev.length} revisões para hoje`, c: rev.length === 1 ? "Faça o teste rápido e veja se aprendeu." : rev.slice(0, 3).join(", ") + (rev.length > 3 ? " e mais" : "") });
  }
  for (const c of concursos.filter(c => meus.has(c.id))) {
    const i = c.status === "aberto" && c.fimInscricao ? falta(c.fimInscricao) : null, p = c.prova ? falta(c.prova) : null;
    if (i !== null && i >= 0 && i <= 3) L.push({ aba: "concursos", t: i === 0 ? "⏰ Último dia de inscrição" : `⏰ Inscrições terminam ${i === 1 ? "amanhã" : `em ${i} dias`}`, c: c.orgao });
    if ([0, 1, 7, 30].includes(p)) L.push({ aba: a.ok ? "cronograma" : "concursos", t: p === 0 ? "📅 Hoje é a prova. Boa sorte!" : p === 1 ? "📅 A prova é amanhã" : `📅 Faltam ${p} dias para a prova`, c: c.orgao });
  }
  if (a.ate > agora) { const d = Math.ceil((a.ate - agora) / DIA); if (d <= 3) L.push({ aba: "suporte", t: `⌛ Sua assinatura vence em ${d} dia${d > 1 ? "s" : ""}`, c: "Renove para não perder o acesso." }); }
  else if (a.resta === 2 || a.resta === 1) L.push({ aba: "suporte", t: a.resta === 1 ? "⌛ Último dia do seu teste grátis" : "⌛ Seu teste grátis termina em 2 dias", c: "Assine por R$ 9,90 e continue com tudo liberado." });
  else if (!a.ok && agora - Math.max(a.ate, a.criado + 7 * DIA) < DIA) L.push({ aba: "suporte", t: a.ate ? "🔒 Sua assinatura venceu" : "🔒 Seu teste grátis acabou", c: "Assine por R$ 9,90 para voltar a ter tudo liberado." });
  if (!L.length) return null;
  return { tag: "dia", aba: L[0].aba, t: L[0].t, c: [L[0].c, ...L.slice(1, 4).map(x => `${x.t}: ${x.c}`)].join("\n") };
}

// Guarda o estado antes de enviar: se algo falhar no meio, ninguém recebe aviso repetido.
if (!TESTE && JSON.stringify(antes) !== JSON.stringify(estado)) {
  const w = await api(`${FS}/robo/estado`, { fields: { json: { stringValue: JSON.stringify(estado) } } }, "PATCH");
  if (!w.ok) throw new Error("Não consegui guardar o estado: " + w.status);
}
const q = await api(`${FS}:runQuery`, { structuredQuery: { from: [{ collectionId: "usuarios" }], where: { fieldFilter: { field: { fieldPath: "push" }, op: "GREATER_THAN", value: { stringValue: "" } } } } });
if (!q.ok) throw new Error("Não consegui ler os alunos: " + q.status);
const alunos = (await q.json()).filter(x => x.document).map(x => x.document);
let ok = 0, erro = 0, saiu = 0;
for (const doc of alunos) {
  const f = doc.fields, uid = doc.name.split("/").pop(), ms = k => f[k]?.timestampValue ? Date.parse(f[k].timestampValue) : 0;
  if (f.bloqueado?.booleanValue) continue;
  const ate = ms("assinanteAte"), criado = ms("criado"), resta = Math.min(7, Math.ceil((criado + 7 * DIA - agora) / DIA)), a = { ate, criado, resta, ok: ate > agora || resta > 0 };
  let fila = [];
  if (TESTE) {
    if (!CONTAS_TESTE.includes(createHash("sha256").update((f.email?.stringValue || "").toLowerCase()).digest("hex").slice(0, 20))) continue;
    const c = concursos.at(-1), n = noticias[0];
    fila = [{ tag: "t1", aba: "concursos", t: "📢 Concurso novo no Radar (teste)", c: c.orgao }, { tag: "t2", aba: "noticias", t: `📰 ${n.titulo} (teste)`, c: n.texto }, { tag: "t3", aba: "qdia", t: "❓ Questão do dia (teste)", c: corta(`${qdia.m}: ${qdia.e}`, 160) }];
  } else {
    const marca = {};
    if (f.recado?.stringValue && agora - ms("recadoEm") < 2 * DIA && f.pushRecado?.stringValue !== f.recadoEm.timestampValue) { fila.push({ tag: "recado", aba: "suporte", t: "💬 Recado do Aprova Nordeste", c: f.recado.stringValue }); marca.pushRecado = { stringValue: f.recadoEm.timestampValue }; }
    if (ate > agora && agora - ms("liberadoEm") < DIA && f.pushAte?.stringValue !== f.assinanteAte.timestampValue) { fila.push({ tag: "liberada", aba: "suporte", t: "✅ Assinatura liberada!", c: `Acesso completo até ${new Date(ate).toLocaleDateString("pt-BR", { timeZone: "America/Fortaleza" })}. Bons estudos!` }); marca.pushAte = { stringValue: f.assinanteAte.timestampValue }; }
    if (Object.keys(marca).length) { const w = await api(`${FS}/usuarios/${uid}?currentDocument.exists=true&${Object.keys(marca).map(k => "updateMask.fieldPaths=" + k).join("&")}`, { fields: marca }, "PATCH"); if (!w.ok) { erro++; fila = []; } }
    if (manha) {
      const d = await api(`${FS}/usuarios/${uid}/dados/estudo`, null, "GET"); let e = {};
      if (d.ok) { try { e = JSON.parse((await d.json()).fields.json.stringValue); } catch { erro++; } } else if (d.status !== 404) erro++;
      const p = pessoais(e, a); if (p) fila.push(p);
      if (a.ok) fila.push({ tag: "qdia", aba: "qdia", t: "❓ Questão do dia", c: corta(`${qdia.m}: ${qdia.e}`, 160) });
    }
    fila.push(...geral);
  }
  for (const m of fila) {
    const r = await api(`https://fcm.googleapis.com/v1/projects/${PROJ}/messages:send`, { message: { token: f.push.stringValue, notification: { title: corta(m.t, 90), body: corta(m.c, 300) }, data: { aba: m.aba }, webpush: { headers: { TTL: "43200" }, notification: { icon: APP + "icon-192.png", tag: `${m.tag}-${hoje}` }, fcm_options: { link: `${APP}?aba=${m.aba}` } } } });
    if (r.ok) ok++;
    else if (r.status === 404) { saiu++; await api(`${FS}/usuarios/${uid}?currentDocument.exists=true&updateMask.fieldPaths=push`, { fields: {} }, "PATCH"); break; } // desinstalou ou bloqueou
    else erro++;
  }
}
console.log(`${hoje} ${hora}h: ${alunos.length} com notificação ativa, ${ok} enviadas, ${geral.length} novidades gerais${manha ? ", com os avisos da manhã" : ""}, ${saiu} desativadas, ${erro} com erro.`);
if (erro && !ok) process.exit(1);
