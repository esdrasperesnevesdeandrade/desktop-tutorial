import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { buildTermBody, termFileName, DOC_STYLES } from './companionPrint';

// Gera e baixa o termo em PDF (A4), exatamente como foi emitido.
// Nome do arquivo: CODIGO_ATENDIMENTO_LEITO_NOME_PACIENTE_TERMO_DE_ACOMPANHANTE.pdf
export async function downloadTermPdf(term) {
  // Renderiza o documento fora da tela, na largura de uma A4 (~794px a 96dpi)
  const holder = document.createElement('div');
  holder.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;background:#fff';
  holder.innerHTML = `<style>${DOC_STYLES}</style><div style="width:794px">${buildTermBody(term)}</div>`;
  document.body.appendChild(holder);
  try {
    const canvas = await html2canvas(holder, { scale: 2, backgroundColor: '#ffffff', useCORS: true });
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const imgW = pageW;
    const imgH = (canvas.height * imgW) / canvas.width;
    const img = canvas.toDataURL('image/png');
    if (imgH <= pageH) {
      pdf.addImage(img, 'PNG', 0, 0, imgW, imgH);
    } else {
      // Documento maior que uma página: divide em páginas
      let left = imgH;
      let y = 0;
      while (left > 0) {
        pdf.addImage(img, 'PNG', 0, y, imgW, imgH);
        left -= pageH;
        if (left > 0) { pdf.addPage(); y -= pageH; }
      }
    }
    pdf.save(termFileName(term));
  } finally {
    document.body.removeChild(holder);
  }
}
