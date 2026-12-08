import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { buildTermBody, termFileName, DOC_STYLES } from './companionPrint';

// Gera e baixa o termo em PDF (A4), exatamente como foi emitido.
// Nome do arquivo: CODIGO_ATENDIMENTO_LEITO_NOME_PACIENTE_TERMO_DE_ACOMPANHANTE.pdf
const MARGIN = 15; // mm de margem em todos os lados

export function downloadTermPdf(term) {
  return downloadHtmlPdf(buildTermBody(term), termFileName(term));
}

// Gera e baixa qualquer documento timbrado (HTML) em PDF A4
export async function downloadHtmlPdf(bodyHtml, fileName, extraCss = '') {
  // Renderiza o documento fora da tela, na largura util da A4 (descontando as margens)
  const CONTENT_PX = 720; // largura do conteudo em px
  const holder = document.createElement('div');
  holder.style.cssText = `position:fixed;left:-10000px;top:0;width:${CONTENT_PX}px;background:#fff;padding:0`;
  holder.innerHTML = `<style>${DOC_STYLES}${extraCss}</style><div style="width:${CONTENT_PX}px">${bodyHtml}</div>`;
  document.body.appendChild(holder);
  try {
    const canvas = await html2canvas(holder, { scale: 2, backgroundColor: '#ffffff', useCORS: true });
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const imgW = pageW - MARGIN * 2;           // deixa margem nas laterais
    const usableH = pageH - MARGIN * 2;        // deixa margem em cima e embaixo
    const imgH = (canvas.height * imgW) / canvas.width;
    const img = canvas.toDataURL('image/jpeg', 0.92); // JPEG = arquivo bem menor
    if (imgH <= usableH) {
      pdf.addImage(img, 'JPEG', MARGIN, MARGIN, imgW, imgH);
    } else {
      // Documento maior que uma pagina: divide mantendo as margens
      let y = MARGIN;
      let restante = imgH;
      while (restante > 0) {
        pdf.addImage(img, 'JPEG', MARGIN, y, imgW, imgH);
        restante -= usableH;
        if (restante > 0) { pdf.addPage(); y = MARGIN - (imgH - restante); }
      }
    }
    pdf.save(fileName);
  } finally {
    document.body.removeChild(holder);
  }
}
