const { chromium } = require('playwright');
(async()=>{
const OUT='/tmp/manual/shots';
const b = await chromium.launch();
const errs=[];
async function ctx(){ const c=await b.newContext({ viewport:{width:1280,height:900}, deviceScaleFactor:2, timezoneId:'America/Recife' }); return c; }
async function login(page, user){
  await page.goto('http://localhost:4200/',{waitUntil:'networkidle'});
  await page.getByLabel('Usuário',{exact:true}).fill(user);
  await page.getByLabel('Senha',{exact:true}).fill('123456');
  await page.locator('form').getByRole('button',{name:'Entrar'}).click();
  await page.getByText('Pacientes internados').waitFor();
  await page.waitForTimeout(700);
}
async function shot(page, name, full=true){ await page.screenshot({ path:`${OUT}/${name}.png`, fullPage:full }); }
async function go(page, path){ await page.goto('http://localhost:4200/'+path,{waitUntil:'networkidle'}); await page.waitForTimeout(800); }

// Tela de ativação (servidor sem licença)
{ const c=await ctx(); const p=await c.newPage(); await p.goto('http://localhost:4300/',{waitUntil:'networkidle'}); await p.waitForTimeout(400); await shot(p,'00-ativacao', false); await c.close(); }

// ===== ADMIN =====
{ const c=await ctx(); const p=await c.newPage(); p.on('pageerror',e=>errs.push('admin '+e.message));
  await p.goto('http://localhost:4200/',{waitUntil:'networkidle'}); await p.waitForTimeout(400); await shot(p,'01-login', false);
  await login(p,'admin');
  await shot(p,'admin-10-home');
  await go(p,'Patients'); await shot(p,'admin-20-pacientes');
  await go(p,'Acompanhamento'); await shot(p,'admin-30-acompanhamento');
  await go(p,'AutorizacoesTroca'); await shot(p,'admin-31-autorizacoes');
  // dialog nova autorização
  await p.getByRole('button',{name:'Nova autorização'}).click(); await p.waitForTimeout(400); await shot(p,'admin-32-nova-autorizacao', false);
  await p.keyboard.press('Escape');
  await go(p,'Acompanhantes'); await shot(p,'admin-35-acompanhantes');
  await go(p,'GerenciarAcompanhantes'); await shot(p,'admin-36-gerenciar');
  await go(p,'TermoAcompanhante'); await shot(p,'admin-40-termo');
  await go(p,'TermosSalvos'); await shot(p,'admin-41-termos-salvos');
  await go(p,'Dashboard'); await shot(p,'admin-50-dashboard');
  await go(p,'Relatorios'); await shot(p,'admin-51-relatorios');
  await go(p,'Notificacoes'); await shot(p,'admin-55-notificacoes');
  await go(p,'SyncHistory'); await shot(p,'admin-60-sincronizacao');
  await go(p,'Usuarios'); await shot(p,'admin-70-usuarios');
  await c.close();
}
// ===== USUÁRIO (portaria) =====
{ const c=await ctx(); const p=await c.newPage(); p.on('pageerror',e=>errs.push('user '+e.message));
  await login(p,'portaria');
  await shot(p,'user-10-home');
  await go(p,'Patients'); await shot(p,'user-20-pacientes');
  await go(p,'Acompanhamento'); await shot(p,'user-30-acompanhamento');
  await go(p,'Acompanhantes'); await shot(p,'user-35-acompanhantes');
  await go(p,'Notificacoes'); await shot(p,'user-55-notificacoes');
  await c.close();
}
console.log('ERRORS:', errs.length?errs:'none');
await b.close();

})();
