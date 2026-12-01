import React, { useRef, useEffect, useState } from 'react';
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Printer } from "lucide-react";
import { loadLabelConfig, LABEL_DEFAULTS } from '@/components/utils/labelConfig';

export default function VisitorBadge({ visitor, patient, onClose }) {
  const badgeRef = useRef(null);
  const [cfg, setCfg] = useState(LABEL_DEFAULTS);

  useEffect(() => {
    loadLabelConfig().then(setCfg);
  }, []);

  const handlePrint40x25 = () => {
    const c = cfg;
    const w = c.visitor_badge_width || 40;
    const h = c.visitor_badge_height || 25;
    const printWindow = window.open('', '', 'width=400,height=300');
    printWindow.document.write(`
      <html><head><title>Etiqueta Visitante</title>
        <style>
          @page{size:${w}mm ${h}mm;margin:0}
          body{font-family:Arial,sans-serif;margin:0;padding:0;width:${w}mm;height:${h}mm}
          .label{width:${w}mm;height:${h}mm;box-sizing:border-box;border:1px solid #000;overflow:hidden}
          .header{border-bottom:1px solid #000;padding:1mm 2mm;display:flex;justify-content:space-between;align-items:center}
          .title{font-size:5pt;font-weight:bold;letter-spacing:0.3mm;color:#000}
          .badge-num{font-size:6pt;font-weight:bold;color:#000;border:1px solid #000;padding:0.3mm 1mm}
          .content{padding:1.5mm 2mm}
          .visitor-name{font-size:${c.visitor_badge_font_name || 9}pt;font-weight:bold;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#000}
          .patient-info{font-size:${c.visitor_badge_font_info || 6}pt;color:#000;margin-top:1mm}
          .room{font-size:${c.visitor_badge_font_info || 6}pt;font-weight:bold;margin-top:1mm;color:#000}
        </style>
      </head><body>
        <div class="label">
          <div class="header">
            <span class="title">${c.visitor_badge_title || 'HMP - VISITANTE'}</span>
            <span class="badge-num">#${visitor.badge_number}</span>
          </div>
          <div class="content">
            <div class="visitor-name">${visitor.name}</div>
            <div class="patient-info">Paciente: ${patient?.name || visitor.patient_name}</div>
            <div class="room">Leito ${patient?.room} • ${patient?.unit}</div>
          </div>
        </div>
      </body></html>
    `);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
    printWindow.close();
  };

  const handlePrint50x30 = () => {
    const c = cfg;
    const printWindow = window.open('', '', 'width=400,height=200');
    printWindow.document.write(`
      <html><head><title>Etiqueta Visitante</title>
        <style>
          @page{size:50mm 30mm;margin:0}
          body{font-family:Arial,sans-serif;margin:0;padding:0;width:50mm;height:30mm}
          .label{width:50mm;height:30mm;box-sizing:border-box;border:1px solid #000;display:flex;overflow:hidden}
          .left{border-right:1px solid #000;width:12mm;display:flex;flex-direction:column;align-items:center;justify-content:center;flex-shrink:0}
          .badge-label{font-size:4pt;font-weight:bold;color:#000;letter-spacing:0.2mm}
          .badge-num{font-size:8pt;font-weight:bold;color:#000}
          .content{flex:1;min-width:0;padding:1mm 1.5mm;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden}
          .header-row{display:flex;justify-content:space-between;align-items:flex-start}
          .hospital{font-size:4pt;color:#000}
          .room-info{font-size:4.5pt;color:#000}
          .room-info strong{font-weight:bold}
          .visitante{font-size:${c.visitor_large_font_title || 10}pt;font-weight:900;color:#000;letter-spacing:0;text-align:center;width:100%;display:block;overflow:hidden;white-space:nowrap}
          .visitor-name{font-size:6pt;font-weight:bold;width:100%;display:block;overflow:hidden;text-overflow:ellipsis;color:#000;text-align:center;white-space:nowrap}
          .patient-info{font-size:4.5pt;color:#000;text-align:center}
        </style>
      </head><body>
        <div class="label">
          <div class="left">
            <span class="badge-label">ETIQ.</span>
            <span class="badge-num">${patient?.code || '-'}</span>
          </div>
          <div class="content">
            <div class="header-row">
              <span class="hospital">${c.visitor_large_hospital || 'HMP'}</span>
              <span class="room-info">Leito: <strong>${patient?.room}</strong> • ${patient?.unit}</span>
            </div>
            <div class="visitante">${c.visitor_large_title || 'VISITANTE'}</div>
            <div class="visitor-name">${visitor.name}</div>
            <div class="patient-info">Paciente: ${patient?.name || visitor.patient_name}</div>
          </div>
        </div>
      </body></html>
    `);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
    printWindow.close();
  };

  const handlePrint100x30 = () => {
    const c = cfg;
    const w = c.visitor_large_width || 100;
    const h = c.visitor_large_height || 30;
    const printWindow = window.open('', '', 'width=500,height=200');
    printWindow.document.write(`
      <html><head><title>Etiqueta Visitante</title>
        <style>
          @page{size:${w}mm ${h}mm;margin:0}
          body{font-family:Arial,sans-serif;margin:0;padding:0;width:${w}mm;height:${h}mm}
          .label{width:${w}mm;height:${h}mm;box-sizing:border-box;border:1px solid #000;display:flex;overflow:hidden}
          .left{border-right:1px solid #000;width:18mm;display:flex;flex-direction:column;align-items:center;justify-content:center;flex-shrink:0}
          .badge-label{font-size:5pt;font-weight:bold;color:#000;letter-spacing:0.3mm}
          .badge-num{font-size:12pt;font-weight:bold;color:#000}
          .content{flex:1;min-width:0;padding:1.5mm 2.5mm;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden}
          .header-row{display:flex;justify-content:space-between;align-items:flex-start}
          .hospital{font-size:5pt;color:#000}
          .room-info{font-size:${c.visitor_large_font_info || 7}pt;color:#000}
          .room-info strong{font-weight:bold}
          .visitante{font-size:${c.visitor_large_font_title || 13}pt;font-weight:900;color:#000;letter-spacing:0;text-align:center;width:100%;display:block;overflow:hidden;white-space:nowrap}
          .visitor-name{font-size:${c.visitor_large_font_name || 7}pt;font-weight:bold;width:100%;display:block;overflow:hidden;text-overflow:ellipsis;color:#000;text-align:center;white-space:nowrap}
          .patient-info{font-size:${c.visitor_large_font_info || 7}pt;color:#000;text-align:center}
        </style>
      </head><body>
        <div class="label">
          <div class="left">
            <span class="badge-label">${c.visitor_large_left_label || 'ETIQUETA'}</span>
            <span class="badge-num">${patient?.code || '-'}</span>
          </div>
          <div class="content">
            <div class="header-row">
              <span class="hospital">${c.visitor_large_hospital || 'HMP'}</span>
              <span class="room-info">Leito: <strong>${patient?.room}</strong> • ${patient?.unit}</span>
            </div>
            <div class="visitante">${c.visitor_large_title || 'VISITANTE'}</div>
            <div class="visitor-name">${visitor.name}</div>
            <div class="patient-info">Paciente: ${patient?.name || visitor.patient_name}</div>
          </div>
        </div>
      </body></html>
    `);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
    printWindow.close();
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full overflow-hidden">
        <div className="p-6">
          <h3 className="text-lg font-bold text-slate-900 mb-6 text-center">Pré-visualização das Etiquetas</h3>

          <div className="grid grid-cols-1 gap-6">
            {/* Etiqueta 40x25mm */}
            <div className="bg-slate-50 rounded-lg p-4">
              <p className="text-xs font-medium text-slate-600 mb-3 flex items-center gap-2">
                <span className="bg-slate-200 text-slate-700 px-2 py-0.5 rounded">40x25mm</span>
                Etiqueta Compacta
              </p>
              <div ref={badgeRef} className="flex justify-center">
                <div
                  className="border-2 border-black bg-white"
                  style={{ width: '160px', height: '100px' }}
                >
                  <div className="border-b-2 border-black px-2 py-1 flex justify-between items-center">
                    <span className="text-[7px] font-bold tracking-wide text-black">HMP - VISITANTE</span>
                    <span className="text-[8px] font-bold text-black border border-black px-1.5">
                      #{visitor.badge_number}
                    </span>
                  </div>
                  <div className="p-2">
                    <div className="text-[11px] font-bold truncate text-black">{visitor.name}</div>
                    <div className="text-[8px] text-black truncate mt-1">
                      Paciente: {patient?.name || visitor.patient_name}
                    </div>
                    <div className="text-[9px] font-bold text-black mt-1">
                      Leito {patient?.room} • {patient?.unit}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Etiqueta 50x30mm */}
            <div className="bg-slate-50 rounded-lg p-4">
              <p className="text-xs font-medium text-slate-600 mb-3 flex items-center gap-2">
                <span className="bg-slate-200 text-slate-700 px-2 py-0.5 rounded">50x30mm</span>
                Etiqueta Média (5cm x 3cm)
              </p>
              <div className="flex justify-center">
                <div className="border-2 border-black bg-white overflow-hidden" style={{ width: '190px', height: '113px' }}>
                  <div className="h-full flex">
                    <div className="border-r-2 border-black w-[45px] flex flex-col items-center justify-center flex-shrink-0">
                      <span className="text-[6px] font-bold text-black">ETIQ.</span>
                      <span className="text-sm font-bold text-black">{patient?.code || '-'}</span>
                    </div>
                    <div className="flex-1 py-1.5 px-2 flex flex-col justify-between overflow-hidden">
                      <div className="flex justify-between items-start">
                        <div className="text-[6px] text-black">HMP</div>
                        <div className="text-[6px] text-black">L: <span className="font-bold">{patient?.room}</span> • {patient?.unit}</div>
                      </div>
                      <div className="text-sm font-black text-black tracking-wider text-center">VISITANTE</div>
                      <div className="space-y-0.5">
                        <div className="text-[8px] font-bold truncate text-black text-center">{visitor.name}</div>
                        <div className="text-[6px] text-black text-center truncate">Paciente: {patient?.name || visitor.patient_name}</div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Etiqueta 30x100mm (3cm x 10cm) */}
            <div className="bg-slate-50 rounded-lg p-4">
              <p className="text-xs font-medium text-slate-600 mb-3 flex items-center gap-2">
                <span className="bg-slate-200 text-slate-700 px-2 py-0.5 rounded">30x100mm</span>
                Etiqueta Grande (3cm x 10cm)
              </p>
              <div className="flex justify-center">
                <div
                  className="border-2 border-black bg-white overflow-hidden"
                  style={{ width: '378px', height: '113px' }}
                >
                  <div className="h-full flex">
                    <div className="border-r-2 border-black w-[70px] flex flex-col items-center justify-center flex-shrink-0">
                      <span className="text-[7px] font-bold text-black tracking-wide">ETIQUETA</span>
                      <span className="text-lg font-bold text-black">{patient?.code || '-'}</span>
                    </div>
                    <div className="flex-1 py-2 px-3 flex flex-col justify-between overflow-hidden">
                      <div className="flex justify-between items-start">
                        <div className="text-[7px] text-black">HMP</div>
                        <div className="text-[8px] text-black">Leito: <span className="font-bold">{patient?.room}</span> • {patient?.unit}</div>
                      </div>
                      <div className="text-2xl font-black text-black tracking-wider text-center">VISITANTE</div>
                      <div className="space-y-0.5">
                        <div className="text-xs font-bold truncate text-black text-center">{visitor.name}</div>
                        <div className="text-[9px] text-black text-center truncate">Paciente: {patient?.name || visitor.patient_name}</div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-slate-50 p-4 space-y-2">
          <div className="flex gap-2">
            <Button onClick={handlePrint40x25} className="flex-1 bg-teal-600 hover:bg-teal-700 text-xs px-2">
              <Printer className="w-3 h-3 mr-1" />
              40x25mm
            </Button>
            <Button onClick={handlePrint50x30} className="flex-1 bg-purple-600 hover:bg-purple-700 text-xs px-2">
              <Printer className="w-3 h-3 mr-1" />
              50x30mm
            </Button>
            <Button onClick={handlePrint100x30} className="flex-1 bg-blue-600 hover:bg-blue-700 text-xs px-2">
              <Printer className="w-3 h-3 mr-1" />
              30x100mm
            </Button>
          </div>
          <Button variant="outline" onClick={onClose} className="w-full">
            Fechar
          </Button>
        </div>
      </div>
    </div>
  );
}