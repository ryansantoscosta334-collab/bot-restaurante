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
