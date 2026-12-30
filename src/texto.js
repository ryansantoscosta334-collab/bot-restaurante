// Funções que entendem e formatam texto.

const NUMEROS = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };

// "  Olá, QUERO X-Búrguer! " -> "ola, quero x burguer"
export function normalizar(texto) {
  return String(texto)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9,+\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatarPreco(centavos) {
  return `R$ ${(centavos / 100).toFixed(2).replace('.', ',')}`;
}

// Separa "2 x burguer e uma coca" em partes e procura cada uma no cardápio.
export function lerItens(texto, cardapio) {
  const itens = [];
  const naoEncontrados = [];

  for (const parte of texto.split(/\s*[,+]\s*|\s+e\s+/)) {
    const item = cardapio.find((opcao) => opcao.apelidos.some((apelido) => contemPalavra(parte, apelido)));
    const quantidade = lerQuantidade(parte);
    if (item) {
      itens.push({ item, quantidade: quantidade ?? 1 });
    } else if (quantidade !== null) {
      // Tem número mas não é do cardápio: provavelmente a pessoa pediu algo que não existe.
      const nome = parte.replace(/^.*?\b(\d+|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)\b\s*/, '');
      if (nome) naoEncontrados.push(nome);
    }
  }
  return { itens, naoEncontrados };
}

function contemPalavra(texto, palavra) {
  return new RegExp(`\\b${palavra}s?\\b`).test(texto);
}

function lerQuantidade(parte) {
  const digitos = parte.match(/\b\d+\b/);
  if (digitos) return Number(digitos[0]);
  const palavra = parte.split(' ').find((p) => Object.hasOwn(NUMEROS, p));
  return palavra ? NUMEROS[palavra] : null;
}
