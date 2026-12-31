# Bot de restaurante

Bot de atendimento que tira dúvidas, monta o pedido e fecha a conta pelo chat. Feito em JavaScript puro, sem dependências.

![Conversa com o bot ao lado da comanda do pedido](demonstracao.png)

O cliente escreve do jeito dele (`2 x-burguer e uma coca`) e o bot entende quantidades em número ou por extenso, com ou sem acento.

## O que ele faz

- Mostra cardápio, preços e horário de funcionamento
- Adiciona, remove e troca itens na mesma frase (`tira 2 coca e coloca 1 suco`), com limite de 20 unidades por item
- Entende negação: `não quero mais a coca` tira o item, `não confirmo` não fecha o pedido
- Fecha o pedido com entrega (cobra taxa e pede endereço) ou retirada
- Não fecha pedido fora do horário, mas guarda os itens

## Como rodar

Precisa do Node.js 20 ou mais novo.

```bash
npm start   # conversa pelo terminal
npm test    # roda os testes
```

Para abrir a página, use um servidor local, por exemplo `npx serve`, e acesse o endereço que aparecer.

## Como funciona

| Arquivo | Função |
| --- | --- |
| `src/bot.js` | Regras da conversa. Recebe a sessão e a mensagem, devolve a nova sessão e a resposta |
| `src/texto.js` | Limpa o texto e encontra itens e quantidades |
| `src/restaurante.js` | Cardápio, preços, taxa e horários |
| `src/pagina.js` | Página de demonstração |
| `src/terminal.js` | Versão para o terminal |

As regras ficam separadas da tela. Por isso os testes rodam sem navegador, e o mesmo código pode ser ligado a outro canal de mensagens.

Os preços são guardados em centavos para não ter erro de arredondamento.

## Limites

- É uma demonstração: não está ligado ao WhatsApp e não recebe pagamento.
- O pedido fica só na memória e some ao recarregar a página.
- Não anota observações, como "sem cebola". Ele avisa quando isso acontece.
- O restaurante e os preços são fictícios.

## De onde veio a ideia

Já fiz um bot de WhatsApp em JavaScript para um restaurante. Este projeto é uma versão nova, para portfólio, e não usa o código nem os dados do cliente.
