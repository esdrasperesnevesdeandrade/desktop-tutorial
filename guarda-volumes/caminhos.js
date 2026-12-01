// Onde ficam os arquivos do sistema, rodando pelo Node (npm start) ou como programa (.exe).
'use strict';

const path = require('node:path');
const fs = require('node:fs');

let sea = null;
try {
  sea = require('node:sea');
} catch {
  /* versão do Node sem suporte a executável único */
}

const ehPrograma = Boolean(sea && sea.isSea());

// Pasta do programa: ao lado do .exe, ou a pasta do código-fonte.
const PASTA = ehPrograma ? path.dirname(process.execPath) : __dirname;
const PASTA_DADOS = path.join(PASTA, 'dados');

// Lê um arquivo da interface (public/). No .exe eles vêm embutidos.
function lerPublico(relativo) {
  const nome = 'public/' + relativo.replace(/^\/+/, '');
  if (ehPrograma) {
    try {
      return Buffer.from(sea.getAsset(nome));
    } catch {
      return null;
    }
  }
  const arquivo = path.normalize(path.join(PASTA, nome));
  if (!arquivo.startsWith(path.join(PASTA, 'public') + path.sep)) return null;
  try {
    return fs.statSync(arquivo).isFile() ? fs.readFileSync(arquivo) : null;
  } catch {
    return null;
  }
}

module.exports = { ehPrograma, PASTA, PASTA_DADOS, lerPublico };
