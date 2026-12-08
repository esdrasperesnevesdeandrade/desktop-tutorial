import { formatDoc } from './docType';
import HMP_LOGO from '@/assets/logo-hmp.png?inline';
// Impressões ligadas a acompanhantes: etiqueta, termo, declaração e lista.
// Cada função abre uma janela com o documento pronto e chama a impressão do navegador
// (de lá dá para imprimir ou "Salvar como PDF").

export const HOSPITAL_NAME = 'HOSPITAL MEMORIAL DE PERNAMBUCO - HMP';

// Logo do hospital. Padrão: logo do HMP embutido no sistema (não depende de rede).
// O admin pode trocar em Usuários; o arquivo enviado é convertido em imagem embutida (data URL)
// para sair sempre na impressão e no PDF.
let HOSPITAL_LOGO = '';
export function setHospitalLogo(url) { HOSPITAL_LOGO = url || ''; }
export async function loadHospitalLogo(url) {
  if (!url) { HOSPITAL_LOGO = ''; return; }
  try {
    const res = await fetch(url, { credentials: 'same-origin' });
    if (!res.ok) throw new Error(String(res.status));
    const blob = await res.blob();
    HOSPITAL_LOGO = await new Promise((ok, fail) => {
      const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = fail; r.readAsDataURL(blob);
    });
  } catch {
    HOSPITAL_LOGO = ''; // usa o logo padrão do HMP
  }
}
const currentLogo = () => HOSPITAL_LOGO || HMP_LOGO;


// Cabeçalho do documento com logo + nome do hospital
function docHeader(subtitulo = 'Serviço Social') {
  const logo = currentLogo();
  return `<div class="hdr">
    <img class="logo" src="${logo}" />
    <div class="hdr-txt"><h1>${HOSPITAL_NAME}</h1><div class="sub">${subtitulo}</div></div>
  </div>`;
}

export const AUTHORIZATION_REASONS = [
  'Paciente idoso (60 anos ou mais) — Estatuto da Pessoa Idosa',
  'Paciente menor de 18 anos — Estatuto da Criança e do Adolescente',
  'Pessoa com deficiência — Lei Brasileira de Inclusão',
  'Gestante / parturiente',
  'Paciente em cuidados paliativos',
  'Paciente com dependência para atividades diárias',
  'Outro',
];

export const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Sempre no horário de Recife/Brasília, mesmo se o computador estiver em outro fuso
export const formatDateTime = (iso) => {
  if (!iso) return '-';
  const d = new Date(iso);
  if (isNaN(d)) return '-';
  return d.toLocaleString('pt-BR', { timeZone: 'America/Recife', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

export const formatDate = (iso) => {
  if (!iso) return '-';
  // Datas "puras" (AAAA-MM-DD) não têm fuso: mostra como estão
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso.split('-').reverse().join('/');
  const d = new Date(iso);
  if (isNaN(d)) return '-';
  return d.toLocaleDateString('pt-BR', { timeZone: 'America/Recife' });
};

// Assinatura (imagem com carimbo) gravada no documento no momento em que foi assinado
const abs = (url) => (url && url.startsWith('/') ? `${window.location.origin}${url}` : url);
const signerBlock = (doc) => {
  const img = doc.social_worker_signature_url;
  return `${img ? `<img src="${esc(abs(img))}" style="height:95px" />` : '<div style="height:70px"></div>'}
    <div class="line">${esc(doc.social_worker_name || '')}<br/>Assistente Social${doc.social_worker_cress ? ` — CRESS ${esc(doc.social_worker_cress)}` : ''}</div>`;
};

// Estilos dos documentos (reutilizados na impressão e na geração de PDF)
export const DOC_STYLES = `
  body{font-family:Arial,Helvetica,sans-serif;color:#000;margin:0;padding:0}
  .hdr{display:flex;align-items:center;gap:14px;justify-content:center;border-bottom:2px solid #0d9488;padding-bottom:10px;margin-bottom:14px}
  .hdr .logo{height:52px;width:auto;object-fit:contain}
  .hdr-txt{text-align:center}
  h1{font-size:14pt;text-align:center;margin:0}
  h2{font-size:12.5pt;text-align:center;margin:0 0 16px;text-decoration:underline}
  .sub{text-align:center;font-size:9pt;color:#334155;margin:2px 0 0}
  .box{border:1px solid #000;padding:10px 12px;margin-bottom:12px}
  .box-title{font-weight:bold;font-size:10pt;margin-bottom:6px;text-transform:uppercase}
  .row{display:flex;gap:16px;flex-wrap:wrap;font-size:10pt;margin:3px 0}
  .row b{font-weight:bold}
  p{font-size:10.5pt;line-height:1.55;text-align:justify}
  .sigs{display:flex;gap:40px;margin-top:40px}
  .sig{flex:1;text-align:center;font-size:9.5pt}
  .sig img{height:70px;max-width:100%;object-fit:contain;display:block;margin:0 auto}
  .sig .line{border-top:1px solid #000;padding-top:4px;margin-top:4px}
  table{width:100%;border-collapse:collapse;font-size:9pt}
  th,td{border:1px solid #000;padding:4px 6px;text-align:left}
  th{background:#eee}
  .foot{font-size:8pt;margin-top:24px;text-align:right}

  /* ===== Papel timbrado do termo ===== */
  .page{position:relative;min-height:1040px}
  .corner-tl{position:absolute;top:0;left:0;width:36px;height:64px;background:#1d9a6c;border-radius:0 4px 4px 0}
  .lh{display:flex;align-items:center;gap:16px;padding:4px 0 14px;margin-left:58px}
  .lh img{height:56px;width:auto;object-fit:contain}
  .lh .nome{font-size:16pt;font-weight:800;color:#0f3d6e;line-height:1.1}
  .lh .nome span{color:#0d9488}
  .dados{display:flex;border:1px solid #cfd8e3;background:#f4f7fb;border-radius:4px;margin:6px 0 16px;font-size:9.5pt}
  .dados .col{flex:1;padding:8px 14px}
  .dados .lin{display:flex;gap:6px;margin:3px 0}
  .dados .k{color:#64748b;min-width:78px}
  .dados .v{font-weight:bold;color:#0f172a}
  .secao-tit{font-size:9.5pt;font-weight:bold;color:#0f3d6e;letter-spacing:.3px;margin:4px 0 4px}
  .motivo{font-size:10.5pt;line-height:1.5;margin:0 0 14px}
  .termo-tit{text-align:center;font-size:12pt;font-weight:bold;margin:18px 0 12px}
  .decl{font-size:10pt;line-height:1.6;text-align:justify;margin:0 0 10px}
  ol.regras{font-size:9.5pt;line-height:1.5;margin:6px 0 12px;padding-left:20px}
  ol.regras li{margin-bottom:4px}
  .cidade{text-align:right;font-size:10pt;margin:18px 0 0}
  .rodape{border-top:1px solid #cfd8e3;margin-top:28px;padding-top:6px;font-size:7.5pt;color:#64748b;display:flex;justify-content:space-between}
`;

// Nome de arquivo padrão do termo: CODIGO_ATENDIMENTO_LEITO_NOME_PACIENTE_TERMO_DE_ACOMPANHANTE.pdf
export function termFileName(term) {
  const clean = (v) => String(v || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')        // tira acentos
    .replace(/[^A-Za-z0-9 ]/g, '').trim().replace(/\s+/g, '_').toUpperCase();
  const parts = [term.attendance_number || term.patient_code, term.room, term.patient_name].map(clean).filter(Boolean);
  return `${parts.join('_')}_TERMO_DE_ACOMPANHANTE.pdf`;
}

export function openPrint(title, body, extraCss = '') {
  const w = window.open('', '', 'width=900,height=1000');
  if (!w) {
    alert('Libere as janelas pop-up do navegador para imprimir.');
    return;
  }
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
    <style>${DOC_STYLES}
      @page{size:A4;margin:16mm}
      body{padding:0}
      ${extraCss}
    </style></head><body>${body}</body></html>`);
  w.document.close();
  w.focus();
  // Só imprime depois que todas as imagens (logo e assinaturas) carregarem
  const imgs = [...w.document.images];
  Promise.all(imgs.map(img => (img.complete ? null : new Promise(r => { img.onload = r; img.onerror = r; }))))
    .then(() => setTimeout(() => w.print(), 150));
}

// Etiqueta do acompanhante (padrão 100x15 mm, configurável pelas configurações de etiqueta)
export function printCompanionLabel(patient, cfg = {}) {
  const w = cfg.companion_width || 100;
  const h = cfg.companion_height || 15;
  const win = window.open('', '', 'width=500,height=200');
  if (!win) { alert('Libere as janelas pop-up do navegador para imprimir.'); return; }
  win.document.write(`<html><head><title>Etiqueta Acompanhante</title><style>
    @page{size:${w}mm ${h}mm;margin:0}
    body{font-family:Arial,sans-serif;margin:0;padding:0;width:${w}mm;height:${h}mm}
    .label{width:${w}mm;height:${h}mm;box-sizing:border-box;border:1px solid #000;display:flex;align-items:center;overflow:hidden}
    .left{border-right:1px solid #000;height:100%;padding:0 2mm;display:flex;flex-direction:column;justify-content:center;align-items:center;flex-shrink:0}
    .tag{font-size:5pt;font-weight:bold}
    .room{font-size:9pt;font-weight:bold}
    .content{flex:1;min-width:0;padding:0 2mm}
    .name{font-size:${cfg.companion_font_name || 8}pt;font-weight:bold;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .info{font-size:${cfg.companion_font_info || 6}pt;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .right{font-size:7pt;font-weight:900;padding:0 2mm;letter-spacing:0.3mm}
  </style></head><body>
    <div class="label">
      <div class="left"><span class="tag">LEITO</span><span class="room">${esc(patient.room)}</span></div>
      <div class="content">
        <div class="name">${esc(patient.companion_name)}</div>
        <div class="info">Paciente: ${esc(patient.name)} • ${esc(patient.unit)}</div>
      </div>
      <div class="right">ACOMPANHANTE</div>
    </div>
  </body></html>`);
  win.document.close();
  win.focus();
  setTimeout(() => { win.print(); win.close(); }, 250);
}

// Cidade/UF do documento (ajustável)
const DOC_CITY = 'CARUARU - PE';
const REGRAS = [
  'Permanecer apenas no leito do paciente que acompanho, mantendo este termo e o crachá de identificação visíveis durante toda a permanência.',
  'Respeitar os horários de troca de acompanhante, de visitas e de refeições definidos pela instituição.',
  'Não interferir na prescrição, nos procedimentos ou nos equipamentos utilizados no cuidado do paciente, comunicando à equipe de enfermagem qualquer intercorrência.',
  'Não fumar, não consumir bebidas alcoólicas e não trazer alimentos sem autorização da equipe de nutrição.',
  'Zelar pelo patrimônio do hospital e manter o silêncio e a higiene do ambiente, seguindo as orientações de controle de infecção (higiene das mãos, uso de máscara quando indicado).',
  'Comunicar à recepção qualquer substituição de acompanhante, que só será permitida mediante novo cadastro.',
  'Não é permitido usar roupas transparentes, curtas e decotadas.',
];
const hoje = () => new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Recife', day: '2-digit', month: 'long', year: 'numeric' });

// Logo do cabeçalho timbrado (uploaded ou emblema padrão)
export function lhLogo() {
  return `<img src="${currentLogo()}" />`;
}

// Termo de autorização de acompanhante assinado — papel timbrado
export function buildTermBody(term) {
  const reason = term.authorization_reason === 'Outro' && term.other_reason
    ? `Outro: ${term.other_reason}` : term.authorization_reason;
  const doc = formatDoc(term.companion_document_type, term.companion_document);
  const nasc = term.patient_birth_date ? formatDate(term.patient_birth_date) : '____/____/______';
  return `
  <div class="page">
    <div class="corner-tl"></div>
    <div class="lh">${lhLogo()}</div>

    <div class="dados">
      <div class="col">
        <div class="lin"><span class="k">Paciente:</span><span class="v">${esc(term.patient_name)}</span></div>
        <div class="lin"><span class="k">Prontuário:</span><span class="v">${esc(term.patient_code || '-')}</span></div>
        <div class="lin"><span class="k">Setor:</span><span class="v">${esc(term.unit || '-')}</span></div>
      </div>
      <div class="col">
        <div class="lin"><span class="k">Leito:</span><span class="v">${esc(term.room || '-')}</span></div>
        <div class="lin"><span class="k">Atendimento:</span><span class="v">${esc(term.attendance_number || '-')}</span></div>
        <div class="lin"><span class="k">Data:</span><span class="v">${esc(formatDate(term.signed_at || term.created_date))}</span></div>
      </div>
    </div>

    <div class="secao-tit">MOTIVO DA PERMANÊNCIA DO ACOMPANHANTE</div>
    <div class="motivo">${esc(reason)}</div>

    <div class="termo-tit">Termo de Responsabilidade do Acompanhante</div>

    <div class="decl">Eu, <b>${esc(term.companion_name)}</b>, documento <b>${esc(doc)}</b>, telefone <b>${esc(term.companion_phone || '-')}</b>,
    na condição de <b>${esc(term.companion_relationship || 'acompanhante')}</b> do(a) paciente <b>${esc(term.patient_name)}</b>
    (nascido(a) em ${esc(nasc)}), internado(a) no leito <b>${esc(term.room || '-')}</b> do setor <b>${esc(term.unit || '-')}</b>,
    declaro que fui orientado(a) sobre as normas de permanência de acompanhante neste hospital e me comprometo a cumpri-las:</div>

    <ol class="regras">${REGRAS.map(r => `<li>${r}</li>`).join('')}</ol>

    <div class="decl">Estou ciente de que o descumprimento destas normas pode levar à suspensão da autorização de permanência,
    garantidos os direitos previstos.${term.will_exchange === 'sim' ? ' Haverá troca de acompanhantes.' : ''}</div>

    <div class="cidade">${DOC_CITY}, ${hoje()}.</div>

    <div class="sigs">
      <div class="sig">
        ${term.signature_data ? `<img src="${term.signature_data}" />` : '<div style="height:70px"></div>'}
        <div class="line">${esc(term.companion_name)}<br/>Acompanhante</div>
      </div>
      <div class="sig">
        ${signerBlock(term)}
      </div>
    </div>

    <div class="rodape">
      <span>Emitido pelo AcompanhaHMP em ${formatDateTime(term.signed_at || term.created_date)}</span>
      <span>Sistema desenvolvido por Esdras Peres Neves de Andrade</span>
    </div>
  </div>`;
}

export function printTerm(term) {
  openPrint(`Termo - ${term.companion_name}`, buildTermBody(term));
}

// Declaração de acompanhamento (comprovante de que a pessoa acompanhou o paciente)
export function printDeclaration(d) {
  const periodo = d.end_date
    ? `no período de <b>${formatDate(d.start_date)}</b> a <b>${formatDate(d.end_date)}</b>`
    : `desde <b>${formatDate(d.start_date)}</b> até a presente data`;
  const body = `
    ${docHeader('Serviço Social')}
    <h2>DECLARAÇÃO DE ACOMPANHAMENTO</h2>
    <p style="margin-top:30px">Declaramos, para os devidos fins, que <b>${esc(d.companion_name)}</b>,
    portador(a) do documento <b>${esc(d.companion_document || '-')}</b>, esteve nesta unidade hospitalar na condição de
    acompanhante do(a) paciente <b>${esc(d.patient_name)}</b>${d.relationship ? `, ${esc(d.relationship)}` : ''},
    internado(a) no leito <b>${esc(d.room || '-')}</b> (${esc(d.unit || '-')}), ${periodo}${d.hours ? `, no horário de <b>${esc(d.hours)}</b>` : ''}.</p>
    ${d.purpose ? `<p>Finalidade: ${esc(d.purpose)}.</p>` : ''}
    <p>Por ser expressão da verdade, firmamos a presente declaração.</p>
    <p style="text-align:right;margin-top:30px">Recife, ${new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })}.</p>
    <div class="sigs" style="justify-content:center">
      <div class="sig" style="max-width:320px">
        ${signerBlock(d)}
      </div>
    </div>`;
  openPrint(`Declaração - ${d.companion_name}`, body);
}

// Lista de acompanhantes atuais
export function printCompanionList(patients) {
  const rows = patients.map(p => `
    <tr><td>${esc(p.room)}</td><td>${esc(p.unit)}</td><td>${esc(p.name)}</td>
    <td>${esc(p.companion_name)}</td><td>${esc(formatDoc(p.companion_document_type, p.companion_document))}</td>
    <td>${esc(p.companion_relationship || '-')}</td><td>${esc(p.companion_phone || '-')}</td></tr>`).join('');
  const body = `
    ${docHeader('Serviço Social')}
    <h2>Relação de Acompanhantes</h2>
    <table><thead><tr><th>Leito</th><th>Unidade</th><th>Paciente</th><th>Acompanhante</th><th>Documento</th><th>Parentesco</th><th>Telefone</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="7" style="text-align:center">Nenhum acompanhante</td></tr>'}</tbody></table>
    <div class="foot">Gerado em ${formatDateTime(new Date().toISOString())} — Total: ${patients.length}</div>`;
  openPrint('Relação de Acompanhantes', body, '@page{size:A4 landscape}');
}
