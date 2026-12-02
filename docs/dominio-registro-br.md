# Domínio `hubbia.ia.br` (registro.br): o que não pode dar errado

> Cadastro feito em 01/12/2026, pessoa física, no registro.br (NIC.br). Este doc resume o contrato e a política de privacidade
> deles **no que vira tarefa ou risco para nós**. Fonte: https://registro.br/dominio/contrato/ e
> https://registro.br/politica-de-privacidade/ (versão de 26/11/2024). O contrato pode mudar com 15 dias de aviso por e-mail.
> Nenhum dado pessoal do titular entra neste arquivo: ele está no git.

## O que perde o domínio (e não tem aviso antes)

O registro.br pode cancelar **sem comunicação prévia** (cláusula décima, § 1º):

| Causa | Como evitar |
|---|---|
| **Não pagar a anuidade até o vencimento** | O boleto vai para o e-mail do **Contato de Cobrança**. Pôr o vencimento na agenda e manter esse e-mail lido. Dá para pagar mais de 1 ano de uma vez. |
| **Dado cadastral falso, de outra pessoa ou desatualizado** (nome, CPF, e-mail) | Trocou de e-mail ou de endereço: atualizar no registro.br na hora. |
| **Não mandar documento pedido no prazo** | Responder logo qualquer e-mail do registro.br pedindo documento. |
| Ordem judicial ou pedido do próprio titular | — |

Cancelado, o domínio volta para a fila de liberação e **qualquer pessoa pode registrar**. A 1ª anuidade nunca é devolvida.

## O que é público (whois)

Pessoa física: **nome, parte do CPF, país e os dados (inclusive e-mail) do contato titular e do contato técnico** ficam em
consulta pública. Consequências:

- O e-mail desses contatos vai receber spam e tentativa de golpe ("seu domínio vai expirar, pague aqui"). **Cobrança de
  verdade só vem do registro.br**; nunca pagar link de terceiro.
- Se não quiser o e-mail pessoal exposto, use um e-mail só para o domínio como contato.
- Se um dia virar empresa (CNPJ), também ficam públicos telefone e endereço físico.

## Os quatro contatos (cláusula terceira, III)

| Contato | Responde por | Hoje |
|---|---|---|
| Titular | dados do titular, novos domínios, troca dos outros contatos | o chefe |
| Administrativo | administração do domínio, DNS, troca dos contatos técnico e de cobrança | o chefe |
| Técnico | servidores DNS | conferir no painel |
| Cobrança | recebe os boletos da anuidade | conferir no painel; **é o mais importante de manter lido** |

A senha do registro.br é pessoal; perdeu ou vazou, avisar o registro.br na hora (cláusula quarta, XI). Ligar a verificação
em duas etapas no painel, se oferecida.

## Obrigações que viram tarefa técnica

- **DNS funcionando** (cláusula quarta, III). Duas opções: usar o DNS gratuito do próprio registro.br, ou apontar para os
  servidores DNS de outro provedor. Para o teste, o DNS do registro.br basta: criar o registro `A` curinga
  `*.hubbia.ia.br` (e um `A` para `hubbia.ia.br`) com o IP da VPS, como pede o `docs/deploy-vps.md`.
- **O conteúdo é responsabilidade do titular** (cláusula quarta, II e VI): tudo o que roda em `*.hubbia.ia.br`, incluindo
  as cópias dos testadores, responde no nome do titular. Mais um motivo para a senha por subdomínio no Traefik.
- **Não copiar nem revender dados do whois** do registro.br (cláusula quarta, X).

## Disputas

Briga pelo nome (alguém alegando marca, por exemplo) pode ir para o SACI-Adm, procedimento administrativo do registro.br,
que pode publicar a identificação do titular na decisão. Foro: São Paulo/SP.

## Não confundir

Este é o contrato **do domínio**. O hubbia vai coletar dado de pessoas (lista de espera, testadores), e isso pede uma
**política de privacidade própria do hubbia** (LGPD), a fazer antes de abrir para testadores: o que coletamos, para quê,
onde fica, quem acessa, como pedir para apagar.

## Checklist

- [ ] Pagar a 1ª anuidade e anotar o vencimento na agenda
- [ ] Conferir no painel quem são os contatos Técnico e de Cobrança, e se o e-mail de cobrança é lido
- [ ] Ativar a verificação em duas etapas, se disponível
- [ ] Configurar o DNS (registro `A` curinga para a VPS) quando a VPS estiver pronta
- [ ] Escrever a política de privacidade do hubbia antes do primeiro testador
