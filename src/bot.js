// O cérebro do bot. Não sabe nada de tela, terminal ou WhatsApp:
// recebe a sessão atual e um texto, devolve a nova sessão e a resposta.
// Por isso dá para testar tudo sem abrir navegador e ligar em qualquer canal.

import { cardapio, restaurante } from './restaurante.js';
import { formatarPreco, lerItens, normalizar } from './texto.js';

const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const MAXIMO_POR_ITEM = 20;

export function criarSessao() {
  return { etapa: 'conversa', itens: {}, entrega: null, endereco: null };
}

export function calcularTotal(sessao) {
  const produtos = cardapio.reduce((soma, item) => soma + item.preco * (sessao.itens[item.id] ?? 0), 0);
  const taxa = sessao.entrega ? restaurante.taxaEntrega : 0;
  return { produtos, taxa, total: produtos + taxa };
}

export function estaAberto(agora = new Date()) {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: restaurante.fusoHorario,
    weekday: 'short',
    hour: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(agora);
  const valor = (tipo) => partes.find((parte) => parte.type === tipo).value;
  const dia = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(valor('weekday'));
  const hora = Number(valor('hour'));
  const horario = restaurante.horarios[dia];
  return horario !== null && hora >= horario.abre && hora < horario.fecha;
}

export function responder(sessao, mensagem, agora = new Date()) {
  const texto = normalizar(mensagem);
  if (!texto) return { sessao, resposta: 'Não recebi nenhum texto. Pode escrever de novo?' };

  // Cancelar funciona em qualquer etapa.
  if (/\b(cancelar|cancela)\b/.test(texto)) {
    return { sessao: criarSessao(), resposta: 'Pedido cancelado. Quando quiser, é só mandar "cardápio".' };
  }

  switch (sessao.etapa) {
    case 'tipoEntrega':
      return escolherEntrega(sessao, texto);
    case 'endereco':
      return receberEndereco(sessao, mensagem);
    case 'confirmacao':
      return confirmar(sessao, texto);
    default:
      return conversar(sessao, texto, agora);
  }
}

function conversar(sessao, texto, agora) {
  if (/\b(remover|remove|tirar|tira)\b/.test(texto)) return removerItens(sessao, texto);
  if (/\b(finalizar|fechar (o )?pedido|fechar (a )?conta|pagar)\b/.test(texto)) return iniciarFechamento(sessao, agora);
  if (/\b(horario|horarios|hora|horas|aberto|abre|abrem|fecha|fecham)\b/.test(texto)) {
    return { sessao, resposta: textoHorarios(agora) };
  }

  const { itens, naoEncontrados } = lerItens(texto, cardapio);
  const perguntouPreco = /\b(quanto|preco|precos|valor|custa)\b/.test(texto);

  if (itens.length > 0 && perguntouPreco) {
    const linhas = itens.map(({ item }) => `${item.nome}: ${formatarPreco(item.preco)}`);
    return { sessao, resposta: linhas.join('\n') };
  }
  if (itens.length > 0) return adicionarItens(sessao, itens, naoEncontrados);

  if (perguntouPreco || /\b(cardapio|menu|opcoes)\b/.test(texto)) return { sessao, resposta: textoCardapio() };
  if (/\b(entrega|entregam|delivery|taxa)\b/.test(texto)) {
    return { sessao, resposta: `Entregamos sim! A taxa é ${formatarPreco(restaurante.taxaEntrega)}. Retirar no balcão é grátis.` };
  }
  if (/\b(carrinho|meu pedido|conta|total)\b/.test(texto)) return { sessao, resposta: textoPedido(sessao) };
  if (/\b(oi|ola|bom dia|boa tarde|boa noite|ajuda|opa)\b/.test(texto)) return { sessao, resposta: textoBoasVindas() };
  if (/\b(obrigado|obrigada|valeu)\b/.test(texto)) return { sessao, resposta: 'Eu que agradeço!' };

  return {
    sessao,
    resposta: 'Não entendi. Você pode pedir assim: "2 x-burguer e 1 coca". Ou mande "cardápio", "horário" ou "meu pedido".',
  };
}

function adicionarItens(sessao, itens, naoEncontrados) {
  const novos = { ...sessao.itens };
  const avisos = [];

  for (const { item, quantidade } of itens) {
    const total = (novos[item.id] ?? 0) + quantidade;
    if (quantidade < 1) {
      avisos.push(`A quantidade de ${item.nome} precisa ser 1 ou mais.`);
    } else if (total > MAXIMO_POR_ITEM) {
      avisos.push(`O máximo é ${MAXIMO_POR_ITEM} unidades de ${item.nome} por pedido.`);
    } else {
      novos[item.id] = total;
    }
  }
  for (const nome of naoEncontrados) avisos.push(`Não achei "${nome}" no cardápio.`);

  const novaSessao = { ...sessao, itens: novos };
  const partes = [...avisos, textoPedido(novaSessao)];
  if (Object.keys(novos).length > 0) partes.push('Quer mais alguma coisa? Se não, mande "finalizar".');
  return { sessao: novaSessao, resposta: partes.join('\n\n') };
}

function removerItens(sessao, texto) {
  const { itens } = lerItens(texto.replace(/\b(remover|remove|tirar|tira)\b/g, ' '), cardapio);
  const noPedido = itens.filter(({ item }) => sessao.itens[item.id]);
  if (noPedido.length === 0) return { sessao, resposta: 'Esse item não está no seu pedido.' };

  const novos = { ...sessao.itens };
  for (const { item, quantidade } of noPedido) {
    const restante = novos[item.id] - Math.max(quantidade, 1);
    if (restante > 0) novos[item.id] = restante;
    else delete novos[item.id];
  }
  const novaSessao = { ...sessao, itens: novos };
  return { sessao: novaSessao, resposta: `Removido.\n\n${textoPedido(novaSessao)}` };
}

function iniciarFechamento(sessao, agora) {
  if (Object.keys(sessao.itens).length === 0) {
    return { sessao, resposta: 'Seu pedido está vazio. Mande "cardápio" para ver as opções.' };
  }
  if (!estaAberto(agora)) {
    return { sessao, resposta: `Estamos fechados agora, mas guardei seu pedido.\n\n${textoHorarios(agora)}` };
  }
  return { sessao: { ...sessao, etapa: 'tipoEntrega' }, resposta: 'Vai ser entrega ou retirada?' };
}

function escolherEntrega(sessao, texto) {
  if (/\b(retirada|retirar|retiro|balcao|buscar)\b/.test(texto)) {
    const nova = { ...sessao, etapa: 'confirmacao', entrega: false, endereco: null };
    return { sessao: nova, resposta: textoConfirmacao(nova) };
  }
  if (/\b(entrega|entregar|delivery)\b/.test(texto)) {
    return { sessao: { ...sessao, etapa: 'endereco', entrega: true }, resposta: 'Qual é o endereço? Mande rua, número e bairro.' };
  }
  return { sessao, resposta: 'Responda "entrega" ou "retirada", por favor.' };
}

function receberEndereco(sessao, mensagem) {
  const endereco = mensagem.trim();
  if (endereco.length < 8 || !/\d/.test(endereco)) {
    return { sessao, resposta: 'Preciso do endereço com o número. Exemplo: Rua das Flores, 120, Centro.' };
  }
  const nova = { ...sessao, etapa: 'confirmacao', endereco };
  return { sessao: nova, resposta: textoConfirmacao(nova) };
}

function confirmar(sessao, texto) {
  if (/\b(sim|confirmo|confirmar|isso|ok)\b/.test(texto)) {
    const { total } = calcularTotal(sessao);
    const aviso = sessao.entrega ? 'Saindo para entrega em cerca de 50 minutos.' : 'Pode retirar em cerca de 25 minutos.';
    return { sessao: criarSessao(), resposta: `Pedido confirmado! Total: ${formatarPreco(total)}.\n${aviso}` };
  }
  if (/\b(nao|mudar|alterar|voltar)\b/.test(texto)) {
    return {
      sessao: { ...sessao, etapa: 'conversa', entrega: null, endereco: null },
      resposta: 'Sem problema. O que você quer mudar? Pode pedir mais itens ou mandar "tirar 1 coca".',
    };
  }
  return { sessao, resposta: 'Posso confirmar? Responda "sim" ou "não".' };
}

function textoBoasVindas() {
  return `Oi! Aqui é o atendimento do ${restaurante.nome}.\nPosso mostrar o cardápio, dizer o horário e anotar seu pedido. O que vai ser?`;
}

function textoCardapio() {
  const linhas = cardapio.map((item) => `${item.nome}: ${formatarPreco(item.preco)}`);
  return `Nosso cardápio:\n${linhas.join('\n')}\n\nPara pedir, escreva por exemplo "2 x-salada e 1 suco".`;
}

function textoHorarios(agora) {
  const situacao = estaAberto(agora) ? 'Estamos abertos agora.' : 'Estamos fechados neste momento.';
  const linhas = restaurante.horarios.map((h, dia) => `${DIAS[dia]}: ${h ? `${h.abre}h às ${h.fecha === 24 ? '0' : h.fecha}h` : 'fechado'}`);
  return `${situacao}\n${linhas.join('\n')}`;
}

function textoPedido(sessao) {
  const linhas = cardapio
    .filter((item) => sessao.itens[item.id])
    .map((item) => `${sessao.itens[item.id]}x ${item.nome}: ${formatarPreco(item.preco * sessao.itens[item.id])}`);
  if (linhas.length === 0) return 'Seu pedido está vazio.';
  return `Seu pedido:\n${linhas.join('\n')}\nSubtotal: ${formatarPreco(calcularTotal(sessao).produtos)}`;
}

function textoConfirmacao(sessao) {
  const { taxa, total } = calcularTotal(sessao);
  const destino = sessao.entrega ? `Entrega em: ${sessao.endereco}\nTaxa: ${formatarPreco(taxa)}` : 'Retirada no balcão';
  return `${textoPedido(sessao)}\n${destino}\nTotal: ${formatarPreco(total)}\n\nPosso confirmar?`;
}
