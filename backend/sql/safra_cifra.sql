-- Safra lendo a Cifra (contrato: só SELECT; nada aqui escreve em tabela da Cifra). Desenho: docs/safra-desenho.md.

--QUERY: lancamentos_do_periodo
-- Os lançamentos de um intervalo de meses (o resolver pede os 3 meses completos antes do atual). O LIMIT é rede de
-- segurança: três meses de extrato pessoal ficam muito abaixo disso.
SELECT data, valor, tipo, COALESCE(descricao_normalizada, descricao_bruta) AS descricao
FROM transacoes
WHERE data >= %s AND data < %s
ORDER BY data
LIMIT 5000;
