const B = 'http://localhost:4200';
let adminCookie = '', socialCookie = '';
const jar = {};
async function api(pathh, { method='GET', body, cookie } = {}) {
  const r = await fetch(B+pathh, { method, headers: { 'Content-Type':'application/json', ...(cookie?{Cookie:cookie}:{}) }, body: body?JSON.stringify(body):undefined });
  const sc = r.headers.get('set-cookie'); let newCookie = cookie;
  if (sc) newCookie = sc.split(';')[0];
  const t = await r.text(); let d; try { d = JSON.parse(t); } catch { d = t; }
  return { r, d, cookie: newCookie };
}
// 1) admin
await api('/api/auth/register', { method:'POST', body:{ name:'Esdras Peres (Administrador)', username:'admin', password:'123456' } });
adminCookie = (await api('/api/auth/login', { method:'POST', body:{ username:'admin', password:'123456' } })).cookie;
// 2) assistente social + portaria
await api('/api/auth/register', { method:'POST', body:{ name:'Fernanda Costa', username:'fernanda', password:'123456', role:'assistente_social', cress:'12345/PE' } });
await api('/api/auth/register', { method:'POST', body:{ name:'Joao da Portaria', username:'portaria', password:'123456', role:'portaria' } });
const users = (await api('/api/users', { cookie: adminCookie })).d;
for (const u of users) if (u.status==='pendente') await api('/api/users/'+u.id, { method:'PUT', cookie:adminCookie, body:{ status:'ativo' } });
const fernanda = users.find(u=>u.username==='fernanda');
const admin = users.find(u=>u.username==='admin');
// assinatura (imagem PNG de teste já existe em /tmp/claude-.../assinatura.png? gere uma simples)
import fs from 'node:fs';
import { execSync } from 'node:child_process';
// usa o gerador de PNG de assinatura que fizemos antes
execSync('python3 /tmp/manual/mkassina.py /tmp/manual/assina.png');
async function upSig(id, cookie) {
  const form = new FormData();
  const buf = fs.readFileSync('/tmp/manual/assina.png');
  form.append('file', new Blob([buf], { type:'image/png' }), 'assina.png');
  await fetch(B+'/api/users/'+id+'/signature', { method:'POST', headers:{ Cookie: cookie }, body: form });
}
await upSig(fernanda.id, adminCookie);
await upSig(admin.id, adminCookie);
socialCookie = (await api('/api/auth/login', { method:'POST', body:{ username:'fernanda', password:'123456' } })).cookie;
// 3) pacientes
const units = ['ENFERMARIA CIRURGICA 01','ENFERMARIA CLINICA','ENFERMARIA NEUROCLINICA','ENFERMARIA SRAG','ENFERMARIA SRAG 1','ENFERMARIA SRAG 2','UTI GERAL ADULTO 01'];
const nomes = ['MARIA JOSE DA SILVA','JOAO PEREIRA LIMA','SEVERINO ALVES SANTOS','ANA BEATRIZ COSTA','FRANCISCO DAS CHAGAS','LUCIA HELENA MENDES','PEDRO HENRIQUE ALVES','RAIMUNDA NONATA','ANTONIO CARLOS','JOSEFA MARIA','CARLOS EDUARDO','TEREZA DE JESUS'];
let code=77010, ni=0; const ids=[];
for (const u of units) {
  const qt = u.startsWith('UTI')?2:2;
  for (let k=1;k<=qt;k++) {
    const body = { code:String(code), attendance_number:String(code), name:nomes[ni%nomes.length], room:u.split(' ').slice(-1)[0]+'-0'+k, unit:u, phone:'(81) 98888-00'+(ni%100).toString().padStart(2,'0') };
    const { d } = await api('/api/entities/Patient', { method:'POST', cookie:adminCookie, body });
    ids.push(d); code++; ni++;
  }
}
// acompanhantes + 1 troca + 1 paliativo
const now = new Date().toISOString();
await api('/api/entities/Patient/'+ids[0].id, { method:'PUT', cookie:adminCookie, body:{ has_companion:true, companion_name:'ANA PAULA SILVA', companion_document:'123.456.789-00', companion_document_type:'CPF', companion_relationship:'Filha', companion_phone:'(81) 99999-0000', companion_since: now } });
await api('/api/entities/Patient/'+ids[2].id, { method:'PUT', cookie:adminCookie, body:{ has_companion:true, companion_name:'JOSE ALVES NETO', companion_document:'7.654.321', companion_document_type:'RG', companion_relationship:'Filho', companion_phone:'(81) 98888-1111' } });
await api('/api/entities/Patient/'+ids[1].id, { method:'PUT', cookie:adminCookie, body:{ is_palliative:true } });
// troca sinalizada no leito 0 (recente)
await api('/api/entities/Patient/'+ids[0].id, { method:'PUT', cookie:adminCookie, body:{ companion_swapped_at: now, companion_previous_name:'CARLOS SILVA', companion_swap_new_name:'ANA PAULA SILVA', companion_swap_seen:false } });
// 4) autorizações de troca (enfermaria cirurgica inteira + um leito da UTI)
await api('/api/entities/SwapAuthorization', { method:'POST', cookie:socialCookie, body:{ scope:'unidade', unit:'ENFERMARIA CIRURGICA 01', reason:'Pacientes cirurgicos com acompanhantes que trabalham em turnos; troca necessaria para presenca continua.' } });
await api('/api/entities/SwapAuthorization', { method:'POST', cookie:socialCookie, body:{ scope:'leito', unit:'UTI GERAL ADULTO 01', room: ids.find(p=>p.unit==='UTI GERAL ADULTO 01').room, reason:'Paciente idoso dependente; familia reveza o acompanhamento.' } });
// 5) um termo assinado
const tiny = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADwAAAAUCAYAAAD7Lh0PAAAAE0lEQVR4nO3BMQEAAADCoPVPbQ0PoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIC3AQ+AAAHd0q0mAAAAAElFTkSuQmCC';
await api('/api/entities/CompanionTerm', { method:'POST', cookie:socialCookie, body:{ patient_id:ids[0].id, patient_name:ids[0].name, patient_code:ids[0].code, attendance_number:ids[0].code, room:ids[0].room, unit:ids[0].unit, companion_name:'ANA PAULA SILVA', companion_document:'123.456.789-00', companion_document_type:'CPF', companion_relationship:'Filha', companion_phone:'(81) 99999-0000', authorization_reason:'Paciente idoso (60 anos ou mais) — Estatuto da Pessoa Idosa', will_exchange:'sim', signature_data: tiny, signed_at: now } });
// 6) notificações
await api('/api/entities/Notification', { method:'POST', cookie:adminCookie, body:{ type:'troca_acompanhante', priority:'alta', is_read:false, title:'Troca de acompanhante — Leito '+ids[0].room, message:'Paciente '+ids[0].name+': saiu CARLOS SILVA e entrou ANA PAULA SILVA.' } });
await api('/api/entities/Notification', { method:'POST', cookie:adminCookie, body:{ type:'visitante_prolongado', priority:'media', is_read:false, title:'Visita prolongada', message:'Visitante presente ha mais de 4 horas.' } });
// sincronização (histórico fake)
await api('/api/entities/SyncHistory', { method:'POST', cookie:adminCookie, body:{ total_oracle:14, created:14, updated:0, discharged:0, errors:0, status:'success', duration_ms:3200 } });
console.log('SEED OK — pacientes:', ids.length);
