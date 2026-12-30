# Teste de uso da Pauta (2026-12-30)

Três pessoas **simuladas por IA** usaram o app de verdade num navegador (banco zerado, prédio, tutorial), do primeiro clique
ao sétimo dia: despejar, organizar, abrir tarefa, pedir ajuda, ver o que importa, concluir, corrigir. Três rodadas, cada uma
com gente nova que não viu a versão anterior.

- **Marlene**, 46, dona de loja, nunca usou app de tarefas (notebook).
- **Rafael**, 29, analista de TI, largou Todoist, Notion e Trello (monitor grande).
- **Bia**, 22, estudante com TDAH, só celular.

## Leia as notas com estes descontos

- São personagens, não gente. Servem para achar tropeço, não para prever se alguém vai pagar ou voltar.
- A IA da Pauta era um **simulador de regras** (o ambiente não alcança a OpenAI). A nota de IA mede o simulador e a forma
  como a tela lida com o erro, não o modelo real.
- Entre a rodada 2 e a 3 o simulador também ficou menos tosco (parou de juntar por verbo, passou a ler "quinta 19h"). Parte
  da subida de IA e ajuda vem disso, não da tela.

## Notas (0 a 10, média das três; entre parênteses Marlene, Rafael, Bia)

| | 1: tela antiga | 2: tela cheia | 3: com desfazer |
|---|---|---|---|
| Usabilidade | 3,0 (3, 3, 3) | 5,7 (5, 6, 6) | **7,0** (7, 7, 7) |
| Indicação | 1,3 (1, 1, 2) | 4,0 (3, 4, 5) | **6,0** (6, 5, 7) |
| Ajuda | 3,3 (3, 2, 5) | 4,7 (4, 3, 7) | **6,7** (7, 6, 7) |
| Aproveitamento | 2,3 (2, 2, 3) | 5,0 (4, 5, 6) | **6,3** (7, 6, 6) |
| Tela | 3,3 (4, 4, 2) | 6,0 (6, 7, 5) | **6,0** (6, 6, 6) |
| Design | 6,0 (6, 6, 6) | 7,0 (6, 7, 8) | **6,7** (6, 7, 7) |
| IA | 2,3 (2, 2, 3) | 4,0 (3, 4, 5) | **5,0** (6, 5, 4) |
| Navegação | 4,7 (4, 5, 5) | 6,3 (7, 6, 6) | **6,3** (6, 6, 7) |
| Voltaria amanhã? | ninguém | "talvez uma vez" | os três, com ressalva |

## O que cada rodada mostrou

1. **"Sumiu tudo."** Organizar não dizia o que tinha feito; 9 a 10 cliques caçando a tarefa. Vários assuntos viravam um só.
   No celular o campo tinha 55 px. "frentes", "tick", "clarear a vista" e "endpoints" não diziam nada a ninguém.
2. **"Não confio."** A tela melhorou, mas a Pauta juntava errado sem dizer o quê nem deixar desfazer, toda dúvida obrigava a
   criar uma tarefa (nasceu a "Aff") e detalhe escrito sumia.
3. **Voltariam.** O que sobrou está abaixo.

Corrigido **depois** da rodada 3, com teste automático mas sem nova rodada: texto duplicado quando a IA falha; "deixar de
lado" sem desfazer em "O que importa agora?"; pedir "o que importa" no meio do organizar; exemplo prendendo uma área; Esc no
tutorial e na busca; "separar" virou "virar tarefa"; comentário não vira tarefa (regra no prompt).

## Em aberto

- **O prédio é um clique a mais toda vez** (os três reclamaram). Decisão de produto do chefe.
- **Trabalho, Faculdade e Pessoal** não servem para quem tem loja, casa e filha. Perguntar as áreas na primeira vez?
- **"por onde eu começo?" saiu genérico**: conferir com o modelo real.
- **Conferir com o modelo real** se ele separa bem os assuntos, acerta a área e respeita a regra do comentário.
- "deixar de lado" ainda deixa dúvida (é apagar?). Terminadas e resultado do organizar ocupam espaço na lista.
