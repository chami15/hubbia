# hubbia como produto: decisões

> Debate de 30/11 e 01/12/2026. Linha do produto: branch `producao` (o que roda no domínio; não vai para a main).

## Objetivo
Renda extra e descobrir se a ideia pega. Gastar o mínimo de tempo e dinheiro antes de ter prova de uso.

## Público
Público geral, com nicho de entrada: quem usa IA no dia a dia e "terceiriza o cérebro". Nicho a testar com cuidado: TDAH ("cérebro externo"), sem prometer nada de saúde.

## O que é o produto
O prédio é a imersão, os agentes são a utilidade. Um não vai sem o outro.

## Porta de entrada: Pauta
- Não depende de nada externo; dado pouco sensível; resolve a dor do nicho (despejar tudo e receber tarefas curtas, checklist e o próximo passo).
- Frentes editáveis: trabalho, faculdade e pessoal vêm de exemplo; cada pessoa renomeia, apaga ou cria as suas. (Feito.)

## Versão de teste (modo produto)
- AGENTES_ATIVOS=pauta: só a Pauta trabalha; as outras salas aparecem como vaga com a faixa CONTRATA-SE. (Feito.)
- Agentes entram aos poucos, conforme o teste pedir.
- Fora da versão paga no início: Vita (dado de saúde, LGPD) e Safra/Cifra (risco de parecer consultoria de investimento perante a CVM; conferir antes).

## Single-user: "uma cópia por pessoa"
- Cada testador ganha a própria cópia, com banco próprio. Multiusuário de verdade só depois que o teste provar uso.

## Infra do teste
- VPS Hostinger KVM 2 (você + 5 a 10 testadores); kit em deploy/ e passo a passo em docs/deploy-vps.md. O chefe faz o deploy manualmente.
- Um Postgres com um banco por pessoa; um backend por pessoa; Traefik (o que já roda na VPS) com HTTPS e senha por subdomínio, por labels. (Era Caddy até 02/12/2026.)
- Domínio: hubbia.com.br (registro.br) para o BR e talvez hubbia.dev para fora. Evitar domínios baratos só no 1º ano (.tech, .digital, .sbs, .online, .site).
- Chave da OpenAI do chefe, com limite de gasto mensal no painel da OpenAI. Backup diário com pg_dump.

## Lista de espera
- Agora: Google Forms em português e em inglês (script em Apps Script), respostas numa planilha. Pergunta-chave: quanto a pessoa pagaria por mês.
- Depois, com o domínio: página simples com o vídeo, uma frase e o mesmo formulário.

## Como cobrar (futuro, não decidido)
- Modelo "contratar funcionário": Pauta grátis; contratar mais agentes é pago e acende uma sala nova no prédio.
- Preço: chute de R$ 15–25/mês, a validar com a lista de espera.

## Divulgação
- Marca pessoal, não perfil do produto: o chefe (Becu) como AI Builder; o hubbia é o projeto em destaque.
- X (@aizenllm): construir em público, vídeo do prédio; responder mais do que postar.
- Reddit: post só texto (vídeo no perfil/X); r/AI_Agents usa o tópico semanal para link. Próximos: r/SideProject, r/brdev, r/ClaudeCode, r/LangChain, r/vibecoding, r/habbo.
- LinkedIn: história do projeto e atualizações.

## Feedback da primeira rodada (Reddit, 01/12/2026)
- Cartão de confirmação deve ser montado do payload, não da frase do LLM.
- Descrição de transação é caminho de prompt injection: só campos estruturados entre agentes.
- Orçamento por agente, além do global (pedido por duas pessoas).
- Correção de comunicação: quem fala com quem é determinístico, mas o TEXTO da conversa entre agentes é uma chamada de LLM. O Norte só LÊ o GitHub.

## Como medir
Uma métrica: a pessoa ainda usa a Pauta depois de 2 semanas? Primeiro testador: o chefe, na VPS. Depois, 3 a 5 pessoas da lista de espera.

## Próximos passos
1. Mudanças de código desta rodada (payload, campos estruturados, orçamento por agente).
2. Comprar o domínio.
3. Deploy do hubbia do chefe na VPS e 2 semanas de uso.
4. Divulgar o formulário e chamar 3 a 5 testadores.
5. Avaliar o uso e as respostas de preço; só então discutir cobrança.
