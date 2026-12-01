const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const SHOTS = '/tmp/manual/shots';
const OUT = '/tmp/manual';
const ZAP = '(81) 9 9123-4567';

const img = (name) => {
  const b64 = fs.readFileSync(path.join(SHOTS, name + '.png')).toString('base64');
  return `data:image/png;base64,${b64}`;
};

// seção: título, imagem, lista de explicações
function sec(n, titulo, imgName, itens, nota) {
  return `<section class="pg">
    <h2><span class="num">${n}</span> ${titulo}</h2>
    ${nota ? `<p class="nota">${nota}</p>` : ''}
    <div class="shot"><img src="${img(imgName)}"></div>
    <ul>${itens.map(i => `<li>${i}</li>`).join('')}</ul>
  </section>`;
}

const CSS = `
  *{box-sizing:border-box}
  body{font-family:'Segoe UI',Arial,sans-serif;color:#1e293b;margin:0}
  .capa{height:1000px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;background:linear-gradient(160deg,#0d9488,#0f766e);color:#fff;page-break-after:always}
  .capa .logo{width:90px;height:90px;border-radius:22px;background:rgba(255,255,255,.15);display:flex;align-items:center;justify-content:center;font-size:44px;margin-bottom:20px}
  .capa h1{font-size:46px;margin:0}
  .capa h1 b{font-weight:800}
  .capa .tipo{font-size:22px;margin-top:8px;opacity:.95}
  .capa .sub{margin-top:28px;font-size:15px;opacity:.9;line-height:1.7}
  .pg{padding:26px 34px;page-break-inside:avoid}
  h2{font-size:19px;color:#0f766e;border-bottom:2px solid #99f6e4;padding-bottom:6px;margin:0 0 10px}
  h2 .num{display:inline-flex;width:26px;height:26px;background:#0d9488;color:#fff;border-radius:7px;align-items:center;justify-content:center;font-size:14px;margin-right:8px;vertical-align:middle}
  .nota{background:#f0fdfa;border-left:4px solid #0d9488;padding:8px 12px;font-size:12.5px;color:#334155;margin:0 0 12px;border-radius:0 6px 6px 0}
  .shot{border:1px solid #cbd5e1;border-radius:10px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,.08)}
  .shot img{width:100%;display:block}
  ul{margin:12px 0 0;padding-left:18px}
  li{font-size:13px;line-height:1.65;margin-bottom:5px}
  li b{color:#0f172a}
  .intro{padding:30px 34px}
  .intro p{font-size:13.5px;line-height:1.7}
  .box{background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px 18px;margin:14px 0}
  .foot{text-align:center;color:#64748b;font-size:12px;padding:24px;border-top:1px solid #e2e8f0;margin-top:10px}
`;

function capa(tipo) {
  return `<div class="capa">
    <div class="logo">🏥</div>
    <h1>Acompanha<b>HMP</b></h1>
    <div class="tipo">Manual ${tipo}</div>
    <div class="sub">Sistema de Visitantes e Acompanhantes<br>Hospital Memorial de Pernambuco<br><br>Sistema desenvolvido por<br><b>Esdras Peres Neves de Andrade</b></div>
  </div>`;
}

const foot = `<div class="foot">AcompanhaHMP — Sistema desenvolvido por Esdras Peres Neves de Andrade · Suporte/chave de ativação: WhatsApp ${ZAP}</div>`;

// ---------------- MANUAL DO ADMINISTRADOR ----------------
const admin = capa('do Administrador') + `
<div class="intro">
  <h2 style="border:0">Sobre este manual</h2>
  <p>O <b>AcompanhaHMP</b> controla visitantes e acompanhantes do hospital. Os pacientes e leitos vêm do sistema <b>MV</b> (pela sincronização) e os acompanhantes vêm da <b>Portaria do MV</b>. O sistema roda no computador servidor do hospital, sem internet para o dia a dia.</p>
  <div class="box"><b>Como o sistema inicia</b><br>Dê dois cliques em <b>AcompanhaHMP.vbs</b> — o sistema abre no navegador sem janela preta. Para iniciar junto com o Windows, use <b>Iniciar com o Windows.vbs</b>. Para parar, use <b>Parar AcompanhaHMP.vbs</b>.</div>
  <div class="box"><b>Primeiro acesso</b><br>A primeira conta criada vira o <b>administrador</b> (você). As demais ficam aguardando sua aprovação na tela Usuários.</div>
</div>` +
sec(1, 'Ativação do sistema (licença)', '00-ativacao', [
  'O sistema é preso a este computador. Ao instalar, aparece esta tela com o <b>ID do computador</b>.',
  'Envie esse ID ao desenvolvedor pelo <b>WhatsApp</b> mostrado na tela e receba a <b>chave de ativação</b>.',
  'Cole a chave no campo e clique em <b>Ativar sistema</b>. Pronto, não pede mais.',
  'Se a pasta for copiada para outro computador, o ID muda e será preciso uma nova chave (segurança).',
], 'Tela que aparece só enquanto o computador não está ativado.') +
sec(2, 'Entrar e criar conta', '01-login', [
  '<b>Entrar:</b> digite usuário e senha.',
  '<b>Criar conta:</b> a pessoa se cadastra (nome, função, usuário e senha) e fica aguardando sua aprovação.',
  'As senhas são guardadas de forma protegida (criptografadas).',
]) +
sec(3, 'Tela inicial (Início)', 'admin-10-home', [
  'Menu no topo com todas as telas que você pode abrir.',
  'Cada <b>enfermaria tem uma cor</b>; os pacientes aparecem agrupados por enfermaria e leito.',
  'A faixa amarela mostra <b>trocas de acompanhante</b> aguardando ciência.',
  'A busca e os botões coloridos filtram por paciente, leito ou enfermaria.',
  'No canto superior direito: notificações (sino) e o botão <b>Sair</b>.',
]) +
sec(4, 'Pacientes', 'admin-20-pacientes', [
  'Lista os pacientes internados, que <b>vêm do MV</b> pela sincronização.',
  'A <b>alta é dada pelo MV</b> — o sistema não dá alta nem reinterna.',
  'Aqui você completa dados como telefone e <b>cuidados paliativos</b> (sem limite de visitas).',
  'Excluir paciente é exclusivo do administrador.',
]) +
sec(5, 'Acompanhamento', 'admin-30-acompanhamento', [
  'Mostra <b>apenas os pacientes com troca de acompanhante autorizada</b> pelo Serviço Social.',
  'Atualiza sozinho a cada minuto e conta só os internados (quem recebe alta no MV sai da lista).',
  'O <b>motivo da autorização não aparece aqui</b> — fica guardado na tela de Autorizações.',
]) +
sec(6, 'Autorizações de Troca', 'admin-31-autorizacoes', [
  'O Serviço Social autoriza a troca de acompanhante por <b>enfermaria inteira</b>, por <b>leito</b> ou por <b>paciente</b>.',
  'Cada autorização mostra a situação atual (quantos internados, leito ocupado/vazio).',
  '<b>Motivo</b>, editar o motivo e <b>revogar</b> ficam registrados com quem fez e quando (comprovação).',
]) +
sec(7, 'Nova autorização', 'admin-32-nova-autorizacao', [
  'Escolha o tipo (enfermaria, leitos ou paciente) e marque os itens.',
  'O <b>motivo é obrigatório</b> — é a forma de registrar e provar por que foi autorizado.',
  'O motivo só é visível para o Serviço Social; os demais veem apenas que está autorizado.',
]) +
sec(8, 'Acompanhantes e Gerenciar Acompanhantes', 'admin-35-acompanhantes', [
  'Mostra o acompanhante de cada leito, com etiqueta para impressão.',
  'Quando os acompanhantes vêm da Portaria do MV, a entrada/troca/saída são feitas lá e o sistema apenas mostra.',
  'A assistente social pode <b>corrigir dados</b> do acompanhante quando vierem incompletos.',
]) +
sec(9, 'Termo do Acompanhante', 'admin-40-termo', [
  'Preenche o termo: paciente, dados do acompanhante (com <b>tipo de documento</b> — CPF, RG, CNH), motivo e assinatura na tela.',
  'O termo é assinado pela <b>assistente social logada</b> (nome, CRESS e assinatura cadastrada).',
  'Clicando no cartão de um paciente na tela inicial, o termo já abre com o paciente selecionado.',
]) +
sec(10, 'Termos Salvos', 'admin-41-termos-salvos', [
  'Lista os termos já assinados. Termo finalizado <b>não pode ser alterado</b>.',
  'Botão <b>Baixar PDF</b>: salva o documento exatamente como foi emitido.',
  'O arquivo sai com o nome: <b>ATENDIMENTO_LEITO_NOME_TERMO_DE_ACOMPANHANTE.pdf</b>.',
]) +
sec(11, 'Dashboard', 'admin-50-dashboard', [
  'Visão geral: pacientes internados, com acompanhante e gráficos por período e por unidade.',
]) +
sec(12, 'Relatórios', 'admin-51-relatorios', [
  'Relatórios de visitas, acompanhantes e termos por período.',
  'Pode <b>imprimir</b> ou <b>exportar para Excel (CSV)</b>.',
]) +
sec(13, 'Notificações', 'admin-55-notificacoes', [
  'Alertas do sistema: troca de acompanhante, visita prolongada, alta com acompanhante ainda registrado.',
  '<b>Verificar alertas</b> procura novas situações; dá para marcar como lida e excluir.',
]) +
sec(14, 'Sincronização', 'admin-60-sincronizacao', [
  'Histórico das sincronizações com o MV. Botão <b>Sincronizar agora</b> busca os pacientes na hora.',
  '<b>Enfermarias ativas</b>: marque quais enfermarias o sistema usa; as desmarcadas ficam ocultas (não é alta).',
  '<b>Remover duplicados</b> limpa pacientes repetidos pelo mesmo atendimento.',
]) +
sec(15, 'Usuários (aprovação e permissões)', 'admin-70-usuarios', [
  'Aprovar ou recusar cadastros, trocar perfil, redefinir senha, desativar/excluir.',
  'Enviar a <b>imagem PNG da assinatura com carimbo</b> de cada assistente social (sai nos termos).',
  '<b>Telas que o usuário pode acessar</b>: marque no checklist quais telas cada pessoa vê. As não marcadas somem do menu e ficam bloqueadas.',
  '<b>Backup dos dados</b>: botão "Fazer backup agora" guarda uma cópia do banco e das assinaturas.',
]) +
`<section class="pg"><h2><span class="num">16</span> Backup e segurança</h2>
  <ul>
    <li>Faça backup com frequência pelo botão na tela Usuários, ou copiando as pastas <b>data</b> e <b>uploads</b>.</li>
    <li><b>Restaurar:</b> feche o sistema e copie as pastas <b>data</b> e <b>uploads</b> de dentro do backup para a pasta do sistema.</li>
    <li>As senhas são criptografadas e as permissões são verificadas também no servidor.</li>
    <li>Rode o sistema apenas na <b>rede interna</b> do hospital.</li>
  </ul></section>` + foot;

// ---------------- MANUAL DOS DEMAIS USUÁRIOS ----------------
const user = capa('do Usuário') + `
<div class="intro">
  <h2 style="border:0">Bem-vindo(a)</h2>
  <p>Este manual é para os usuários do dia a dia (portaria, enfermagem e serviço social). As telas que você vê dependem da liberação feita pelo administrador.</p>
  <div class="box"><b>Como entrar</b><br>Abra o sistema no navegador, clique em <b>Criar conta</b> e preencha seus dados. Aguarde o administrador aprovar. Depois é só entrar com usuário e senha.</div>
</div>` +
sec(1, 'Entrar e criar conta', '01-login', [
  '<b>Criar conta:</b> informe nome, função, usuário e senha e aguarde a aprovação do administrador.',
  '<b>Entrar:</b> depois de aprovado, use seu usuário e senha.',
  'Se esquecer a senha, peça ao administrador para redefinir.',
]) +
sec(2, 'Tela inicial', 'user-10-home', [
  'Mostra os pacientes internados, agrupados por enfermaria (cada uma com sua cor).',
  'Use a busca para encontrar por paciente, leito ou acompanhante.',
  'A faixa amarela indica <b>trocas de acompanhante</b> recentes; confirme com <b>Ciente</b>.',
  'O menu no topo mostra só as telas liberadas para você. Botão <b>Sair</b> no canto.',
]) +
sec(3, 'Pacientes', 'user-20-pacientes', [
  'Lista os pacientes internados (vindos do MV).',
  'A alta vem do MV; o sistema não dá alta.',
]) +
sec(4, 'Acompanhamento', 'user-30-acompanhamento', [
  'Mostra os pacientes que têm <b>troca de acompanhante autorizada</b>.',
  'Serve de consulta rápida na portaria. O motivo da autorização não aparece aqui.',
]) +
sec(5, 'Acompanhantes', 'user-35-acompanhantes', [
  'Mostra o acompanhante de cada leito e permite imprimir a <b>etiqueta</b>.',
  'Quando os dados vêm da Portaria do MV, a entrada e a saída são feitas lá.',
]) +
sec(6, 'Notificações', 'user-55-notificacoes', [
  'Avisos importantes: trocas de acompanhante, visitas prolongadas e outros alertas.',
  'Clique no sino na tela inicial para abrir.',
]) +
`<section class="pg"><h2><span class="num">7</span> Dúvidas</h2>
  <ul>
    <li>Se uma tela não aparecer para você, o administrador ainda não liberou — fale com ele.</li>
    <li>Problemas no sistema: avise o administrador do hospital.</li>
  </ul></section>` + foot;

(async () => {
  const b = await chromium.launch();
  for (const [nome, html] of [['AcompanhaHMP-Manual-Administrador', admin], ['AcompanhaHMP-Manual-Usuario', user]]) {
    const page = await b.newPage();
    await page.setContent(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>${CSS}</style></head><body>${html}</body></html>`, { waitUntil: 'networkidle' });
    await page.pdf({ path: path.join(OUT, nome + '.pdf'), format: 'A4', printBackground: true, margin: { top: '0', bottom: '0', left: '0', right: '0' } });
    await page.close();
    console.log('gerado:', nome + '.pdf');
  }
  await b.close();
})();
