// Termo de Consentimento Anestésico — mesmo papel timbrado do termo de acompanhante.
// Só traz dados do paciente (e da cirurgia); o texto das cláusulas é fixo.
import { esc, lhLogo, openPrint, formatDate, formatDateTime } from '../companions/companionPrint';

export const ANESTHESIA_TYPES = ['Geral', 'Raquidiana', 'Peridural', 'Bloqueio de plexo', 'Sedação', 'Local assistida'];
export const ASA_OPTIONS = ['I', 'II', 'III', 'IV', 'V', 'VI'];

const DOC_CITY = 'Caruaru';
const ROMANOS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

// Estilos próprios deste termo (somam-se a DOC_STYLES)
export const ANESTHESIA_STYLES = `
  .an-tit{text-align:center;color:#0d9488;font-weight:bold;font-size:12pt;letter-spacing:.3px;margin:2px 0 4px}
  .an-cidade{text-align:right;font-style:italic;font-size:9.5pt;color:#475569;margin:0 0 4px}
  .an-dados{border-top:1px dashed #64748b;border-bottom:1px dashed #64748b;padding:5px 0;font-size:9pt;margin-bottom:10px}
  .an-dados .l{display:flex;justify-content:space-between;gap:12px;margin:2px 0}
  .an-dados b{font-weight:bold;color:#0f172a}
  .an-dados span.v{margin-left:6px}
  .an-sec{font-weight:bold;font-size:10pt;margin:6px 0 8px 22px}
  .an-c{font-size:9pt;line-height:1.45;text-align:justify;margin:0 0 5px}
  .an-c .mark{font-weight:bold}
  .an-sigs{display:flex;gap:40px;margin-top:22px;align-items:flex-end}
  .an-sig{flex:1;text-align:center;font-size:8.5pt;font-weight:bold}
  .an-sig img{height:60px;max-width:100%;object-fit:contain;display:block;margin:0 auto}
  .an-sig .line{border-top:1px solid #000;padding-top:3px;margin-top:3px}
  .an-inst{text-align:center;font-size:8pt;font-weight:bold;margin-top:16px}
  .an-selo{text-align:center;font-size:8pt;font-weight:bold;margin-top:4px}
`;

const box = (on) => `(<span class="mark">${on ? 'X' : '&nbsp;&nbsp;'}</span>)`;
const blank = (v, n = 20) => (v ? `<b>${esc(v)}</b>` : '_'.repeat(n));

const dataPorExtenso = (iso) => new Date(iso || Date.now())
  .toLocaleDateString('pt-BR', { timeZone: 'America/Recife', day: '2-digit', month: 'long', year: 'numeric' });

// "2026-12-11T12:00" (datetime-local, hora de Recife) -> "11/12/2026" e "12:00"
const cirurgiaData = (v) => (v ? v.slice(0, 10).split('-').reverse().join('/') : '');
const cirurgiaHora = (v) => (v && v.length >= 16 ? v.slice(11, 16) : '');

export function buildAnesthesiaBody(t) {
  const tipos = t.anesthesia_types || [];
  // "Autorizo o(a) Dr.(a)" e a assinatura médica: o anestesista; se não houver, o cirurgião
  const cirurgiao = t.surgeon_name || '';
  const medico = t.anesthetist_name || cirurgiao;
  const crm = t.anesthetist_name ? (t.anesthetist_crm || '') : (t.surgeon_crm || '');
  const signerLabel = t.signer_type === 'responsavel'
    ? `${esc(t.signer_name || '')}<br/>Responsável Legal${t.signer_relationship ? ` (${esc(t.signer_relationship)})` : ''}`
    : `${esc(t.patient_name || '')}<br/>Paciente`;

  const clausulas = [
    `Autorizo o(a) Dr.(a) ${blank(medico, 40)}, CRM ${blank(crm, 10)},<br/>a realizar a seguinte anestesia: ${blank(t.anesthesia_description, 40)}.`,
    'Fui esclarecido(a) claramente sobre a proposta de anestesia à qual serei submetido(a), seus riscos, benefícios, complicações potenciais e alternativas, tendo tido a oportunidade de formular perguntas, todas respondidas de forma satisfatória.',
    'Reconheço e entendo que não há nenhuma garantia absoluta quanto às complicações que poderão ocorrer, mas fui informado(a) de que os profissionais desta instituição de saúde são qualificados e utilizarão todos os meios e técnicas (medicamentos e equipamentos) disponíveis e internacionalmente preconizados para que o melhor resultado seja alcançado.',
    'Estou ciente de que não existe hospital com taxa de complicação anestésica igual a zero e de que os riscos variam de acordo com o meu estado físico no momento da anestesia, sendo este classificado, conforme a Sociedade Americana de Anestesiologia, de ASA I (menor risco) a ASA VI (maior risco).',
    `Classificação de risco atribuída ao paciente: ASA ${blank(t.asa, 9)} &nbsp;|&nbsp; Tipo de anestesia proposta:<br/>
      ${ANESTHESIA_TYPES.map(x => `${box(tipos.includes(x))} ${x}`).join(' &nbsp;&nbsp; ')}<br/>
      ${box(!!t.anesthesia_other)} Outra: ${blank(t.anesthesia_other, 70)}`,
    'Fui orientado(a) quanto à necessidade de jejum pré-anestésico e informei à equipe todas as doenças prévias, medicamentos em uso, alergias e experiências anestésicas anteriores de meu conhecimento.',
    'Reconheço que podem ocorrer eventos imprevistos no decorrer do procedimento, que exijam conduta diferente daquela proposta inicialmente, inclusive mudança da técnica anestésica.',
    'Reconheço que, durante a internação, novas condições podem requerer procedimentos diferentes ou adicionais daqueles descritos anteriormente e que sejam necessários e desejáveis segundo o julgamento do profissional capacitado para tal.',
    'Em caso de iminente risco de vida ou de perda da qualidade de vida, estando eu incapacitado(a) para tomar decisões, o médico está autorizado a adotar as condutas compatíveis com os padrões técnicos e éticos vigentes.',
    `Autorizo transfusões de sangue e hemocomponentes em caso de necessidade:<br/>${box(t.transfusion === 'sim')} SIM &nbsp; ${box(t.transfusion === 'nao')} NÃO`,
    'Certifico que este formulário me foi explicado, foi lido por mim ou para mim e que entendi o seu conteúdo, tendo concordado com o mesmo.',
    'Este consentimento não é definitivo e poderá ser revogado por mim ou por meu responsável legal a qualquer tempo, sem prejuízo da continuidade da assistência.',
  ];

  return `
  <div class="page">
    <div class="corner-tl"></div>
    <div class="lh">${lhLogo()}</div>

    <div class="an-tit">TERMO DE CONSENTIMENTO ANESTÉSICO</div>
    <div class="an-cidade">${DOC_CITY}, ${dataPorExtenso(t.signed_at || t.created_date)}</div>

    <div class="an-dados">
      <div class="l"><span><b>N SOCIAL:</b><span class="v">${esc(t.social_name || '')}</span></span></div>
      <div class="l"><span><b>PACIENTE:</b><span class="v">${esc(t.patient_name)}</span></span>
        <span><b>DATA DE NASCIMENTO:</b><span class="v">${t.patient_birth_date ? esc(formatDate(t.patient_birth_date)) : ''}</span></span></div>
      <div class="l"><span><b>ATENDIMENTO:</b><span class="v">${esc(t.attendance_number || t.patient_code || '')}</span>
        &nbsp;&nbsp;<b>LEITO DE ORIGEM:</b><span class="v">${esc(t.room || '')}</span></span>
        <span><b>DATA:</b><span class="v">${esc(cirurgiaData(t.surgery_datetime))}</span>
        &nbsp;&nbsp;<b>HORA:</b><span class="v">${esc(cirurgiaHora(t.surgery_datetime))}</span></span></div>
      <div class="l"><span><b>CIRURGIÃO:</b><span class="v">${esc(cirurgiao)}</span></span></div>
    </div>

    <div class="an-sec">DECLARAÇÃO DO PACIENTE OU RESPONSÁVEL</div>
    ${clausulas.map((c, i) => `<div class="an-c">${ROMANOS[i]}. ${c}</div>`).join('')}

    <div class="an-sigs">
      <div class="an-sig">
        ${t.signature_data ? `<img src="${t.signature_data}" />` : '<div style="height:60px"></div>'}
        <div class="line">${signerLabel}</div>
      </div>
      <div class="an-sig">
        <div style="height:60px"></div>
        <div class="line">${esc(medico) || '&nbsp;'}<br/>${crm ? `CRM ${esc(crm)}` : 'Médico(a) Anestesiologista'}</div>
      </div>
    </div>

    <div class="an-inst">HOSPITAL MEMORIAL DE PERNAMBUCO / INSTITUTO MEMORIAL DO AGRESTE</div>
    <div class="an-selo">Selo: CEBAS</div>

    <div class="rodape">
      <span>Registrado no AcompanhaHMP em ${formatDateTime(t.signed_at || t.created_date)}${t.registered_by_name ? ` por ${esc(t.registered_by_name)}` : ''}</span>
      <span>Sistema desenvolvido por Esdras Peres Neves de Andrade</span>
    </div>
  </div>`;
}

// ATENDIMENTO_LEITO_NOME_PACIENTE_TERMO_CONSENTIMENTO_ANESTESICO.pdf
export function anesthesiaFileName(t) {
  const clean = (v) => String(v || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9 ]/g, '').trim().replace(/\s+/g, '_').toUpperCase();
  const parts = [t.attendance_number || t.patient_code, t.room, t.patient_name].map(clean).filter(Boolean);
  return `${parts.join('_')}_TERMO_CONSENTIMENTO_ANESTESICO.pdf`;
}

export function printAnesthesiaTerm(t) {
  openPrint(`Consentimento anestésico - ${t.patient_name}`, buildAnesthesiaBody(t), `${ANESTHESIA_STYLES} .page{min-height:0}`);
}
