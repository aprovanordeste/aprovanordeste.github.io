// Confere o data.json antes de publicar o Radar. Uso: node robo/conferir.mjs [data.json anterior]
import { readFileSync } from "node:fs";
const d = JSON.parse(readFileSync(new URL("../data.json", import.meta.url), "utf8")), E = [];
const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" }).format(new Date());
const data = s => /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s)) && new Date(s + "T00:00Z").toISOString().slice(0, 10) === s;
const link = s => { try { return new URL(s).protocol === "https:"; } catch { return false; } };
const UFS = "AL BA CE MA PB PE PI RN SE NE BR".split(" "), ids = new Set();
if (d.atualizado !== hoje) E.push(`"atualizado" devia ser ${hoje}`);
if (/<[a-z!/]/i.test(JSON.stringify(d))) E.push("tem código HTML nos textos");
for (const c of d.concursos) {
  const e = m => E.push(`${c.id || c.orgao}: ${m}`);
  if (!/^[a-z0-9-]+$/.test(c.id || "") || ids.has(c.id)) e("id inválido ou repetido"); ids.add(c.id);
  for (const k of ["orgao", "cargo", "vagas", "salario", "banca", "inscricoes"]) if (!String(c[k] || "").trim()) e(`falta ${k}`);
  if (!UFS.includes(c.uf)) e("uf inválida");
  if (!["aberto", "previsto", "andamento"].includes(c.status)) e("status inválido");
  for (const k of ["fimInscricao", "prova"]) if (c[k] && !data(c[k])) e(`${k} inválida`);
  if (c.status === "aberto") { if (!c.fimInscricao) e("aberto sem fim da inscrição"); else if (c.fimInscricao < hoje) e("inscrição já terminou: mude para andamento"); if (!link(c.inscricao)) e("aberto sem link de inscrição"); }
  if (!link(c.fonte)) e("fonte inválida"); if (c.edital && !link(c.edital)) e("link do edital inválido");
  if ((!c.niveis?.length && c.status !== "previsto") || (c.niveis || []).some(n => !["fundamental", "medio", "superior"].includes(n))) e("niveis inválidos");
  if (!c.materias?.length || !["edital", "ultimo", "estimado"].includes(c.matFonte)) e("matérias ou matFonte inválidos");
}
d.noticias.forEach((n, i) => { if (!(data(n.data) || /^\d{4}-(0[1-9]|1[0-2])$/.test(n.data)) || n.data > hoje || !n.titulo || !n.texto || !n.fonteNome || !link(n.fonte) || !UFS.includes(n.uf)) E.push(`notícia ${i + 1} incompleta: ${n.titulo}`); if (i && n.data > d.noticias[i - 1].data) E.push(`notícias fora de ordem: ${n.titulo}`); });
if (process.argv[2]) { const a = JSON.parse(readFileSync(process.argv[2], "utf8")); const fora = a.concursos.filter(c => !ids.has(c.id)).map(c => c.id); if (fora.length > 3) E.push(`saíram ${fora.length} concursos de uma vez: ${fora.join(", ")}`); }
if (E.length) { console.error("NÃO PUBLICAR:\n- " + E.join("\n- ")); process.exit(1); }
console.log(`Tudo certo: ${d.concursos.length} concursos (${d.concursos.filter(c => c.status === "aberto").length} abertos) e ${d.noticias.length} notícias.`);
