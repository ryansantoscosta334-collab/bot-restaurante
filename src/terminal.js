// Conversa com o bot pelo terminal: npm start
import { createInterface } from 'node:readline/promises';
import { criarSessao, responder } from './bot.js';

const terminal = createInterface({ input: process.stdin, output: process.stdout });
let sessao = criarSessao();

console.log('Escreva "oi" para começar ou "sair" para encerrar.\n');
terminal.setPrompt('você> ');
terminal.prompt();

for await (const linha of terminal) {
  if (linha.trim().toLowerCase() === 'sair') break;
  const resultado = responder(sessao, linha);
  sessao = resultado.sessao;
  console.log(`\nbot> ${resultado.resposta}\n`);
  terminal.prompt();
}
terminal.close();
