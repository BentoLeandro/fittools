# Relatórios Lighthouse (Task 9.5)

Auditoria das 9 páginas públicas e da `/perfil` (logada), em **mobile**, com Lighthouse **13.5.0** e Microsoft Edge, rede 4G lenta simulada, **3 execuções por página** (vale a **mediana**: execuções isoladas variam muito, por exemplo 70 ou 78 em páginas que normalmente dão 95). Cada página tem um resumo em JSON nesta pasta (`<pagina>.json`) com as notas, as métricas, as 3 execuções e as auditorias que perderam pontos.

## Resultados

| Página | Performance (3 execuções) | Mediana | Acessib. | Best Pract. (sem o script do antivírus) | SEO | TBT | CLS | FCP | JS |
|---|---|---|---|---|---|---|---|---|---|
| `/` | 92 / 91 / 93 | **92** | 100 | 81 (100) | 100 | 270 ms | 0 | 1960 ms | 122 KB |
| `/calculadora-de-imc` | 95 / 95 / 95 | **95** | 100 | 81 (100) | 100 | 72 ms | 0 | 2243 ms | 110 KB |
| `/calculadora-de-calorias` | 95 / 78 / 95 | **95** | 100 | 81 (100) | 100 | 99 ms | 0 | 2263 ms | 111 KB |
| `/calculadora-de-proteina` | 81 / 95 / 93 | **93** | 100 | 81 (100) | 100 | 174 ms | 0 | 2275 ms | 111 KB |
| `/calculadora-de-gordura-corporal` | 95 / 95 / 70 | **95** | 100 | 81 (100) | 100 | 95 ms | 0 | 2251 ms | 111 KB |
| `/calculadora-de-1rm` | 95 / 96 / 96 | **96** | 100 | 81 (100) | 100 | 98 ms | 0 | 2105 ms | 108 KB |
| `/calculadora-de-frequencia-cardiaca` | 92 / 94 / 96 | **94** | 100 | 81 (100) | 100 | 119 ms | 0 | 2258 ms | 111 KB |
| `/calculadora-de-agua` | 94 / 95 / 94 | **94** | 100 | 81 (100) | 100 | 129 ms | 0 | 2251 ms | 111 KB |
| `/calculadora-de-pace` | 95 / 95 / 96 | **95** | 100 | 81 (100) | 100 | 143 ms | 0 | 2106 ms | 108 KB |
| `/perfil` | 89 / 99 / 91 | **91** | 100 | 81 (100) | 63 | 364 ms | 0.001 | 1384 ms | 0 KB |

## Metas da Task 9.5

| Critério | Resultado |
|---|---|
| Performance ≥ 85 (mobile) em todas | **Atendido**: medianas de 91 a 96 nas 10 páginas |
| SEO ≥ 95 nas páginas públicas | **Atendido**: 100 nas 9 páginas públicas |
| Acessibilidade ≥ 90 em todas | **Atendido**: 100 nas 10 páginas |
| Best Practices ≥ 90 em todas | **Não atingido na medição desta máquina (81)**; a causa é o script do antivírus (veja a ressalva 1) e a nota recalculada sem ele é 100. A confirmação só virá da medição em produção |

## Ressalvas (leia antes de citar estes números)

1. **Best Practices 81 vem do antivírus desta máquina, não do site.** O Kaspersky injeta o script `http://gc.kis.v2.scr.kaspersky-labs.com/.../main.js` em todas as páginas, e essa é a **única** requisição insegura registrada (`is-on-https` é a única auditoria que perde pontos). Tentei medir por HTTPS local para eliminar a injeção, mas o Lighthouse recusa o certificado autoassinado; por isso a coluna entre parênteses é a **nota recalculada** pelos mesmos pesos do Lighthouse sem essa auditoria, e não uma medição direta. A confirmação real é a medição em produção, com HTTPS do Caddy (Task 11.6).
2. **SEO 63 na `/perfil` é proposital**: a página é privada e tem `noindex` (a meta de SEO vale só para páginas públicas).
3. **O antivírus também descomprime o HTML** (o Lighthouse vê ~45 KB em vez de ~11 KB). As notas locais são, se algo, pessimistas.
4. **FCP e LCP de 2,0 a 2,4 s** ficam acima de 1,5 s do Requisito 2.6 na simulação de rede lenta; o servidor local não tem HTTP/2 nem CDN. Esse requisito só pode ser verificado de verdade depois do deploy (Task 11.6).
5. **São notas de laboratório** (uma máquina, rede simulada), não de visitantes reais.

## Correção feita durante a auditoria

A primeira medição da `/perfil` deu Performance **75** (execuções 50 / 75 / 75), por causa de um **CLS de 0,498**: a página trocava um cartão pequeno de "Carregando…" pelos dois cartões do formulário, e tudo abaixo (inclusive o rodapé) dava um salto. O estado de carregamento virou um **esqueleto com a mesma estrutura e medidas** do conteúdo final. Depois do esqueleto, medido no navegador com a resposta atrasada em 2,5 s, o rodapé muda de lugar só 2 a 4 px (390 e 1280 px de largura); o CLS caiu para **0.001** e a Performance foi para **91**. As páginas públicas já estavam acima da meta e não precisaram de correção.

## Como refazer

A auditoria da `/perfil` precisa de uma sessão: o executor abre um Edge, grava o token em `localStorage` e anexa o Lighthouse a ele sem apagar o armazenamento.

```
# páginas públicas (servidor estático do build em http://127.0.0.1:4173)
node run-audit.cjs <pasta-de-saida> public "/,/calculadora-de-imc,..." 3

# página privada (precisa de um token válido e do backend no ar)
node run-audit.cjs <pasta-de-saida> perfil "/perfil" 3 <token>
```

Pré-requisitos: Lighthouse **13.5.0** instalado (`npm install lighthouse@13.5.0 --save-exact` em uma pasta fora do projeto; caminho em `LIGHTHOUSE_CLI`), Microsoft Edge, e as variáveis `AUDIT_BASE` (padrão `http://127.0.0.1:4173`) e `TEMP`. O servidor deve comprimir com gzip e dar cache longo para `/_nuxt/`, como o Caddy fará em produção. Em produção, rode com `AUDIT_BASE=https://<dominio>`.
