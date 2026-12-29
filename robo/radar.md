# Atualização diária do Radar

Muda **só o `data.json`**. O app lê esse arquivo ao abrir.

## O que fazer
1. Abertos: se `fimInscricao` já passou, mudar `status` para `andamento` e o texto de `inscricoes` para "Encerradas em DD/MM/AAAA". Conferir na fonte se houve prorrogação.
2. Em andamento: conferir data da prova, adiamento ou suspensão. Tirar da lista 30 dias depois da prova.
3. Previstos: conferir se saiu banca ou edital.
4. Procurar editais novos nos 9 estados do Nordeste e federais. Estaduais e municipais de outras regiões não entram.
5. Até 3 notícias novas por dia, só se forem novidade. Manter as 20 mais recentes, da mais nova para a mais antiga.
6. `atualizado` = data de hoje.

## Situações
- `aberto`: dá para se inscrever hoje.
- `previsto`: ainda não abriu. Edital publicado com inscrição futura fica aqui, com as datas em `inscricoes`, e vira `aberto` no dia.
- `andamento`: inscrição encerrada, ou concurso suspenso (escrever SUSPENSO em `inscricoes` e apagar `fimInscricao`, `prova` e `inscricao`).

## Regras
- Conferir todo dia se algum concurso da lista foi suspenso, adiado ou reaberto. Buscar pelo nome + "suspenso", "reabre" e "retificação".
- Olhar o ano da notícia: buscas trazem edições antigas do mesmo concurso.
- Prazo, vaga, salário, taxa e data de prova: confirmar no edital ou na banca. Sem isso, em duas fontes independentes. Na dúvida, não publicar e avisar.
- Nunca inventar. Dado desconhecido é "A definir".
- Escrever com palavras próprias, em português simples, no máximo 2 frases por notícia, sempre com `fonte` e `fonteNome`.
- `matFonte`: `edital` só se as matérias vieram do edital; senão `ultimo` ou `estimado`.
- Não mudar o `id` de um concurso que já existe: os alunos têm cronogramas ligados a ele. Previsto que virou aberto continua com o mesmo id.
- `inscricao` é a página da banca, nunca de cursinho.

## Antes de publicar
`node robo/conferir.mjs /caminho/do/data.json/anterior` tem que responder "Tudo certo".
