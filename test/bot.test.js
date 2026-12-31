import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calcularTotal, criarSessao, estaAberto, responder } from '../src/bot.js';

// 30/12/2026 é uma quarta-feira. São Paulo está em UTC-3.
const ABERTO = new Date('2026-12-30T20:00:00-03:00');
const FECHADO = new Date('2026-12-30T10:00:00-03:00');
const SEGUNDA = new Date('2026-12-28T20:00:00-03:00');

function conversar(mensagens, agora = ABERTO) {
  let sessao = criarSessao();
  let resposta = '';
  for (const mensagem of mensagens) ({ sessao, resposta } = responder(sessao, mensagem, agora));
  return { sessao, resposta };
}

test('entende quantidades em número e por extenso', () => {
  const { sessao } = conversar(['quero 2 X-Búrguer e uma coca']);
  assert.deepEqual(sessao.itens, { 'x-burguer': 2, refri: 1 });
  assert.equal(calcularTotal(sessao).total, 2 * 1890 + 700);
});

test('soma itens pedidos em mensagens diferentes', () => {
  const { sessao } = conversar(['1 x-salada', 'mais 2 x-salada', 'batata']);
  assert.deepEqual(sessao.itens, { 'x-salada': 3, batata: 1 });
});

test('perguntar o preço não coloca o item no pedido', () => {
  const { sessao, resposta } = conversar(['quanto custa o x-bacon?']);
  assert.deepEqual(sessao.itens, {});
  assert.match(resposta, /24,90/);
});

test('avisa quando o item não existe, sem perder o resto', () => {
  const { sessao, resposta } = conversar(['1 pizza e 1 suco']);
  assert.deepEqual(sessao.itens, { suco: 1 });
  assert.match(resposta, /Não achei "pizza"/);
});

test('recusa quantidade zero e acima do limite', () => {
  assert.deepEqual(conversar(['0 x-burguer']).sessao.itens, {});
  assert.deepEqual(conversar(['21 x-burguer']).sessao.itens, {});
  assert.deepEqual(conversar(['20 x-burguer', '1 x-burguer']).sessao.itens, { 'x-burguer': 20 });
});

test('remove itens do pedido', () => {
  assert.deepEqual(conversar(['3 coca', 'tirar 1 coca']).sessao.itens, { refri: 2 });
  assert.deepEqual(conversar(['1 coca', 'tira a coca']).sessao.itens, {});
  assert.match(conversar(['1 coca', 'tirar batata']).resposta, /não está no seu pedido/);
});

test('fecha pedido com entrega e cobra a taxa', () => {
  const antes = conversar(['1 x-burguer', 'finalizar', 'entrega', 'Rua das Flores, 120, Centro']);
  assert.equal(antes.sessao.etapa, 'confirmacao');
  assert.equal(calcularTotal(antes.sessao).total, 1890 + 600);
  const depois = responder(antes.sessao, 'sim', ABERTO);
  assert.match(depois.resposta, /Pedido confirmado! Total: R\$ 24,90/);
  assert.deepEqual(depois.sessao, criarSessao());
});

test('retirada não tem taxa', () => {
  const { sessao } = conversar(['1 x-burguer', 'finalizar', 'vou retirar']);
  assert.equal(calcularTotal(sessao).total, 1890);
});

test('pede o endereço de novo quando falta o número', () => {
  const { sessao } = conversar(['1 suco', 'finalizar', 'entrega', 'Rua das Flores']);
  assert.equal(sessao.etapa, 'endereco');
});

test('responder "não" volta para a conversa sem apagar o pedido', () => {
  const { sessao } = conversar(['1 suco', 'finalizar', 'retirada', 'não']);
  assert.equal(sessao.etapa, 'conversa');
  assert.deepEqual(sessao.itens, { suco: 1 });
});

test('cancelar limpa tudo em qualquer etapa', () => {
  assert.deepEqual(conversar(['1 suco', 'finalizar', 'entrega', 'cancelar']).sessao, criarSessao());
});

test('não fecha pedido fora do horário, mas guarda os itens', () => {
  const { sessao, resposta } = conversar(['1 suco', 'finalizar'], FECHADO);
  assert.equal(sessao.etapa, 'conversa');
  assert.deepEqual(sessao.itens, { suco: 1 });
  assert.match(resposta, /fechados/);
});

test('calcula o horário no fuso de São Paulo', () => {
  assert.equal(estaAberto(ABERTO), true);
  assert.equal(estaAberto(FECHADO), false);
  assert.equal(estaAberto(SEGUNDA), false);
  assert.equal(estaAberto(new Date('2026-12-30T23:00:00-03:00')), false);
});

test('mensagem vazia ou sem sentido não quebra o bot', () => {
  for (const texto of ['', '   ', '???', 'asdfgh', '<script>']) {
    const { sessao, resposta } = conversar([texto]);
    assert.deepEqual(sessao, criarSessao());
    assert.ok(resposta.length > 0);
  }
});

// Conversas que derrubaram a primeira versão.
test('"não confirmo" não fecha o pedido', () => {
  for (const nao of ['não confirmo', 'não, está errado', 'ok, mas não quero mais']) {
    const { sessao, resposta } = conversar(['1 suco', 'finalizar', 'retirada', nao]);
    assert.doesNotMatch(resposta, /confirmado/, nao);
    assert.deepEqual(sessao.itens, { suco: 1 }, nao);
  }
});

test('endereço com a palavra "cancela" não apaga o pedido', () => {
  const { sessao } = conversar(['1 suco', 'finalizar', 'entrega', 'Rua Cancela, 45, Centro']);
  assert.equal(sessao.etapa, 'confirmacao');
  assert.equal(sessao.endereco, 'Rua Cancela, 45, Centro');
});

test('"não quero" tira o item e nunca coloca', () => {
  assert.deepEqual(conversar(['não quero coca']).sessao.itens, {});
  assert.deepEqual(conversar(['2 coca e 1 suco', 'não quero mais a coca']).sessao.itens, { suco: 1 });
  assert.deepEqual(conversar(['não quero coca, quero 1 suco']).sessao.itens, { suco: 1 });
});

test('"cancela o suco" tira só o suco; "cancelar pedido" tira tudo', () => {
  assert.deepEqual(conversar(['1 coca', '1 suco', 'cancela o suco']).sessao.itens, { refri: 1 });
  assert.deepEqual(conversar(['1 coca', 'quero cancelar o pedido']).sessao, criarSessao());
});

test('perguntar se tem não coloca no pedido', () => {
  const { sessao, resposta } = conversar(['tem guaraná?']);
  assert.deepEqual(sessao.itens, {});
  assert.match(resposta, /Temos sim/);
});

test('lê vários itens sem vírgula nem "e", e troca na mesma frase', () => {
  assert.deepEqual(conversar(['2 x-burguer 1 coca']).sessao.itens, { 'x-burguer': 2, refri: 1 });
  assert.deepEqual(conversar(['3 coca', 'tira 2 coca e coloca 1 suco']).sessao.itens, { refri: 1, suco: 1 });
  assert.deepEqual(conversar(['chego em 1 hora, 2 x-salada']).sessao.itens, { 'x-salada': 2 });
});

test('"sem batata" não vira batata, e o bot avisa que não anota', () => {
  const { sessao, resposta } = conversar(['x-burguer sem batata']);
  assert.deepEqual(sessao.itens, { 'x-burguer': 1 });
  assert.match(resposta, /Não consigo anotar "sem batata"/);
});

test('responde sobre entrega e pagamento', () => {
  assert.match(conversar(['quanto é a entrega?']).resposta, /6,00/);
  assert.match(conversar(['vocês aceitam pix?']).resposta, /Pix/);
});

test('na confirmação, responde pergunta, muda item e aceita endereço junto', () => {
  assert.match(conversar(['1 suco', 'finalizar', 'retirada', 'quanto deu?']).resposta, /Total: R\$ 9,90/);
  assert.deepEqual(conversar(['1 suco', 'finalizar', 'retirada', 'mais 1 coca', 'sim']).sessao, criarSessao());
  assert.match(conversar(['1 suco', 'finalizar', 'retirada', 'mais 1 coca']).resposta, /Total: R\$ 16,90/);
  assert.equal(conversar(['1 suco', 'finalizar', 'quero entrega na Rua A, 10']).sessao.endereco, 'Rua A, 10');
});
