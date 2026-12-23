# Identificação de Problemas em Placas

Acha o defeito de uma placa eletrônica comparando-a com uma placa boa. Roda no navegador, sem servidor e sem CDN.
Desenvolvedor: Marlon Soares Sigales (Laboratório de Instrumentação Agrícola, Engenharia Agrícola, CEng/UFPel).

**Usar:** https://marlonsigales.github.io/identificacaoDeProblemasEmPlacas/ (GitHub Pages) ou abra `index.html` do disco.

## Fluxo

1. **Início** — campo "Buscar problema", placas do banco e exemplo pronto.
2. **Placa e fotos** — frente e verso (cantos achados sozinhos, ajustáveis) e esquemático em imagem ou PDF.
3. **Nós** — acha resistores, capacitores, diodos e CIs, segue as trilhas dos dois lados e forma os nós. Correção à mão ou com IA.
4. **Alimentação e sinal** — onde entram a alimentação CC e o sinal (ex.: senoide de guitarra). Gera o netlist SPICE, simula e mostra a forma de onda em cada nó do caminho e a saída provável.
5. **Medições da placa boa** — por nó: valor, condição, tolerância, print do osciloscópio e onde estava a referência (outro nó ou ponto marcado na foto). Também aceita só a tensão contínua de referência do nó (ex.: +5V = 5 V).
6. **Buscar problema** — a IA lê o banco e pede as medições que separam as causas. Dá para seguir sem IA.
7. **Medir e comparar** — placa boa e placa em teste lado a lado, com o desvio de cada valor.
8. **Solução** — a IA compara valores e formas de onda e propõe o reparo. A causa confirmada entra nos próximos pedidos.
9. **Relatório** — imprimir ou salvar em PDF.
10. **Banco, nuvem e IA** — exportar/importar `.json`, nuvem MEGA da equipe e chave de API opcional.

## IA

Dois caminhos: copiar o pedido e colar a resposta de qualquer assistente (ChatGPT, Claude, Gemini) ou enviar direto com chave de API (Anthropic ou endereço compatível com OpenAI). A chave não vai para o banco, o arquivo exportado nem a nuvem.

## Limites do reconhecimento

- Mesmo nó: trilhas visualmente ligadas; troca de camada em via (descoberta, ou coberta quando os dois lados mostram sinal dela); jumper e resistor de 0 Ω; trilha que some embaixo de um componente e segue na mesma linha, desde que não cruze nenhum pad ou ilha.
- A foto não mostra camadas internas: confirme os nós com o teste de continuidade.
- O lado do pino 1 em CIs simétricos é suposto: confira na placa.
- Placas de máscara preta ou branca saem bem piores.
- Informe a largura da placa em mm: ela dá a escala da análise.

## Testes

`node tests/testes.js` — visão contra uma placa de gabarito conhecido, comparação, pedidos e respostas da IA, importação e simulação contra valores calculados.

## Arquivos

```
js/visao.js           reconhecimento na foto (sem dependências)
js/dados.js           modelo, comparação, banco IndexedDB
js/encapsulamentos.js footprints de transistores e CIs
js/pecas.js           pinagem e modelo SPICE das peças comuns
js/simulacao.js       netlist, simulação, caminho do sinal e saída provável
js/simular-ui.js      tela Alimentação e sinal
js/ia.js              pedidos, leitura das respostas, envio por API
js/mapa.js            foto com componentes e nós
js/nuvem.js           MEGA da equipe
js/placa-exemplo.js   placa sintética (exemplo e gabarito)
js/exemplo.js         medições do exemplo, por simulação do retificador
js/app.js             telas e fluxo
lib/simulador/        motor SPICE do Simulador de Circuitos do autor (MIT)
lib/                  JSZip, megajs, PDF.js
todoQA.txt            diretrizes, o que foi feito e QA
```

© 2026 Marlon Soares Sigales. Todos os direitos reservados (ver LICENSE).
