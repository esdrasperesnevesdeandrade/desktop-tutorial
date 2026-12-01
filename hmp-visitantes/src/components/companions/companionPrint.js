import { formatDoc } from './docType';
// Impressões ligadas a acompanhantes: etiqueta, termo, declaração e lista.
// Cada função abre uma janela com o documento pronto e chama a impressão do navegador
// (de lá dá para imprimir ou "Salvar como PDF").

export const HOSPITAL_NAME = 'HOSPITAL MEMORIAL DE PERNAMBUCO - HMP';

export const AUTHORIZATION_REASONS = [
  'Paciente idoso (60 anos ou mais) — Estatuto da Pessoa Idosa',
  'Paciente menor de 18 anos — Estatuto da Criança e do Adolescente',
  'Pessoa com deficiência — Lei Brasileira de Inclusão',
  'Gestante / parturiente',
  'Paciente em cuidados paliativos',
  'Paciente com dependência para atividades diárias',
  'Outro',
];

const esc = (s) => String(s ?? '')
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
  body{font-family:Arial,Helvetica,sans-serif;color:#000;margin:0;padding:24px}
  h1{font-size:15pt;text-align:center;margin:0 0 4px}
  h2{font-size:13pt;text-align:center;margin:0 0 18px;text-decoration:underline}
  .sub{text-align:center;font-size:9pt;margin-bottom:16px}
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
`;

// Nome de arquivo padrão do termo: CODIGO_ATENDIMENTO_LEITO_NOME_PACIENTE_TERMO_DE_ACOMPANHANTE.pdf
export function termFileName(term) {
  const clean = (v) => String(v || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')        // tira acentos
    .replace(/[^A-Za-z0-9 ]/g, '').trim().replace(/\s+/g, '_').toUpperCase();
  const parts = [term.attendance_number || term.patient_code, term.room, term.patient_name].map(clean).filter(Boolean);
  return `${parts.join('_')}_TERMO_DE_ACOMPANHANTE.pdf`;
}

function openPrint(title, body, extraCss = '') {
  const w = window.open('', '', 'width=900,height=1000');
  if (!w) {
    alert('Libere as janelas pop-up do navegador para imprimir.');
    return;
  }
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
    <style>${DOC_STYLES}
      @media print{body{padding:10mm}}
      ${extraCss}
    </style></head><body>${body}</body></html>`);
  w.document.close();
  w.focus();
  setTimeout(() => { w.print(); }, 350);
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

// Termo de autorização de acompanhante assinado
export function buildTermBody(term) {
  const reason = term.authorization_reason === 'Outro' && term.other_reason
    ? `Outro: ${term.other_reason}` : term.authorization_reason;
  return `
    <h1>${HOSPITAL_NAME}</h1>
    <div class="sub">Serviço Social</div>
    <h2>TERMO DE AUTORIZAÇÃO E RESPONSABILIDADE DE ACOMPANHANTE</h2>

    <div class="box">
      <div class="box-title">Dados do paciente</div>
      <div class="row"><span><b>Nome:</b> ${esc(term.patient_name)}</span></div>
      <div class="row">
        <span><b>Código:</b> ${esc(term.patient_code || '-')}</span>
        <span><b>Atendimento:</b> ${esc(term.attendance_number || '-')}</span>
        <span><b>Leito:</b> ${esc(term.room || '-')}</span>
        <span><b>Unidade:</b> ${esc(term.unit || '-')}</span>
      </div>
    </div>

    <div class="box">
      <div class="box-title">Dados do acompanhante</div>
      <div class="row"><span><b>Nome:</b> ${esc(term.companion_name)}</span></div>
      <div class="row">
        <span><b>Documento:</b> ${esc(formatDoc(term.companion_document_type, term.companion_document))}</span>
        <span><b>Parentesco:</b> ${esc(term.companion_relationship || '-')}</span>
        <span><b>Telefone:</b> ${esc(term.companion_phone || '-')}</span>
      </div>
    </div>

    <div class="box">
      <div class="box-title">Motivo da autorização</div>
      <div class="row"><span>${esc(reason)}</span></div>
      <div class="row"><span><b>Haverá troca de acompanhantes:</b> ${term.will_exchange === 'sim' ? 'Sim' : 'Não'}</span></div>
    </div>

    <p>Declaro estar ciente de que, como acompanhante do(a) paciente acima identificado(a), devo cumprir as normas
    e rotinas desta instituição, respeitando os horários, as orientações da equipe multiprofissional e as regras de
    higiene, silêncio e segurança. Comprometo-me a permanecer junto ao(à) paciente, a portar a identificação de
    acompanhante durante toda a permanência, a comunicar à equipe qualquer intercorrência e a não realizar
    procedimentos ou administrar medicamentos e alimentos sem autorização da equipe. Estou ciente de que o
    descumprimento das normas poderá resultar na suspensão da autorização de acompanhamento.</p>

    <div class="sigs">
      <div class="sig">
        ${term.signature_data ? `<img src="${term.signature_data}" />` : '<div style="height:70px"></div>'}
        <div class="line">${esc(term.companion_name)}<br/>Acompanhante</div>
      </div>
      <div class="sig">
        ${signerBlock(term)}
      </div>
    </div>
    <div class="foot">Assinado em ${formatDateTime(term.signed_at || term.created_date)}</div>`;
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
    <h1>${HOSPITAL_NAME}</h1>
    <div class="sub">Serviço Social</div>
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
    <h1>${HOSPITAL_NAME}</h1>
    <h2>Relação de Acompanhantes</h2>
    <table><thead><tr><th>Leito</th><th>Unidade</th><th>Paciente</th><th>Acompanhante</th><th>Documento</th><th>Parentesco</th><th>Telefone</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="7" style="text-align:center">Nenhum acompanhante</td></tr>'}</tbody></table>
    <div class="foot">Gerado em ${formatDateTime(new Date().toISOString())} — Total: ${patients.length}</div>`;
  openPrint('Relação de Acompanhantes', body, '@page{size:A4 landscape}');
}
