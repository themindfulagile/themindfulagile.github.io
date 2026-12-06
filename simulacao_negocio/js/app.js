"use strict";
/* ====================================================================
   DADOS
   ==================================================================== */
const N = 6; // ano 0 + 5 anos
const STORE_KEY = "planoFinanceiro5anos.v1";

function arr(v){ return Array.from({length:N}, (_,i)=> typeof v === "function" ? v(i) : v); }
function grow(base, from, rate){ return arr(i => i < from ? null : +(base*Math.pow(1+rate, i-from+1)).toFixed(2)); }

function exemplo(){
  const inf = 0.02;
  const ext = (a,b,c) => [a,b,c, +(c*(1+inf)).toFixed(2), +(c*(1+inf)**2).toFixed(2), +(c*(1+inf)**3).toFixed(2)];
  const base = {
    meta:{empresa:"Mindful Agile, Unipessoal Lda", projeto:"Formação e Consultoria em Agile e Liderança", anoInicio:2027, mesesAno0:12},
    geral:{irc:15, derrama:1.5, tsu:23.75, ssTrab:11, seguroAT:1, ivaVendas:23, ivaCompras:23, pmr:30, pmp:30, reservaLegal:5, dividendos:0},
    vendas:[{nome:"Formação e Consultoria (dias faturáveis)", qtd:[90,120,132,132,132,132], preco:ext(650,700,750)}],
    fse:[
      {nome:"Trabalhos especializados (contabilidade, site, vídeo)", fixo:true, valores:ext(8850,3900,2400)},
      {nome:"Publicidade, branding e eventos", fixo:true, valores:ext(4225,3000,2000)},
      {nome:"Deslocações e estadas (Europa)", fixo:true, valores:ext(2000,3000,4000)},
      {nome:"Software e ferramentas", fixo:true, valores:ext(1300,1000,1200)},
      {nome:"Seguro de responsabilidade civil", fixo:true, valores:ext(500,500,600)},
      {nome:"Constituição da sociedade", fixo:true, valores:[400,0,0,0,0,0]},
      {nome:"Margem / imprevistos", fixo:true, valores:ext(1000,1500,2000)}
    ],
    pessoal:[{nome:"Fundador e gerente", n:[1,1,1,1,1,1], salario:2000, meses:14}],
    outrosPessoal:ext(1500,1500,2000),
    capex:[],
    capital:{social:30000, suplementares:[0,0,0,0,0,0]},
    emprestimos:[],
    tesouraria:{minimo:13606, taxaCP:6, limiar:50000, taxaAplic:2},
    avaliacao:{rf:3.8, beta:1, rm:8, premio:0, g:1},
    sim:{vol:0, preco:0, fse:0, pessoal:0, risco:0},
    mc:{n:2000, semente:2027, vol:{min:-30,moda:0,max:15}, preco:{min:-10,moda:0,max:10}, fse:{min:-10,moda:0,max:20}, pessoal:{min:0,moda:0,max:10}, anual:{vol:8, preco:3, fse:5}, metrica:"valVR", ano:0, leque:"rl"}
  };
  const variante = (qtd, preco) => { const c = JSON.parse(JSON.stringify(base)); c.vendas[0].qtd = qtd; c.vendas[0].preco = preco; return c; };
  base.cenarios = [
    {nome:"Conservador (plano)", dados: variante([60,80,90,90,90,90], ext(600,625,650))},
    {nome:"Base (plano)", dados: JSON.parse(JSON.stringify(base))},
    {nome:"Otimista (plano, limitado a 144 dias)", dados: variante([110,140,144,144,144,144], ext(700,750,800))}
  ];
  return base;
}

function branco(){
  return {
    meta:{empresa:"", projeto:"", anoInicio:new Date().getFullYear()+1, mesesAno0:12},
    geral:{irc:15, derrama:1.5, tsu:23.75, ssTrab:11, seguroAT:1, ivaVendas:23, ivaCompras:23, pmr:30, pmp:30, reservaLegal:5, dividendos:0},
    vendas:[{nome:"Produto / serviço 1", qtd:arr(0), preco:arr(0)}],
    fse:[{nome:"Contabilidade", fixo:true, valores:arr(0)},{nome:"Rendas", fixo:true, valores:arr(0)}],
    pessoal:[{nome:"Gerência", n:arr(0), salario:0, meses:14}],
    outrosPessoal:arr(0),
    capex:[],
    capital:{social:5000, suplementares:arr(0)},
    emprestimos:[],
    tesouraria:{minimo:5000, taxaCP:6, limiar:50000, taxaAplic:2},
    avaliacao:{rf:3.8, beta:1, rm:8, premio:0, g:1},
    sim:{vol:0, preco:0, fse:0, pessoal:0, risco:0},
    mc:{n:2000, semente:2027, vol:{min:-30,moda:0,max:15}, preco:{min:-10,moda:0,max:10}, fse:{min:-10,moda:0,max:20}, pessoal:{min:0,moda:0,max:10}, anual:{vol:8, preco:3, fse:5}, metrica:"valVR", ano:0, leque:"rl"},
    cenarios:[]
  };
}

/* ====================================================================
   MOTOR DE CÁLCULO (função pura)
   ==================================================================== */
const num = v => { const x = +v; return isFinite(x) ? x : 0; };
const sum = a => a.reduce((s,x)=>s+x,0);

function calcular(S){
  const g = S.geral, T = S.tesouraria, A = S.avaliacao;
  const irc = num(g.irc)/100, derr = num(g.derrama)/100, tsu = num(g.tsu)/100, ssT = num(g.ssTrab)/100, at = num(g.seguroAT)/100;
  const ivaV = num(g.ivaVendas)/100, ivaC = num(g.ivaCompras)/100;
  const taxRate = irc + derr;
  // simulador: ajustes percentuais aplicados por cima dos pressupostos
  const sim = S.sim || {};
  const kVol0 = 1 + num(sim.vol)/100, kPreco0 = 1 + num(sim.preco)/100, kFse0 = 1 + num(sim.fse)/100, kSal = 1 + num(sim.pessoal)/100;
  // variações por ano (usadas pela simulação de Monte Carlo); ausentes = 0
  const porAno = (a, t) => a ? 1 + num(a[t])/100 : 1;
  let kVol = kVol0, kPreco = kPreco0, kFse = kFse0;
  const R = {anos:[], meses:[], qtdTotal:arr(0)};
  const keys = ["vendas","fse","fseFixos","pessoalBase","tsu","seguroAT","outrosPessoal","pessoal","ebitda","depr","ebit",
    "jurosObtidos","jurosEmp","jurosCP","jurosSuportados","ebt","irc","derrama","imposto","rl",
    "clientes","fornecedores","estado","estadoIRC","fmOp","fmTotal","varFM","varFMop","capex","afl","capitalEntradas","capitalAcum",
    "empDesemb","empReemb","empDivida","cpNovo","cpReemb","dividendos","reservas","resTransitados","cp","caixaIni","caixa",
    "ativo","passivo","passivoCorrente","check","fcff","prejReporte"];
  keys.forEach(k => R[k] = arr(0));

  // amortizações e capex
  for (let t=0;t<N;t++){
    R.anos[t] = num(S.meta.anoInicio) + t;
    R.meses[t] = t===0 ? Math.min(12, Math.max(1, num(S.meta.mesesAno0)||12)) : 12;
  }
  S.capex.forEach(c => {
    const a = Math.round(num(c.ano)), v = num(c.valor), vida = Math.max(0, Math.round(num(c.vida)));
    if (a<0 || a>=N || v<=0) return;
    R.capex[a] += v;
    if (vida>0) for (let t=a;t<Math.min(N,a+vida);t++) R.depr[t] += v/vida;
  });
  // empréstimos (capital em dívida no início de cada ano, reembolso constante após carência)
  const emp = S.emprestimos.map(e => {
    const a = Math.round(num(e.ano)), v = num(e.valor), r = num(e.taxa)/100;
    const prazo = Math.max(1, Math.round(num(e.prazo))), car = Math.min(prazo-1, Math.max(0, Math.round(num(e.carencia))));
    const amort = v/(prazo-car), out = arr(0), juros = arr(0), reemb = arr(0), desemb = arr(0);
    let saldo = 0;
    for (let t=0;t<N;t++){
      if (t===a){ saldo += v; desemb[t] = v; }
      if (t>=a && saldo>0){
        juros[t] = saldo*r;
        if (t >= a+car && t <= a+prazo-1){ const p = Math.min(saldo, amort); reemb[t] = p; saldo -= p; }
      }
      out[t] = saldo;
    }
    return {out, juros, reemb, desemb};
  });

  let caixaAnt = 0, cpAnt = 0, fmAnt = 0, fmOpAnt = 0, prej = 0, rlAnt = 0, capAcum = 0, reservas = 0, transit = 0;
  for (let t=0;t<N;t++){
    const m = R.meses[t];
    kVol = Math.max(0, kVol0*porAno(sim.anoVol, t)); kPreco = Math.max(0, kPreco0*porAno(sim.anoPreco, t)); kFse = Math.max(0, kFse0*porAno(sim.anoFse, t));
    // rendimentos e gastos
    R.vendas[t] = sum(S.vendas.map(v => num(v.qtd[t])*kVol*num(v.preco[t])*kPreco));
    R.qtdTotal[t] = sum(S.vendas.map(v => num(v.qtd[t])*kVol));
    R.fse[t] = sum(S.fse.map(f => num(f.valores[t])*kFse));
    R.fseFixos[t] = sum(S.fse.map(f => f.fixo ? num(f.valores[t])*kFse : 0));
    R.pessoalBase[t] = sum(S.pessoal.map(p => num(p.n[t])*num(p.salario)*kSal*num(p.meses)*(m/12)));
    R.tsu[t] = R.pessoalBase[t]*tsu;
    R.seguroAT[t] = R.pessoalBase[t]*at;
    R.outrosPessoal[t] = num(S.outrosPessoal[t]);
    R.pessoal[t] = R.pessoalBase[t] + R.tsu[t] + R.seguroAT[t] + R.outrosPessoal[t];
    R.ebitda[t] = R.vendas[t] - R.fse[t] - R.pessoal[t];
    R.ebit[t] = R.ebitda[t] - R.depr[t];
    // resultados financeiros (sobre saldos do início do ano, sem circularidade)
    R.jurosObtidos[t] = Math.max(0, caixaAnt - num(T.limiar)) * num(T.taxaAplic)/100;
    R.jurosEmp[t] = sum(emp.map(e => e.juros[t]));
    R.jurosCP[t] = cpAnt * num(T.taxaCP)/100;
    R.jurosSuportados[t] = R.jurosEmp[t] + R.jurosCP[t];
    R.ebt[t] = R.ebit[t] + R.jurosObtidos[t] - R.jurosSuportados[t];
    // impostos: reporte de prejuízos sem limite temporal, dedução até 65% do lucro tributável
    let mc = R.ebt[t];
    if (mc < 0){ prej += -mc; mc = 0; }
    else { const ded = Math.min(prej, 0.65*mc); prej -= ded; mc -= ded; }
    R.prejReporte[t] = prej;
    R.irc[t] = mc*irc;
    R.derrama[t] = Math.max(0, R.ebt[t])*derr;
    R.imposto[t] = R.irc[t] + R.derrama[t];
    R.rl[t] = R.ebt[t] - R.imposto[t];
    // aplicação do resultado do ano anterior
    let div = 0;
    if (t>0){
      if (rlAnt > 0){
        const res = rlAnt*num(g.reservaLegal)/100; div = rlAnt*num(g.dividendos)/100;
        reservas += res; transit += rlAnt - res - div;
      } else transit += rlAnt;
    }
    R.dividendos[t] = div;
    // fundo de maneio
    const diasOp = m*365/12;
    R.clientes[t] = R.vendas[t]*(1+ivaV)*num(g.pmr)/diasOp;
    R.fornecedores[t] = (R.fse[t] + R.outrosPessoal[t])*(1+ivaC)*num(g.pmp)/diasOp;
    const ivaMes = Math.max(0, R.vendas[t]*ivaV - (R.fse[t]+R.outrosPessoal[t])*ivaC)/m;
    const ssMes = R.pessoalBase[t]*(tsu+ssT)/Math.max(1, sum(S.pessoal.map(p=>num(p.meses)))/Math.max(1,S.pessoal.length)) ;
    R.estadoIRC[t] = R.imposto[t];
    R.estado[t] = ivaMes + ssMes + R.estadoIRC[t];
    R.fmOp[t] = R.clientes[t] - R.fornecedores[t] - (ivaMes + ssMes);
    R.fmTotal[t] = R.clientes[t] - R.fornecedores[t] - R.estado[t];
    R.varFM[t] = R.fmTotal[t] - fmAnt;
    R.varFMop[t] = R.fmOp[t] - fmOpAnt;
    // financiamento
    R.capitalEntradas[t] = (t===0 ? num(S.capital.social) : 0) + num(S.capital.suplementares[t]);
    capAcum += R.capitalEntradas[t];
    R.capitalAcum[t] = capAcum;
    R.empDesemb[t] = sum(emp.map(e => e.desemb[t]));
    R.empReemb[t] = sum(emp.map(e => e.reemb[t]));
    R.empDivida[t] = sum(emp.map(e => e.out[t]));
    R.cpReemb[t] = cpAnt;
    // tesouraria
    R.caixaIni[t] = caixaAnt;
    let caixa = caixaAnt + R.rl[t] + R.depr[t] - R.varFM[t] - R.capex[t] + R.capitalEntradas[t]
              + R.empDesemb[t] - R.empReemb[t] - R.cpReemb[t] - div;
    const minimo = num(T.minimo);
    R.cpNovo[t] = caixa < minimo ? minimo - caixa : 0;
    caixa += R.cpNovo[t];
    R.caixa[t] = caixa;
    // balanço
    R.afl[t] = sum(R.capex.slice(0,t+1)) - sum(R.depr.slice(0,t+1));
    R.reservas[t] = reservas; R.resTransitados[t] = transit;
    R.cp[t] = capAcum + reservas + transit + R.rl[t];
    R.ativo[t] = R.afl[t] + R.clientes[t] + R.caixa[t];
    R.passivoCorrente[t] = R.fornecedores[t] + R.estado[t] + R.cpNovo[t];
    R.passivo[t] = R.passivoCorrente[t] + R.empDivida[t];
    R.check[t] = R.ativo[t] - R.cp[t] - R.passivo[t];
    // FCFF (ótica do projeto)
    const impEbit = R.ebit[t] > 0 ? R.ebit[t]*taxRate : 0;
    R.fcff[t] = R.ebit[t] - impEbit + R.depr[t] - R.varFMop[t] - R.capex[t];

    caixaAnt = caixa; cpAnt = R.cpNovo[t]; fmAnt = R.fmTotal[t]; fmOpAnt = R.fmOp[t]; rlAnt = R.rl[t];
  }

  // custo do capital
  const ke = (num(A.rf) + num(A.beta)*(num(A.rm)-num(A.rf)) + num(A.premio) + num(sim.risco))/100;
  const kdRef = S.emprestimos.length ? sum(S.emprestimos.map(e=>num(e.taxa)*num(e.valor)))/Math.max(1,sum(S.emprestimos.map(e=>num(e.valor))))/100 : num(T.taxaCP)/100;
  const kd = kdRef*(1-taxRate);
  // pesos pela estrutura de financiamento inicial (capital realizado vs. empréstimos do ano 0)
  const E0 = Math.max(0, R.capitalEntradas[0]), D0 = Math.max(0, R.empDesemb[0]);
  const wE = (E0 + D0) > 0 ? E0/(E0+D0) : 1, wD = 1 - wE;
  const wacc = wE*ke + wD*kd;
  const gr = num(A.g)/100;
  const fator = arr(t => 1/Math.pow(1+wacc, t));
  const vr = R.afl[N-1] + R.fmOp[N-1];
  const perp = wacc > gr ? R.fcff[N-1]*(1+gr)/(wacc-gr) : NaN;
  const fluxVR = R.fcff.map((f,t)=> t===N-1 ? f+vr : f);
  const fluxPerp = R.fcff.map((f,t)=> t===N-1 ? f+(isFinite(perp)?perp:0) : f);
  const val = fl => sum(fl.map((f,t)=>f*fator[t]));
  const desc = fl => { let c=0; return fl.map((f,t)=> c += f*fator[t]); };
  const tir = fl => {
    const npv = r => sum(fl.map((f,t)=> f/Math.pow(1+r,t)));
    if (!(fl.some(f=>f<0) && fl.some(f=>f>0))) return NaN;
    let lo=-0.99, hi=10, flo=npv(lo), fhi=npv(hi);
    if (flo*fhi > 0) return NaN;
    for (let i=0;i<200;i++){ const mid=(lo+hi)/2, fm=npv(mid); if (flo*fm<=0){hi=mid;fhi=fm;} else {lo=mid;flo=fm;} }
    return (lo+hi)/2;
  };
  const payback = fl => {
    const c = desc(fl);
    if (c[0] >= 0) return 0;
    for (let t=1;t<N;t++) if (c[t] >= 0){ const d = fl[t]*fator[t]; return (t-1) + (d ? -c[t-1]/d : 0); }
    return NaN;
  };
  R.val = {ke, kd, wE, wD, wacc, g:gr, fator, vr, perp, fluxVR, fluxPerp,
    descVR: desc(fluxVR), descPerp: desc(fluxPerp),
    valVR: val(fluxVR), valPerp: isFinite(perp) ? val(fluxPerp) : NaN,
    tirVR: tir(fluxVR), tirPerp: isFinite(perp) ? tir(fluxPerp) : NaN,
    pbVR: payback(fluxVR), pbPerp: isFinite(perp) ? payback(fluxPerp) : NaN};

  // rácios e ponto crítico
  const div0 = (a,b) => b ? a/b : NaN;
  const precoMedio = arr(t => R.qtdTotal[t] ? R.vendas[t]/R.qtdTotal[t] : NaN);
  R.rac = {
    custosFixos: arr(t => R.fseFixos[t] + R.pessoal[t] + R.depr[t] + R.jurosSuportados[t]),
    custosVar: arr(t => R.fse[t] - R.fseFixos[t]),
  };
  R.rac.pontoCritico = arr(t => { const mcr = 1 - div0(R.rac.custosVar[t], R.vendas[t]); return R.vendas[t] > 0 && mcr > 0 ? R.rac.custosFixos[t]/mcr : NaN; });
  R.rac.pcQtd = arr(t => div0(R.rac.pontoCritico[t], precoMedio[t]));
  R.rac.margemSeg = arr(t => div0(R.vendas[t] - R.rac.pontoCritico[t], R.vendas[t]));
  R.rac.margemEbitda = arr(t => div0(R.ebitda[t], R.vendas[t]));
  R.rac.margemOp = arr(t => div0(R.ebit[t], R.vendas[t]));
  R.rac.margemLiq = arr(t => div0(R.rl[t], R.vendas[t]));
  R.rac.roa = arr(t => div0(R.ebit[t], R.ativo[t]));
  R.rac.roe = arr(t => div0(R.rl[t], R.cp[t]));
  R.rac.rotacao = arr(t => div0(R.vendas[t], R.ativo[t]));
  R.rac.liquidez = arr(t => div0(R.clientes[t] + R.caixa[t], R.passivoCorrente[t]));
  R.rac.autonomia = arr(t => div0(R.cp[t], R.ativo[t]));
  R.rac.solvab = arr(t => div0(R.cp[t], R.passivo[t]));
  R.rac.endiv = arr(t => div0(R.passivo[t], R.ativo[t]));
  R.rac.cobertura = arr(t => R.jurosSuportados[t] ? R.ebit[t]/R.jurosSuportados[t] : NaN);
  R.rac.precoMedio = precoMedio;
  return R;
}

/* ====================================================================
   INTERFACE
   ==================================================================== */
let S, R, tabAtual = "resumo";
const TABS = [["resumo","Resumo"],["pressupostos","Pressupostos"],["dr","Demonstração de Resultados"],["balanco","Balanço"],["tesouraria","Tesouraria"],["avaliacao","Avaliação"],["racios","Rácios e Ponto Crítico"],["analise","Sensibilidade e Cenários"],["montecarlo","Monte Carlo"]];
const $ = id => document.getElementById(id);

/* ---------- estilos visuais ---------- */
const TEMA_KEY = "planoFinanceiro5anos.tema";
const PALETAS = {
  mindful:{nome:"Mindful Agile", vendas:"#0086a7", gastos:"#b8d4dc", rl:"#6cc417", caixa:"#0b2530", caixaPonto:"#fff",
    grelha:"#e3ecef", eixo:"#8fa9b2", texto:"#5b707a", tinta:"#0f2730", desce:"#12b5cf", sobe:"#0b2530", vazio:"#eef3f5",
    neg:"#c2473a", banda1:"rgba(18,181,207,.18)", banda2:"rgba(0,134,167,.32)", mediana:"#0b2530", acum:"#6cc417",
    heatNeg: t => `hsl(6 65% ${93 - 18*(1-t)}%)`, heatPos: t => `hsl(${190 - 100*t} ${55 + 15*t}% ${92 - 22*t}%)`},
  classico:{nome:"Clássico", vendas:"#1f6f5c", gastos:"#c9c3b0", rl:"#d08a3c", caixa:"#28323a", caixaPonto:"#28323a",
    grelha:"#ebe9e2", eixo:"#9a978c", texto:"#66706c", tinta:"#1d2321", desce:"#b3412e", sobe:"#1f6f5c", vazio:"#f1f0ec",
    neg:"#b3412e", banda1:"rgba(31,111,92,.14)", banda2:"rgba(31,111,92,.30)", mediana:"#1d2321", acum:"#d08a3c",
    heatNeg: t => `hsl(8 60% ${92 - 20*(1-t)}%)`, heatPos: t => `hsl(160 40% ${93 - 30*t}%)`}
};
let tema = "mindful";
const P = () => PALETAS[tema] || PALETAS.mindful;
function aplicarTema(t, render){
  tema = PALETAS[t] ? t : "mindful";
  document.documentElement.dataset.theme = tema;
  try { localStorage.setItem(TEMA_KEY, tema); } catch(e){}
  const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.content = tema === "mindful" ? "#0b2530" : "#ffffff";
  const b = $("btnTema"); if (b) { const outro = tema === "mindful" ? "classico" : "mindful"; b.textContent = "Estilo: " + PALETAS[tema].nome; b.title = "Mudar para o estilo " + PALETAS[outro].nome; }
  if (render && R) renderSaidas();
}
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fEur = new Intl.NumberFormat("pt-PT",{maximumFractionDigits:0,useGrouping:"always"});
const fDec = new Intl.NumberFormat("pt-PT",{minimumFractionDigits:1,maximumFractionDigits:1});
const eur = v => isFinite(v) ? fEur.format(Math.round(v) || 0) : "—";
const pct = v => isFinite(v) ? fDec.format(v*100) + "%" : "—";
const x2 = v => isFinite(v) ? fDec.format(v) : "—";

function toast(msg){ const t = $("toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toast._h); toast._h = setTimeout(()=>t.classList.remove("on"), 2200); }
function guardarLocal(){ try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch(e){} }
function lerLocal(){ try { const s = localStorage.getItem(STORE_KEY); return s ? JSON.parse(s) : null; } catch(e){ return null; } }

function normalizar(s){
  const b = branco();
  const o = Object.assign({}, b, s || {});
  ["meta","geral","capital","tesouraria","avaliacao","sim"].forEach(k => o[k] = Object.assign({}, b[k], (s||{})[k] || {}));
  const fix = a => arr(i => num((a||[])[i]));
  o.vendas = (o.vendas||[]).map(v => ({nome:v.nome||"", qtd:fix(v.qtd), preco:fix(v.preco)}));
  o.fse = (o.fse||[]).map(f => ({nome:f.nome||"", fixo:f.fixo!==false, valores:fix(f.valores)}));
  o.pessoal = (o.pessoal||[]).map(p => ({nome:p.nome||"", n:fix(p.n), salario:num(p.salario), meses:num(p.meses)||14}));
  o.outrosPessoal = fix(o.outrosPessoal);
  o.capital.suplementares = fix(o.capital.suplementares);
  o.capex = (o.capex||[]).map(c => ({nome:c.nome||"", ano:num(c.ano), valor:num(c.valor), vida:num(c.vida)}));
  o.emprestimos = (o.emprestimos||[]).map(e => ({nome:e.nome||"", ano:num(e.ano), valor:num(e.valor), taxa:num(e.taxa), prazo:num(e.prazo)||1, carencia:num(e.carencia)}));
  o.sim = Object.assign({vol:0, preco:0, fse:0, pessoal:0, risco:0}, (s||{}).sim || {});
  const mcB = b.mc, mcS = (s||{}).mc || {};
  o.mc = Object.assign({}, mcB, mcS);
  ["vol","preco","fse","pessoal"].forEach(k => o.mc[k] = Object.assign({}, mcB[k], mcS[k] || {}));
  o.mc.anual = Object.assign({}, mcB.anual, mcS.anual || {});
  o.cenarios = ((s||{}).cenarios || []).filter(c => c && c.dados).map(c => ({nome:String(c.nome||"Cenário"), dados:c.dados}));
  return o;
}

/* ---------- tabelas de saída ---------- */
function anosHead(extra){ return `<thead><tr><th>${extra||""}</th>${R.anos.map((a,t)=>`<th>${a}${t===0?" <span class='note'>(ano 0)</span>":""}</th>`).join("")}</tr></thead>`; }
function linha(lbl, vals, cls, fmt){
  fmt = fmt || eur;
  return `<tr class="${cls||""}"><td class="lbl">${lbl}</td>${vals.map(v=>`<td class="${v<0?"neg":""}">${fmt(v)}</td>`).join("")}</tr>`;
}
function sec(lbl){ return `<tr class="sec"><td colspan="${N+1}">${lbl}</td></tr>`; }
const neg = a => a.map(v=>-v);

/* ---------- ajuda contextual por separador ---------- */
const AJUDA_KEY = "planoFinanceiro5anos.ajuda";
const ajudaAberta = {};            // estado aberto/fechado de cada painel nesta sessão
let ajudaVisivel = true;           // botão "Ajuda" no cabeçalho
const anoPos = a => a.findIndex(v => v > 0);
const AJUDA = {
  resumo:{
    titulo:"Como usar o resumo",
    oque:"A visão geral do plano: os indicadores principais, a evolução de vendas, gastos, resultado e caixa, e o simulador para testar alterações em tempo real.",
    ler:["<b>Vendas</b> e <b>resultado líquido</b> no ano 1 mostram o arranque; o <b>ano cruzeiro</b> (4.º ano) mostra a atividade estabilizada.",
      "<b>VAL</b> (valor atual líquido) diz quanto o projeto cria de valor hoje, depois de descontar o risco. Positivo é bom.",
      "<b>Ponto crítico</b> é o volume de vendas a partir do qual a empresa deixa de ter prejuízo.",
      "No gráfico, as barras são valores anuais e a linha escura é a caixa acumulada no fim de cada ano.",
      "Os <b>sliders</b> do simulador alteram tudo por cima dos pressupostos, sem os apagar. Use \"Repor ajustes\" para voltar ao plano."],
    alerta:["Vendas do ano 1 abaixo do ponto crítico (prejuízo no arranque).","Caixa mínima a recorrer a crédito de curto prazo.","VAL negativo ou muito dependente da perpetuidade."],
    dica:"Mova o slider do volume para −20% e veja se o plano aguenta um arranque mais lento do que o previsto.",
    leitura: R => { const v = R.vendas[0], pc = R.rac.pontoCritico[0];
      if (!v) return "ainda não há vendas previstas. Comece pelo separador Pressupostos.";
      const d = (v - pc)/pc; return `no ano 1 as vendas (${eur(v)} €) estão ${isFinite(d) ? pct(Math.abs(d)) + (d >= 0 ? " acima" : " abaixo") : "—"} do ponto crítico (${eur(pc)} €), e a caixa nunca desce abaixo de ${eur(Math.min(...R.caixa))} €.`; }
  },
  pressupostos:{
    titulo:"Como preencher os pressupostos",
    oque:"Os dados de entrada do plano. Tudo o resto é calculado a partir daqui. Os campos amarelos/azuis são editáveis e o plano recalcula a cada alteração.",
    ler:["<b>Vendas</b>: quantidade × preço por ano, sem IVA. Num serviço, a quantidade pode ser dias, horas ou projetos.",
      "<b>FSE</b> (fornecimentos e serviços externos): contabilidade, rendas, software, publicidade, deslocações… Marque \"Fixo\" se o custo não varia com as vendas.",
      "<b>Pessoal</b>: nº de pessoas por ano, salário bruto mensal e meses pagos (14 inclui subsídios). A TSU e o seguro são acrescentados automaticamente.",
      "<b>CAPEX</b>: equipamentos e outros ativos que duram vários anos; são amortizados ao longo da vida útil.",
      "<b>Financiamento</b>: capital dos sócios e empréstimos. <b>Tesouraria</b>: caixa mínima e taxas. <b>Custo do capital</b>: taxa usada para descontar os fluxos na avaliação.",
      "O botão <b>⇢</b> ao lado do primeiro ano copia esse valor para os anos seguintes, com o crescimento indicado no topo."],
    alerta:["Preços ou quantidades otimistas sem justificação (compare com o mercado).","Esquecer custos recorrentes como contabilidade, seguros ou software.","Remuneração do empreendedor a zero: o plano parece rentável mas não é realista."],
    dica:"Use valores prudentes e justifique cada número no plano de negócio. É mais fácil explicar uma surpresa positiva do que uma negativa.",
    leitura: (R,S) => `tem ${S.vendas.length} linha(s) de receita, ${S.fse.length} rubrica(s) de FSE e ${sum(S.pessoal.map(p=>num(p.n[0])))} pessoa(s) no ano 1. Os gastos operacionais do ano 1 somam ${eur(R.fse[0] + R.pessoal[0])} €.`
  },
  dr:{
    titulo:"Como ler a Demonstração de Resultados",
    oque:"Mostra, ano a ano, se a empresa ganha ou perde dinheiro: rendimentos menos gastos, até ao resultado líquido depois de impostos.",
    ler:["<b>EBITDA</b>: o resultado da atividade antes de amortizações, juros e impostos. Mede se o negócio em si é rentável.",
      "<b>EBIT</b> (resultado operacional): o EBITDA depois das amortizações dos investimentos.",
      "<b>Resultado antes de impostos</b>: depois dos juros obtidos e pagos.",
      "<b>IRC e derrama</b> incidem sobre o lucro; prejuízos de anos anteriores reduzem o imposto (até 65% do lucro de cada ano).",
      "<b>Resultado líquido</b>: o que sobra para os sócios. É lucro contabilístico, não dinheiro em caixa (ver Tesouraria)."],
    alerta:["EBITDA negativo depois do 2.º ano: o modelo de negócio não cobre os custos.","Gastos com pessoal a crescer mais depressa do que as vendas.","Resultado dependente de juros obtidos em vez da atividade."],
    dica:"Compare a margem EBITDA (Rácios) com empresas do mesmo setor para ver se os números são credíveis.",
    leitura: R => { const i = anoPos(R.rl); const m = R.rac.margemEbitda[Math.min(3,N-1)];
      return (i === 0 ? "o resultado líquido é positivo desde o primeiro ano" : i > 0 ? `o resultado líquido passa a positivo em ${R.anos[i]}` : "o resultado líquido é negativo em todo o período") + `; a margem EBITDA no ano cruzeiro é ${pct(m)}.`; }
  },
  balanco:{
    titulo:"Como ler o Balanço",
    oque:"Uma fotografia da empresa no fim de cada ano: o que tem (ativo) e como foi financiado (capital próprio dos sócios e passivo perante terceiros).",
    ler:["<b>Ativo</b>: ativos fixos líquidos (investimento menos amortizações), clientes por receber e caixa.",
      "<b>Capital próprio</b>: capital dos sócios mais os resultados acumulados. Cresce com lucros e diminui com prejuízos e dividendos.",
      "<b>Passivo</b>: empréstimos, fornecedores por pagar e Estado (IVA, Segurança Social e IRC a pagar).",
      "Ativo = Capital próprio + Passivo, sempre. A linha \"Verificação\" deve ser zero."],
    alerta:["Capital próprio negativo (a lei obriga a medidas quando metade do capital social é perdida).","Passivo muito superior ao capital próprio: dependência de credores.","Clientes a crescer mais depressa do que as vendas (atrasos nos recebimentos)."],
    dica:"A autonomia financeira (capital próprio ÷ ativo) é um dos rácios que bancos e programas de apoio mais olham.",
    leitura: R => { const a = R.rac.autonomia[0]; return `a autonomia financeira no fim do ano 1 é ${pct(a)}${isFinite(a) ? (a >= 0.3 ? ", um nível geralmente considerado sólido" : ", abaixo dos ~30% que costumam ser vistos como confortáveis") : ""}.`; }
  },
  tesouraria:{
    titulo:"Como ler o mapa de tesouraria",
    oque:"Explica como a caixa evolui: lucro não é igual a dinheiro. Aqui vê-se de onde vem e para onde vai o dinheiro em cada ano.",
    ler:["<b>Fluxo operacional</b>: resultado líquido + amortizações (não saem da caixa) − aumento do fundo de maneio.",
      "<b>Fundo de maneio</b>: dinheiro preso no ciclo do negócio. Clientes que pagam tarde aumentam-no; fornecedores e Estado pagos depois reduzem-no.",
      "<b>Investimento</b>: compras de ativos fixos. <b>Financiamento</b>: entradas de capital, empréstimos, reembolsos e dividendos.",
      "Se a caixa ficar abaixo do mínimo de segurança, o modelo contrata crédito de curto prazo e reembolsa-o no ano seguinte."],
    alerta:["Crédito de curto prazo em vários anos seguidos: falta capital ou financiamento estável.","Lucro positivo com caixa a descer (fundo de maneio a absorver dinheiro).","Caixa mínima demasiado baixa para os custos mensais."],
    dica:"O modelo é anual: dentro do ano, a caixa pode descer mais do que aqui aparece. Guarde uma margem de 3 meses de custos.",
    leitura: R => { const anos = R.anos.filter((_,t) => R.cpNovo[t] > 0.5); const mn = Math.min(...R.caixa), t = R.caixa.indexOf(mn);
      return `a caixa mais baixa é ${eur(mn)} € (${R.anos[t]})` + (anos.length ? ` e há recurso a crédito de curto prazo em ${anos.join(", ")}.` : " e não é preciso crédito de curto prazo."); }
  },
  avaliacao:{
    titulo:"Como ler a avaliação do projeto",
    oque:"Responde à pergunta: o projeto compensa o risco e o dinheiro investido? Usa os fluxos de caixa livres descontados a uma taxa que reflete o risco.",
    ler:["<b>Free cash flow</b>: o dinheiro gerado pela atividade depois de impostos, investimento e fundo de maneio, antes do financiamento.",
      "<b>WACC</b> (custo médio do capital): a rendibilidade mínima exigida. Combina o custo do capital próprio (CAPM) e o da dívida.",
      "<b>VAL</b>: soma dos fluxos descontados. VAL > 0 significa que o projeto rende mais do que o exigido.",
      "<b>TIR</b>: a taxa a que o VAL seria zero. Deve ser superior ao WACC. Sem investimento inicial (fluxos sempre positivos), a TIR não existe.",
      "<b>Payback</b>: em quantos anos se recupera o investimento, já com desconto.",
      "<b>Valor residual</b> vs. <b>perpetuidade</b>: duas formas de valorizar o que existe depois do último ano. O valor residual é mais prudente."],
    alerta:["VAL positivo só com perpetuidade (o valor vem todo de depois do 5.º ano).","Taxa de desconto demasiado baixa para o risco de uma empresa nova.","Payback superior ao período do plano."],
    dica:"Para uma empresa nova, muitos analistas acrescentam um prémio de risco de 3 a 5 pontos à taxa. Teste-o com o slider \"Prémio de risco\" no Resumo.",
    leitura: R => { const V = R.val; return `com um WACC de ${pct(V.wacc)}, o VAL é ${eur(V.valVR)} € pelo valor residual` + (V.valVR > 0 ? ", ou seja, o projeto cria valor acima da rendibilidade exigida." : ", o que indica que o projeto não compensa o risco assumido."); }
  },
  racios:{
    titulo:"Como ler os rácios e o ponto crítico",
    oque:"Indicadores que resumem a saúde do plano e permitem comparar com outras empresas e com os critérios de bancos e programas de apoio.",
    ler:["<b>Ponto crítico</b>: vendas necessárias para cobrir todos os custos fixos. <b>Margem de segurança</b>: quanto as vendas podem cair antes de haver prejuízo.",
      "<b>Margens</b> (EBITDA, operacional, líquida): que parte de cada euro vendido fica como resultado.",
      "<b>ROE</b>: rendibilidade do capital dos sócios. <b>ROA</b>: rendibilidade de todos os ativos.",
      "<b>Liquidez geral</b>: capacidade de pagar as dívidas de curto prazo (acima de 1 é confortável).",
      "<b>Autonomia</b>, <b>solvabilidade</b> e <b>endividamento</b>: quanto do negócio é financiado pelos sócios e quanto por terceiros."],
    alerta:["Margem de segurança abaixo de 10–15%: pequenas quebras levam a prejuízo.","Liquidez geral inferior a 1.","Endividamento elevado nos primeiros anos."],
    dica:"Num negócio de serviços com custos quase todos fixos, o ponto crítico é muito sensível ao volume. Veja o separador Sensibilidade.",
    leitura: R => { const m = R.rac.margemSeg[0]; return isFinite(m) ? `a margem de segurança no ano 1 é ${pct(m)}: ${m < 0 ? "as vendas previstas não chegam ao ponto crítico" : m < 0.15 ? "uma quebra pequena de vendas leva a prejuízo" : "há alguma folga antes de haver prejuízo"}.` : "ainda não há vendas para calcular a margem de segurança."; }
  },
  analise:{
    titulo:"Como usar a sensibilidade e os cenários",
    oque:"Ferramentas para perceber de que dependem os resultados e para comparar versões do plano.",
    ler:["<b>Procurar objetivo</b>: indica um resultado desejado (ex.: resultado líquido 0 no ano 1) e calcula quanto uma variável tem de mudar para o atingir.",
      "<b>Grelha volume × preço</b>: o mesmo indicador em 25 combinações. O centro é a situação atual. Clique numa célula para a testar no simulador.",
      "<b>Que variável pesa mais</b>: o efeito de mudar cada pressuposto em ±10%. As barras maiores são os riscos a validar primeiro.",
      "<b>Cenários</b>: guarde versões (ex.: conservador, base, otimista) e compare-as lado a lado."],
    alerta:["Um único pressuposto a explicar quase toda a variação: valide-o antes de avançar.","Cenário conservador com VAL negativo ou falta de caixa."],
    dica:"Apresente sempre pelo menos três cenários num plano de negócio. Mostra que pensou no risco.",
    leitura: R => { const testes = [["vol","o volume de vendas","do volume de vendas"],["preco","o preço","do preço"],["fse","os FSE","dos FSE"],["pessoal","as remunerações","das remunerações"]];
      const imp = testes.map(([k,l,d]) => [l, d, Math.abs(comSim({[k]:num(S.sim[k])+10}).val.valVR - comSim({[k]:num(S.sim[k])-10}).val.valVR)]).sort((a,b)=>b[2]-a[2]);
      return `a variável que mais mexe no VAL é ${imp[0][0]} (${eur(imp[0][2])} € de diferença entre −10% e +10%), seguida ${imp[1][1]}.`; }
  },
  montecarlo:{
    titulo:"Como ler a simulação de Monte Carlo",
    oque:"Em vez de um único resultado, mostra o leque de resultados possíveis e a sua probabilidade, sorteando milhares de combinações dos pressupostos incertos.",
    ler:["Para cada variável indique o <b>mínimo</b>, o <b>mais provável</b> e o <b>máximo</b> (em % face ao plano). A <b>volatilidade anual</b> acrescenta oscilações de ano para ano.",
      "<b>Probabilidades</b> no topo: a parte das simulações em que algo acontece (ex.: VAL positivo em 90% dos casos).",
      "<b>Histograma</b>: quantas simulações caem em cada intervalo de valores. A linha verde é a probabilidade acumulada.",
      "<b>P5 / P95</b>: 90% das simulações ficam entre estes dois valores. A <b>mediana</b> (P50) é o valor do meio.",
      "<b>Leque</b>: as faixas mostram a incerteza a crescer ao longo dos anos, comparada com o plano sem incerteza."],
    alerta:["Probabilidade de VAL negativo acima de 20–30%.","Probabilidade alta de precisar de crédito de curto prazo.","Mediana muito abaixo do plano determinístico: o plano base é otimista."],
    dica:"Os resultados só são tão bons quanto os intervalos. Defina-os com base em dados (concorrência, clientes-piloto), não por intuição.",
    leitura: () => { const r = mcEstado.res; if (!r) return "ainda não correu nenhuma simulação.";
      const A = r.amostras, p = A.filter(o => o.valVR > 0).length / A.length; return `na última simulação (${A.length.toLocaleString("pt-PT")} corridas), o VAL foi positivo em ${pct(p)} dos casos.`; }
  }
};

function ajuda(k){
  const a = AJUDA[k]; if (!a || !ajudaVisivel) return "";
  let leitura = ""; try { leitura = a.leitura(R, S); } catch(e){ leitura = ""; }
  const aberta = ajudaAberta[k] !== undefined ? ajudaAberta[k] : true;
  return `<details class="ajuda no-print" data-ajuda="${k}"${aberta ? " open" : ""}>
    <summary><span class="ajuda-i">?</span>${a.titulo}<span class="ajuda-toggle">${aberta ? "Esconder" : "Mostrar"}</span></summary>
    <div class="ajuda-corpo">
      <div class="ajuda-bloco"><h3>O que é</h3><p>${a.oque}</p></div>
      <div class="ajuda-bloco ajuda-largo"><h3>Como ler</h3><ul>${a.ler.map(l=>`<li>${l}</li>`).join("")}</ul></div>
      <div class="ajuda-bloco"><h3>Sinais de alerta</h3><ul>${a.alerta.map(l=>`<li>${l}</li>`).join("")}</ul><h3>Dica</h3><p>${a.dica}</p></div>
    </div>
    ${leitura ? `<div class="ajuda-plano"><b>No seu plano:</b> ${leitura}</div>` : ""}
  </details>`;
}
function aplicarAjudaVisivel(v){
  ajudaVisivel = v;
  try { localStorage.setItem(AJUDA_KEY, v ? "1" : "0"); } catch(e){}
  const b = $("btnAjuda"); if (b){ b.classList.toggle("on", v); b.title = v ? "Esconder as ajudas" : "Mostrar as ajudas"; }
}

/* ---------- ajuda por campo, em cada subsecção ---------- */
// chave = início do título (h2) da caixa; valor = lista [campo, explicação]
const CAMPOS = {
  /* ===== Resumo ===== */
  "kpis-resumo": [
    ["Vendas no ano 1", "Total de vendas e serviços prestados no primeiro ano, sem IVA. Por baixo, o mesmo valor no ano cruzeiro (4.º ano), quando a atividade já está estabilizada."],
    ["Resultado líquido ano 1", "Lucro ou prejuízo depois de todos os gastos, juros e impostos. É o que sobra para os sócios no primeiro ano."],
    ["VAL (valor residual)", "Valor atual líquido do projeto: soma dos fluxos de caixa futuros, descontados à taxa de risco (WACC), mais o valor dos ativos no fim do período. Positivo = o projeto cria valor."],
    ["TIR", "Taxa interna de rendibilidade: a taxa de desconto que tornaria o VAL igual a zero. Compara-se com o WACC. Aparece \"n.a.\" quando não há investimento inicial (fluxos sempre positivos)."],
    ["Ponto crítico ano 1", "Vendas mínimas para não ter prejuízo no ano 1, e o equivalente em unidades (dias, horas…) ao preço médio."],
    ["Caixa mínima no período", "O saldo de caixa mais baixo no fim de qualquer ano. Indica se o capital e os financiamentos chegam."],
    ["▲ / ▼ vs. pressupostos", "Quando o simulador está ativo, mostra a diferença face ao plano sem ajustes."]
  ],
  "Simulador": [
    ["Volume de vendas", "Multiplica todas as quantidades vendidas (dias, unidades, projetos) por esta percentagem, em todos os anos."],
    ["Preço de venda", "Ajusta todos os preços unitários na mesma percentagem."],
    ["Fornecimentos e serviços externos", "Aumenta ou reduz todas as rubricas de FSE (contabilidade, publicidade, software…)."],
    ["Remunerações", "Ajusta os salários brutos; a TSU e o seguro de acidentes acompanham automaticamente."],
    ["Prémio de risco adicional", "Pontos percentuais somados ao custo do capital próprio. Mais risco = taxa de desconto maior = VAL menor."],
    ["Capital social", "Altera diretamente o capital investido pelos sócios no ano 0 (este slider muda o pressuposto)."],
    ["Crescimento na perpetuidade", "Crescimento anual assumido depois do último ano, usado no VAL com perpetuidade."],
    ["Prazo médio de recebimento", "Dias que os clientes demoram a pagar. Mais dias = mais dinheiro preso em clientes = menos caixa."],
    ["Repor ajustes / Aplicar", "\"Repor\" volta a zero sem tocar nos pressupostos. \"Aplicar\" grava os ajustes nos pressupostos e repõe os sliders."]
  ],
  "Evolução": [
    ["Barras de vendas", "Vendas e serviços prestados de cada ano, sem IVA."],
    ["Barras de gastos", "Fornecimentos e serviços externos mais gastos com pessoal (não inclui amortizações, juros nem impostos)."],
    ["Barras de resultado líquido", "Lucro (acima de zero) ou prejuízo (abaixo de zero) de cada ano."],
    ["Linha de caixa", "Saldo de caixa no fim de cada ano, lido no eixo da direita. Passe o rato pelos pontos para ver os valores."]
  ],
  "Síntese": [
    ["Vendas e serviços prestados", "Rendimento da atividade, sem IVA."],
    ["EBITDA", "Resultado antes de juros, impostos, depreciações e amortizações: mede a rentabilidade da operação."],
    ["Resultado líquido", "Resultado final do ano, depois de impostos."],
    ["Caixa no fim do ano", "Dinheiro disponível em 31 de dezembro."],
    ["Capital próprio", "Capital dos sócios mais resultados acumulados."],
    ["Margem EBITDA", "EBITDA ÷ vendas: que parte de cada euro vendido fica antes de juros, impostos e amortizações."],
    ["Autonomia financeira", "Capital próprio ÷ ativo: quanto do que a empresa tem é financiado pelos sócios."]
  ],

  /* ===== Pressupostos ===== */
  "Identificação e calendário": [
    ["Empresa / Projeto", "Nome da empresa e descrição curta do projeto. Aparecem no cabeçalho e nos ficheiros exportados."],
    ["Ano de início (ano 0)", "Primeiro ano de atividade. Os restantes cinco anos seguem-se automaticamente."],
    ["Meses de atividade no ano 0", "Se a empresa arranca a meio do ano, indique os meses de funcionamento (1 a 12). Afeta salários e prazos de recebimento e pagamento no ano 0."],
    ["Crescimento anual para o botão ⇢", "Percentagem usada pelo botão ⇢ ao lado do primeiro ano: copia esse valor para os anos seguintes, crescendo a esta taxa (0 = valor igual em todos os anos)."]
  ],
  "Vendas e serviços prestados": [
    ["Linha de receita", "Nome de um produto ou serviço. Crie uma linha por tipo de venda com preço próprio."],
    ["Quantidade", "Unidades vendidas em cada ano: dias faturáveis, horas, projetos, peças…"],
    ["Preço (€)", "Preço unitário sem IVA em cada ano. Vendas = quantidade × preço."],
    ["+ Linha de receita / ×", "Acrescenta ou remove uma linha de venda."]
  ],
  "Fornecimentos e serviços externos": [
    ["Rubrica", "Tipo de gasto com terceiros: contabilidade, rendas, energia, comunicações, software, publicidade, deslocações, seguros, subcontratos…"],
    ["Fixo", "Marcado: o gasto existe mesmo sem vendas (conta como custo fixo no ponto crítico). Desmarcado: varia com as vendas (ex.: comissões, subcontratação)."],
    ["Valores por ano", "Montante anual sem IVA."],
    ["Total FSE", "Soma de todas as rubricas em cada ano."]
  ],
  "Pessoal": [
    ["Função", "Cargo ou grupo de pessoas com o mesmo salário."],
    ["Bruto/mês", "Remuneração base mensal bruta, por pessoa."],
    ["Meses", "Meses pagos por ano; 14 inclui os subsídios de férias e de Natal."],
    ["Nº por ano", "Quantas pessoas existem nessa função em cada ano (aceita decimais, ex.: 0,5 para meio tempo)."],
    ["Outros gastos com pessoal", "Formação, medicina do trabalho, fardamento e outros gastos anuais com pessoas que não são salário."],
    ["Total gastos com pessoal", "Salários + TSU da entidade empregadora + seguro de acidentes de trabalho + outros gastos."]
  ],
  "Fiscalidade, encargos e prazos": [
    ["Taxa de IRC", "Imposto sobre o lucro tributável. As PME pagam uma taxa reduzida sobre os primeiros 50 000 €; acima disso aplica-se a taxa geral."],
    ["Derrama municipal", "Imposto municipal sobre o lucro tributável; a taxa depende do concelho da sede."],
    ["TSU entidade empregadora", "Contribuição para a Segurança Social paga pela empresa sobre os salários (taxa geral 23,75%; os gerentes podem ter outra taxa)."],
    ["TSU trabalhador", "Parte descontada ao trabalhador (11%). Não é custo da empresa, mas é entregue ao Estado, por isso entra na tesouraria."],
    ["Seguro de acidentes de trabalho", "Percentagem das remunerações paga à seguradora."],
    ["IVA nas vendas / compras", "Taxas usadas para calcular o IVA a receber dos clientes e a pagar aos fornecedores, que afetam o fundo de maneio."],
    ["Prazo médio de recebimento", "Dias que, em média, os clientes demoram a pagar."],
    ["Prazo médio de pagamento", "Dias que, em média, a empresa demora a pagar aos fornecedores."],
    ["Reserva legal", "Parte do lucro que fica obrigatoriamente na empresa (nas sociedades, pelo menos 5% até atingir 20% do capital)."],
    ["Dividendos", "Percentagem do lucro do ano anterior distribuída aos sócios (sai da caixa)."]
  ],
  "Investimento em ativos fixos": [
    ["Ativo", "Bem que dura mais de um ano: computadores, equipamentos, viaturas, obras, software, site…"],
    ["Ano", "Ano em que o investimento é feito (e pago)."],
    ["Valor (€)", "Custo de aquisição sem IVA."],
    ["Vida útil (anos)", "Anos ao longo dos quais o custo é distribuído como amortização (ex.: computadores 3, mobiliário 8, viaturas 4)."]
  ],
  "Financiamento": [
    ["Capital social (ano 0)", "Dinheiro que os sócios investem na constituição. Fica na empresa como capital próprio."],
    ["Prestações suplementares", "Entradas adicionais dos sócios em anos seguintes, sem aumentar o capital social."],
    ["Empréstimo", "Nome do financiamento (bancário, linha de apoio, etc.)."],
    ["Ano / Montante", "Ano em que o dinheiro entra e valor recebido."],
    ["Taxa (%)", "Taxa de juro anual, calculada sobre o capital em dívida no início de cada ano."],
    ["Prazo total (anos)", "Número total de anos até ao último reembolso, incluindo a carência."],
    ["Carência (anos)", "Anos iniciais em que só se pagam juros; o capital começa a ser reembolsado depois, em prestações iguais."]
  ],
  "Tesouraria": [
    ["Caixa mínima de segurança", "Saldo que a empresa quer ter sempre. Se a caixa ficar abaixo, o modelo pede crédito de curto prazo."],
    ["Taxa do financiamento de curto prazo", "Juro anual desse crédito de emergência."],
    ["Aplicar excedentes acima de", "A partir deste saldo, o dinheiro em excesso é aplicado e rende juros."],
    ["Taxa das aplicações", "Rendimento anual das aplicações de excedentes."]
  ],
  "Custo do capital": [
    ["Taxa sem risco (Rf)", "Rendimento de um investimento quase sem risco; normalmente a taxa das obrigações do Tesouro a 10 anos."],
    ["Beta", "Sensibilidade do negócio ao mercado. 1 = risco igual ao mercado; acima de 1 = mais arriscado."],
    ["Rendibilidade do mercado (Rm)", "Retorno médio esperado do mercado acionista. Rm − Rf é o prémio de risco de mercado."],
    ["Prémio adicional", "Risco extra por ser uma empresa pequena, nova ou de um país específico. Soma-se ao custo do capital próprio."],
    ["Crescimento na perpetuidade (g)", "Crescimento anual assumido para sempre depois do último ano; tem de ser inferior ao WACC."]
  ],

  /* ===== Demonstração de Resultados ===== */
  "Demonstração de Resultados": [
    ["Vendas e serviços prestados", "Rendimentos da atividade principal, sem IVA."],
    ["Fornecimentos e serviços externos", "Gastos com terceiros (rendas, contabilidade, software, publicidade…)."],
    ["Gastos com o pessoal", "Remunerações, encargos sociais (TSU), seguro de acidentes e outros gastos com pessoas."],
    ["EBITDA", "Vendas − FSE − pessoal. Resultado da operação antes de amortizações, juros e impostos."],
    ["Depreciações e amortizações", "Parte anual do custo dos investimentos em ativos fixos. É um gasto, mas não sai da caixa."],
    ["EBIT", "EBITDA − amortizações. Resultado operacional."],
    ["Juros e rendimentos obtidos", "Juros das aplicações de excedentes de caixa."],
    ["Juros e gastos suportados", "Juros dos empréstimos e do crédito de curto prazo."],
    ["Resultado antes de impostos", "EBIT + juros obtidos − juros suportados."],
    ["IRC", "Imposto sobre o lucro, depois de deduzir prejuízos de anos anteriores (até 65% do lucro)."],
    ["Derrama municipal", "Imposto municipal sobre o lucro."],
    ["Resultado líquido do período", "Lucro ou prejuízo final do ano."],
    ["Prejuízos fiscais por deduzir", "Prejuízos acumulados que ainda podem reduzir o IRC dos anos seguintes."]
  ],

  /* ===== Balanço ===== */
  "Balanço previsional": [
    ["Ativos fixos líquidos", "Valor dos investimentos menos as amortizações acumuladas."],
    ["Clientes", "Vendas faturadas (com IVA) ainda por receber no fim do ano, segundo o prazo médio de recebimento."],
    ["Caixa e depósitos bancários", "Dinheiro disponível no fim do ano."],
    ["Capital social e prestações suplementares", "Dinheiro investido pelos sócios."],
    ["Reservas legais", "Lucros retidos obrigatoriamente na empresa."],
    ["Resultados transitados", "Lucros (ou prejuízos) de anos anteriores que não foram distribuídos."],
    ["Resultado líquido do período", "Resultado do próprio ano, ainda por aplicar."],
    ["Financiamentos obtidos (médio/longo prazo)", "Capital em dívida dos empréstimos no fim do ano."],
    ["Financiamentos de curto prazo", "Crédito pedido para manter a caixa mínima; é reembolsado no ano seguinte."],
    ["Fornecedores", "Compras (com IVA) ainda por pagar, segundo o prazo médio de pagamento."],
    ["Estado e outros entes públicos", "IVA a entregar, contribuições para a Segurança Social do último mês e IRC do ano, pago no ano seguinte."],
    ["Verificação", "Ativo − capital próprio − passivo. Deve ser zero em todos os anos."]
  ],

  /* ===== Tesouraria ===== */
  "Mapa de tesouraria": [
    ["Caixa no início do ano", "Saldo que transita do fim do ano anterior."],
    ["Resultado líquido", "Ponto de partida: o lucro do ano."],
    ["+ Depreciações e amortizações", "Somam-se de volta porque reduziram o lucro mas não saíram da caixa."],
    ["− Variação do fundo de maneio", "Se clientes a receber aumentam mais do que fornecedores e Estado a pagar, há dinheiro preso no negócio (sai da caixa)."],
    ["Fluxo operacional", "Dinheiro gerado pela atividade no ano."],
    ["Investimento em ativos fixos", "Pagamentos de equipamentos e outros ativos."],
    ["Capital e prestações suplementares", "Entradas de dinheiro dos sócios."],
    ["Empréstimos obtidos / reembolso", "Dinheiro recebido de empréstimos e capital devolvido ao banco."],
    ["Financiamento de curto prazo", "Crédito automático quando a caixa ficaria abaixo do mínimo; devolvido no ano seguinte."],
    ["Dividendos", "Lucros pagos aos sócios."],
    ["Caixa no fim do ano", "Caixa inicial + todos os fluxos do ano."],
    ["Fundo de maneio", "Clientes − fornecedores − Estado: o dinheiro de que o ciclo do negócio precisa."]
  ],

  /* ===== Avaliação ===== */
  "kpis-avaliacao": [
    ["Custo do capital próprio", "Rendibilidade que os sócios exigem pelo risco: Rf + beta × (Rm − Rf) + prémio (modelo CAPM)."],
    ["WACC", "Custo médio ponderado do capital: média do custo do capital próprio e do custo da dívida (depois de impostos), pesados pela forma como o projeto é financiado."],
    ["VAL c/ valor residual", "Fluxos descontados mais o valor dos ativos e do fundo de maneio no fim do período. Abordagem prudente."],
    ["VAL c/ perpetuidade", "Fluxos descontados mais o valor de todos os fluxos depois do último ano, a crescer à taxa g. Costuma dar valores muito maiores."]
  ],
  "Free cash flow": [
    ["EBIT", "Resultado operacional do ano."],
    ["− Imposto sobre o EBIT", "Imposto que seria pago sobre o resultado operacional, sem considerar juros (ótica do projeto)."],
    ["+ Depreciações e amortizações", "Não saem da caixa, por isso somam-se."],
    ["− Variação do fundo de maneio operacional", "Dinheiro adicional preso em clientes, líquido de fornecedores e Estado."],
    ["− Investimento (CAPEX)", "Compras de ativos fixos."],
    ["Free cash flow", "Dinheiro livre gerado pelo projeto, antes de pagar a bancos e sócios."],
    ["Valor residual / Perpetuidade", "Valor atribuído ao que existe ou é gerado depois do último ano."],
    ["Fator de atualização", "1 ÷ (1 + WACC)^ano: quanto vale hoje 1 € recebido nesse ano. O ano 0 não é descontado."],
    ["Fluxo descontado acumulado", "Soma dos fluxos já descontados até esse ano. Quando passa a positivo, o investimento está recuperado (payback)."]
  ],

  /* ===== Rácios ===== */
  "Ponto crítico": [
    ["Custos fixos", "Gastos que não dependem das vendas: FSE marcados como fixos, pessoal, amortizações e juros."],
    ["Custos variáveis", "FSE não marcados como fixos; crescem com as vendas."],
    ["Ponto crítico de vendas", "Custos fixos ÷ (1 − custos variáveis ÷ vendas): vendas mínimas para resultado zero."],
    ["Ponto crítico em quantidade", "O mesmo, convertido em unidades ao preço médio de venda (ex.: dias faturáveis)."],
    ["Margem de segurança", "(Vendas − ponto crítico) ÷ vendas: quanto as vendas podem cair antes de haver prejuízo."]
  ],
  "Rácios": [
    ["Margem EBITDA / operacional / líquida", "EBITDA, EBIT ou resultado líquido ÷ vendas."],
    ["Rendibilidade do ativo", "EBIT ÷ ativo total: quanto rendem os recursos da empresa."],
    ["ROE", "Resultado líquido ÷ capital próprio: rendibilidade do dinheiro dos sócios."],
    ["Rotação do ativo", "Vendas ÷ ativo: quantos euros de vendas gera cada euro de ativo."],
    ["Liquidez geral", "(Clientes + caixa) ÷ passivo de curto prazo. Acima de 1 = consegue pagar as dívidas de curto prazo."],
    ["Autonomia financeira", "Capital próprio ÷ ativo."],
    ["Solvabilidade", "Capital próprio ÷ passivo: quantos euros dos sócios existem por cada euro devido a terceiros."],
    ["Endividamento", "Passivo ÷ ativo: parte do ativo financiada por terceiros."],
    ["Cobertura de juros", "EBIT ÷ juros: quantas vezes o resultado operacional paga os juros."]
  ],

  /* ===== Sensibilidade e cenários ===== */
  "Procurar objetivo": [
    ["Indicador", "O resultado que quer atingir (VAL, resultado líquido de um ano, caixa…)."],
    ["Ano", "Ano do indicador, quando se aplica a um ano específico."],
    ["Valor-alvo", "O valor desejado. Ex.: 0 para encontrar o ponto em que deixa de haver prejuízo."],
    ["Variável a ajustar", "O pressuposto que o cálculo vai mudar (volume, preço, FSE ou remunerações), mantendo todos os outros."],
    ["Resultado", "A variação percentual necessária e, para preço e volume, o valor equivalente. \"Aplicar no simulador\" passa-a para o Resumo."]
  ],
  "Sensibilidade: volume": [
    ["Linhas (preço)", "Variação do preço face à situação atual: −20% a +20%."],
    ["Colunas (volume)", "Variação das quantidades vendidas: −20% a +20%."],
    ["Células", "Valor do indicador escolhido para cada combinação, com o plano recalculado por inteiro. Cores mais fortes = valores mais altos; vermelho = negativo."],
    ["Célula central", "A situação atual (com os ajustes do simulador, se houver)."]
  ],
  "Que variável pesa mais": [
    ["Barra à esquerda / direita", "Quanto muda o indicador quando a variável desce ou sobe (±10%, ou ±2 pontos no prémio de risco)."],
    ["Ordem", "As variáveis estão ordenadas da mais para a menos influente: as do topo são as que mais vale a pena validar."]
  ],
  "Cenários": [
    ["Nome do cenário", "Etiqueta para identificar a versão (ex.: \"Conservador\", \"Preço 700 €/dia\")."],
    ["Guardar plano atual como cenário", "Grava uma cópia completa dos pressupostos atuais, incluindo os ajustes do simulador."],
    ["Colunas da tabela", "Vendas e resultado líquido do 1.º e 4.º anos, caixa mínima, VAL e TIR de cada cenário."],
    ["Carregar / Atualizar / ×", "Carregar substitui o plano atual pelo cenário; Atualizar grava o plano atual por cima do cenário; × apaga-o."]
  ],

  /* ===== Monte Carlo ===== */
  "Simulação de Monte Carlo": [
    ["Mínimo (%)", "A pior variação plausível face ao plano (ex.: −30% = vender 30% menos)."],
    ["Mais provável (%)", "A variação que considera mais provável; 0 = o plano tal como está."],
    ["Máximo (%)", "A melhor variação plausível."],
    ["Volatilidade anual (σ, %)", "Oscilação aleatória adicional de ano para ano (desvio-padrão). 0 = sem oscilação anual."],
    ["Nº de simulações", "Quantas vezes o plano é recalculado. Mais simulações = resultados mais estáveis, mas mais lentos."],
    ["Semente aleatória", "Número que fixa a sequência de sorteios: a mesma semente dá sempre os mesmos resultados. \"Nova semente\" sorteia outra."]
  ],
  "kpis-montecarlo": [
    ["Probabilidade de VAL positivo", "Percentagem das simulações em que o projeto cria valor."],
    ["VAL esperado (média)", "Média do VAL em todas as simulações, com o intervalo P5–P95 (90% dos casos ficam entre estes valores)."],
    ["Prejuízo no 1.º ano", "Percentagem das simulações com resultado líquido negativo no primeiro ano."],
    ["Precisa de crédito de curto prazo", "Percentagem das simulações em que a caixa desceria abaixo do mínimo de segurança em algum ano."],
    ["Prejuízo acumulado no período", "Percentagem das simulações em que a soma dos resultados dos seis anos é negativa."]
  ],
  "Distribuição": [
    ["Barras", "Número de simulações em cada intervalo de valores. Barras vermelhas = valores negativos."],
    ["Curva verde/laranja", "Probabilidade acumulada (eixo da direita): a percentagem de simulações abaixo de cada valor."],
    ["P5 / Mediana / P95", "5% das simulações ficam abaixo de P5, metade abaixo da mediana e 95% abaixo de P95."],
    ["Média", "Valor médio de todas as simulações."]
  ],
  "Intervalos ao longo do tempo": [
    ["Faixa clara (P5–P95)", "Intervalo onde ficam 90% das simulações em cada ano."],
    ["Faixa escura (P25–P75)", "Intervalo onde fica a metade central das simulações."],
    ["Mediana", "Valor do meio em cada ano."],
    ["Plano determinístico", "O valor do plano sem incerteza, para comparação."],
    ["Tabela", "Os mesmos percentis em números, ano a ano."]
  ],
  "Que incerteza mais pesa": [
    ["Correlação", "Entre −1 e +1: mede quanto o valor sorteado de cada variável acompanha o indicador. Perto de ±1 = explica muito; perto de 0 = pouco."],
    ["Sinal", "Positivo = quando a variável sobe, o indicador sobe (ex.: volume). Negativo = sobe a variável, desce o indicador (ex.: custos)."],
    ["Descarregar as simulações", "Exporta todas as simulações em CSV: valores sorteados e resultados, para análise em Excel."]
  ]
};
const CAMPOS_KPI = {"t-resumo":"kpis-resumo", "t-avaliacao":"kpis-avaliacao", "t-montecarlo":"kpis-montecarlo"};

/* ---------- onde cada campo entra nos cálculos e onde ver o impacto ----------
   [usado, ver]  —  em "ver", {tab:Rótulo} cria uma ligação que abre o separador e destaca a linha */
const USOS = {
  "kpis-resumo": {
    "Vendas no ano 1": ["Quantidade × preço de todas as linhas de receita (Pressupostos › Vendas), com os ajustes do simulador.", "{dr:Vendas e serviços prestados} e {resumo:Síntese}"],
    "Resultado líquido ano 1": ["Vendas − FSE − pessoal − amortizações + juros obtidos − juros suportados − IRC − derrama.", "{dr:Resultado líquido do período}"],
    "VAL (valor residual)": ["Free cash flows de cada ano descontados ao WACC, mais o valor residual no último ano.", "{avaliacao:Free cash flow} e {avaliacao:Fluxo descontado acumulado (c/ valor residual)}"],
    "TIR": ["Taxa que anula o VAL dos mesmos fluxos usados no VAL com valor residual.", "{avaliacao:VAL c/ valor residual}"],
    "Ponto crítico ano 1": ["Custos fixos ÷ (1 − custos variáveis ÷ vendas) do ano 1.", "{racios:Ponto crítico de vendas (€)}"],
    "Caixa mínima no período": ["O menor dos saldos \"Caixa no fim do ano\" do mapa de tesouraria.", "{tesouraria:Caixa no fim do ano}"],
    "▲ / ▼ vs. pressupostos": ["Comparação entre o plano com e sem os ajustes do simulador.", "{resumo:Simulador}"]
  },
  "Simulador": {
    "Volume de vendas": ["Multiplica as quantidades de cada linha de receita → vendas → clientes, IVA, resultado, caixa, FCFF e VAL.", "{dr:Vendas e serviços prestados}, {balanco:Clientes}, {avaliacao:Free cash flow}"],
    "Preço de venda": ["Multiplica os preços de cada linha de receita; afeta as mesmas linhas que o volume, mas também o preço médio usado no ponto crítico em quantidade.", "{dr:Vendas e serviços prestados}, {racios:Ponto crítico em quantidade (ao preço médio)}"],
    "Fornecimentos e serviços externos": ["Multiplica todas as rubricas de FSE → EBITDA, fornecedores a pagar, IVA dedutível e custos fixos/variáveis.", "{dr:Fornecimentos e serviços externos}, {balanco:Fornecedores}, {racios:Custos fixos}"],
    "Remunerações": ["Multiplica o salário bruto → remunerações, TSU, seguro de acidentes e Segurança Social a pagar ao Estado.", "{dr:Gastos com o pessoal}, {balanco:Estado e outros entes públicos}"],
    "Prémio de risco adicional": ["Soma-se ao custo do capital próprio → WACC → fator de atualização → VAL e payback. Não altera resultados nem caixa.", "{avaliacao:Custo do capital próprio}, {avaliacao:Fator de atualização}"],
    "Capital social": ["Entrada de dinheiro no ano 0 → caixa, capital próprio, autonomia financeira e pesos do WACC.", "{tesouraria:+ Capital e prestações suplementares}, {balanco:Capital social e prestações suplementares}"],
    "Crescimento na perpetuidade": ["Só no valor da perpetuidade: FCFF do último ano × (1 + g) ÷ (WACC − g).", "{avaliacao:Perpetuidade} e {avaliacao:VAL c/ perpetuidade}"],
    "Prazo médio de recebimento": ["Clientes = vendas com IVA × prazo ÷ dias de atividade → fundo de maneio → caixa e FCFF.", "{balanco:Clientes}, {tesouraria:− Variação do fundo de maneio}"],
    "Repor ajustes / Aplicar": ["\"Aplicar\" multiplica as quantidades, preços, FSE e salários dos Pressupostos pelos ajustes atuais.", "{pressupostos:Vendas e serviços prestados}"]
  },
  "Evolução": {
    "Barras de vendas": ["Vem da linha de vendas da Demonstração de Resultados.", "{dr:Vendas e serviços prestados}"],
    "Barras de gastos": ["Soma de FSE e gastos com pessoal da Demonstração de Resultados.", "{dr:Fornecimentos e serviços externos} e {dr:Gastos com o pessoal}"],
    "Barras de resultado líquido": ["Resultado líquido do período de cada ano.", "{dr:Resultado líquido do período}"],
    "Linha de caixa": ["Caixa no fim do ano do mapa de tesouraria.", "{tesouraria:Caixa no fim do ano}"]
  },
  "Síntese": {
    "Vendas e serviços prestados": ["Quantidade × preço (Pressupostos › Vendas).", "{dr:Vendas e serviços prestados}"],
    "EBITDA": ["Vendas − FSE − gastos com pessoal.", "{dr:EBITDA}"],
    "Resultado líquido": ["Resultado antes de impostos − IRC − derrama.", "{dr:Resultado líquido do período}"],
    "Caixa no fim do ano": ["Caixa inicial + fluxos operacional, de investimento e de financiamento.", "{tesouraria:Caixa no fim do ano}"],
    "Capital próprio": ["Capital + reservas + resultados transitados + resultado do ano.", "{balanco:Total do capital próprio}"],
    "Margem EBITDA": ["EBITDA ÷ vendas.", "{racios:Margem EBITDA}"],
    "Autonomia financeira": ["Capital próprio ÷ total do ativo.", "{racios:Autonomia financeira}"]
  },
  "Identificação e calendário": {
    "Empresa / Projeto": ["Não entram nos cálculos; aparecem no cabeçalho, no título da página e no nome dos ficheiros exportados.", "Cabeçalho da página"],
    "Ano de início (ano 0)": ["Define os anos das colunas de todos os mapas e as datas dos investimentos e empréstimos.", "Cabeçalhos das tabelas, ex.: {dr:Vendas e serviços prestados}"],
    "Meses de atividade no ano 0": ["Proporciona os salários do ano 0 (meses ÷ 12) e os dias de atividade usados em clientes, fornecedores e Estado no ano 0.", "{dr:Gastos com o pessoal}, {balanco:Clientes}"],
    "Crescimento anual para o botão ⇢": ["Só serve para preencher campos com o botão ⇢; não entra diretamente nos cálculos.", "As linhas preenchidas, ex.: {pressupostos:Vendas e serviços prestados}"]
  },
  "Vendas e serviços prestados": {
    "Linha de receita": ["Só o nome; o preço do primeiro produto é usado nos resultados de \"Procurar objetivo\".", "{analise:Procurar objetivo}"],
    "Quantidade": ["Vendas = Σ quantidade × preço → EBITDA, IRC, clientes, IVA a entregar, caixa, FCFF, VAL; também o preço médio (vendas ÷ quantidades) do ponto crítico.", "{dr:Vendas e serviços prestados}, {racios:Ponto crítico em quantidade (ao preço médio)}, {resumo:Vendas no ano 1}"],
    "Preço (€)": ["Vendas = Σ quantidade × preço → as mesmas linhas que a quantidade.", "{dr:Vendas e serviços prestados}, {avaliacao:Free cash flow}"],
    "+ Linha de receita / ×": ["Cada linha soma às vendas totais.", "{dr:Vendas e serviços prestados}"]
  },
  "Fornecimentos e serviços externos": {
    "Rubrica": ["Só o nome da rubrica.", "{pressupostos:Total FSE}"],
    "Fixo": ["Separa custos fixos e variáveis no ponto crítico e na margem de segurança. Não altera o resultado.", "{racios:Custos fixos}, {racios:Custos variáveis}, {racios:Margem de segurança}"],
    "Valores por ano": ["Total FSE → EBITDA, IRC, fornecedores a pagar (com IVA), IVA dedutível → caixa, FCFF, VAL.", "{dr:Fornecimentos e serviços externos}, {balanco:Fornecedores}"],
    "Total FSE": ["Soma das rubricas; é a linha de FSE da Demonstração de Resultados.", "{dr:Fornecimentos e serviços externos}"]
  },
  "Pessoal": {
    "Função": ["Só o nome.", "{dr:Gastos com o pessoal}"],
    "Bruto/mês": ["Remunerações = nº × bruto × meses (× meses de atividade ÷ 12 no ano 0); sobre elas calculam-se TSU e seguro.", "{dr:Remunerações}, {dr:Encargos sociais (TSU) e seguro AT}"],
    "Meses": ["Multiplica o salário anual; também divide a Segurança Social mensal a pagar ao Estado no fim do ano.", "{dr:Remunerações}, {balanco:Estado e outros entes públicos}"],
    "Nº por ano": ["Multiplica as remunerações de cada ano.", "{dr:Remunerações}"],
    "Outros gastos com pessoal": ["Soma diretamente aos gastos com pessoal; tem IVA e entra em fornecedores a pagar.", "{dr:Outros gastos com pessoal (formação, etc.)}"],
    "Total gastos com pessoal": ["Linha de gastos com pessoal → EBITDA; conta como custo fixo no ponto crítico.", "{dr:Gastos com o pessoal}, {racios:Custos fixos}"]
  },
  "Fiscalidade, encargos e prazos": {
    "Taxa de IRC": ["IRC = (resultado antes de impostos − prejuízos dedutíveis) × taxa; também no imposto sobre o EBIT do FCFF e no custo da dívida do WACC.", "{dr:IRC}, {avaliacao:− Imposto sobre o EBIT}"],
    "Derrama municipal": ["Derrama = resultado antes de impostos positivo × taxa; também no imposto sobre o EBIT do FCFF.", "{dr:Derrama municipal}"],
    "TSU entidade empregadora": ["TSU = remunerações × taxa → gastos com pessoal; e Segurança Social a pagar no fim do ano.", "{dr:Encargos sociais (TSU) e seguro AT}, {balanco:Estado e outros entes públicos}"],
    "TSU trabalhador": ["Não é gasto; só aumenta a Segurança Social a pagar ao Estado no fim do ano (fundo de maneio).", "{balanco:Estado e outros entes públicos}, {tesouraria:Estado (IVA, Segurança Social, IRC a pagar)}"],
    "Seguro de acidentes de trabalho": ["Seguro = remunerações × taxa → gastos com pessoal.", "{dr:Encargos sociais (TSU) e seguro AT}"],
    "IVA nas vendas / compras": ["Clientes e fornecedores são calculados com IVA; IVA a entregar = IVA das vendas − IVA das compras (um mês).", "{balanco:Clientes}, {balanco:Fornecedores}, {balanco:Estado e outros entes públicos}"],
    "Prazo médio de recebimento": ["Clientes = vendas com IVA × prazo ÷ dias de atividade → fundo de maneio → caixa e FCFF.", "{balanco:Clientes}, {tesouraria:− Variação do fundo de maneio}"],
    "Prazo médio de pagamento": ["Fornecedores = (FSE + outros gastos com pessoal) com IVA × prazo ÷ dias de atividade.", "{balanco:Fornecedores}, {tesouraria:Fundo de maneio}"],
    "Reserva legal": ["Do resultado do ano anterior, esta parte vai para reservas; não sai da empresa.", "{balanco:Reservas legais}"],
    "Dividendos": ["Do resultado do ano anterior, esta parte é paga aos sócios: reduz a caixa e o capital próprio.", "{tesouraria:− Dividendos}, {balanco:Resultados transitados}"]
  },
  "Investimento em ativos fixos": {
    "Ativo": ["Só o nome.", "{balanco:Ativos fixos líquidos}"],
    "Ano": ["Ano em que o valor sai da caixa e começa a ser amortizado.", "{tesouraria:− Investimento em ativos fixos}"],
    "Valor (€)": ["Saída de caixa (investimento), CAPEX do FCFF, ativos fixos no balanço e base das amortizações.", "{tesouraria:− Investimento em ativos fixos}, {avaliacao:− Investimento (CAPEX)}, {balanco:Ativos fixos líquidos}"],
    "Vida útil (anos)": ["Amortização anual = valor ÷ vida útil → EBIT, IRC; reduz os ativos fixos líquidos.", "{dr:Depreciações e amortizações}, {balanco:Ativos fixos líquidos}"]
  },
  "Financiamento": {
    "Capital social (ano 0)": ["Entrada de caixa no ano 0 e capital próprio; define o peso do capital próprio no WACC.", "{tesouraria:+ Capital e prestações suplementares}, {balanco:Capital social e prestações suplementares}, {avaliacao:WACC}"],
    "Prestações suplementares": ["Entradas de caixa e de capital próprio nos anos indicados.", "{tesouraria:+ Capital e prestações suplementares}"],
    "Empréstimo": ["Só o nome.", "{balanco:Financiamentos obtidos (médio/longo prazo)}"],
    "Ano / Montante": ["Entrada de caixa nesse ano e dívida no balanço; os empréstimos do ano 0 entram nos pesos do WACC.", "{tesouraria:+ Empréstimos obtidos}, {balanco:Financiamentos obtidos (médio/longo prazo)}"],
    "Taxa (%)": ["Juros = capital em dívida × taxa → resultado antes de impostos; também o custo da dívida no WACC.", "{dr:Juros e gastos suportados}, {avaliacao:WACC}"],
    "Prazo total (anos)": ["Define o número de prestações de capital e quando a dívida acaba.", "{tesouraria:− Reembolso de empréstimos}"],
    "Carência (anos)": ["Anos sem reembolso de capital (só juros); depois, prestações iguais até ao fim do prazo.", "{tesouraria:− Reembolso de empréstimos}, {balanco:Financiamentos obtidos (médio/longo prazo)}"]
  },
  "Tesouraria": {
    "Caixa mínima de segurança": ["Se a caixa ficasse abaixo deste valor, o modelo pede crédito de curto prazo pela diferença.", "{tesouraria:+ Financiamento de curto prazo}, {resumo:Caixa mínima no período}"],
    "Taxa do financiamento de curto prazo": ["Juros no ano seguinte = crédito de curto prazo × taxa.", "{dr:Juros e gastos suportados}"],
    "Aplicar excedentes acima de": ["Juros obtidos = (caixa do ano anterior − este valor) × taxa das aplicações, se positivo.", "{dr:Juros e rendimentos obtidos}"],
    "Taxa das aplicações": ["Rendimento dos excedentes de caixa.", "{dr:Juros e rendimentos obtidos}"]
  },
  "Custo do capital": {
    "Taxa sem risco (Rf)": ["Custo do capital próprio = Rf + beta × (Rm − Rf) + prémio → WACC → VAL.", "{avaliacao:Custo do capital próprio}, {avaliacao:Fator de atualização}"],
    "Beta": ["Multiplica o prémio de risco de mercado (Rm − Rf) no custo do capital próprio.", "{avaliacao:Custo do capital próprio}"],
    "Rendibilidade do mercado (Rm)": ["Rm − Rf é o prémio de risco de mercado no custo do capital próprio.", "{avaliacao:Custo do capital próprio}"],
    "Prémio adicional": ["Soma-se ao custo do capital próprio.", "{avaliacao:Custo do capital próprio}, {avaliacao:VAL c/ valor residual}"],
    "Crescimento na perpetuidade (g)": ["Valor da perpetuidade = FCFF do último ano × (1 + g) ÷ (WACC − g).", "{avaliacao:Perpetuidade}, {avaliacao:VAL c/ perpetuidade}"]
  },
  "Demonstração de Resultados": {
    "Vendas e serviços prestados": ["Base do EBITDA, das margens, do ponto crítico e de clientes/IVA no balanço.", "{racios:Margem EBITDA}, {balanco:Clientes}"],
    "Fornecimentos e serviços externos": ["Reduz o EBITDA; com IVA, define fornecedores a pagar.", "{balanco:Fornecedores}"],
    "Gastos com o pessoal": ["Reduz o EBITDA; conta como custo fixo.", "{racios:Custos fixos}"],
    "EBITDA": ["Base do EBIT e da margem EBITDA.", "{racios:Margem EBITDA}"],
    "Depreciações e amortizações": ["Reduzem o EBIT e o imposto, mas somam-se de volta na tesouraria e no FCFF.", "{tesouraria:+ Depreciações e amortizações}, {avaliacao:+ Depreciações e amortizações}"],
    "EBIT": ["Base do FCFF, do ROA e da cobertura de juros.", "{avaliacao:EBIT}, {racios:Rendibilidade do ativo (EBIT / ativo)}"],
    "Juros e rendimentos obtidos": ["Aumentam o resultado antes de impostos.", "{dr:Resultado antes de impostos}"],
    "Juros e gastos suportados": ["Reduzem o resultado antes de impostos; contam como custo fixo e na cobertura de juros.", "{racios:Cobertura de juros (EBIT / juros)}"],
    "Resultado antes de impostos": ["Base do IRC e da derrama; se negativo, acumula prejuízos fiscais.", "{dr:Prejuízos fiscais por deduzir (fim do ano)}"],
    "IRC": ["Reduz o resultado; fica a pagar ao Estado no fim do ano.", "{balanco:Estado e outros entes públicos}"],
    "Derrama municipal": ["Reduz o resultado; fica a pagar ao Estado no fim do ano.", "{balanco:Estado e outros entes públicos}"],
    "Resultado líquido do período": ["Entra no capital próprio, na tesouraria (início do fluxo operacional) e no ROE; no ano seguinte é aplicado em reservas, dividendos e transitados.", "{balanco:Resultado líquido do período}, {tesouraria:Resultado líquido}, {racios:Rendibilidade do capital próprio (ROE)}"],
    "Prejuízos fiscais por deduzir": ["Reduzem o IRC dos anos seguintes (até 65% do lucro de cada ano).", "{dr:IRC}"]
  },
  "Balanço previsional": {
    "Ativos fixos líquidos": ["Entram no total do ativo e no valor residual da avaliação.", "{avaliacao:Valor residual (ativos fixos + fundo de maneio no último ano)}"],
    "Clientes": ["Parte do fundo de maneio; a sua variação reduz a caixa e o FCFF.", "{tesouraria:Clientes}, {racios:Liquidez geral}"],
    "Caixa e depósitos bancários": ["Vem do mapa de tesouraria; entra na liquidez geral e nos juros obtidos do ano seguinte.", "{tesouraria:Caixa no fim do ano}, {racios:Liquidez geral}"],
    "Capital social e prestações suplementares": ["Parte do capital próprio.", "{racios:Autonomia financeira}"],
    "Reservas legais": ["Parte do capital próprio.", "{balanco:Total do capital próprio}"],
    "Resultados transitados": ["Parte do capital próprio.", "{balanco:Total do capital próprio}"],
    "Resultado líquido do período": ["Vem da Demonstração de Resultados.", "{dr:Resultado líquido do período}"],
    "Financiamentos obtidos (médio/longo prazo)": ["Parte do passivo; base dos juros do ano seguinte.", "{dr:Juros e gastos suportados}, {racios:Endividamento}"],
    "Financiamentos de curto prazo": ["Passivo corrente; reembolsado e com juros no ano seguinte.", "{tesouraria:− Reembolso do curto prazo do ano anterior}, {racios:Liquidez geral}"],
    "Fornecedores": ["Passivo corrente e parte do fundo de maneio.", "{tesouraria:Fornecedores}"],
    "Estado e outros entes públicos": ["Passivo corrente e parte do fundo de maneio (o IRC é pago no ano seguinte).", "{tesouraria:Estado (IVA, Segurança Social, IRC a pagar)}"],
    "Verificação": ["Controlo: confirma que todos os mapas são coerentes entre si.", "{resumo:Síntese}"]
  },
  "Mapa de tesouraria": {
    "Caixa no início do ano": ["É a caixa no fim do ano anterior; os excedentes acima do limiar geram juros obtidos.", "{dr:Juros e rendimentos obtidos}"],
    "Resultado líquido": ["Vem da Demonstração de Resultados.", "{dr:Resultado líquido do período}"],
    "+ Depreciações e amortizações": ["Vêm da Demonstração de Resultados.", "{dr:Depreciações e amortizações}"],
    "− Variação do fundo de maneio": ["Fundo de maneio deste ano − do ano anterior (clientes − fornecedores − Estado).", "{balanco:Clientes}, {balanco:Fornecedores}"],
    "Fluxo operacional": ["Soma das três linhas anteriores.", "{tesouraria:Caixa no fim do ano}"],
    "Investimento em ativos fixos": ["Vem de Pressupostos › CAPEX.", "{pressupostos:Investimento em ativos fixos (CAPEX)}"],
    "Capital e prestações suplementares": ["Vem de Pressupostos › Financiamento.", "{pressupostos:Financiamento}"],
    "Empréstimos obtidos / reembolso": ["Vem do plano de cada empréstimo (montante, prazo, carência).", "{balanco:Financiamentos obtidos (médio/longo prazo)}"],
    "Financiamento de curto prazo": ["Calculado para repor a caixa mínima de segurança.", "{balanco:Financiamentos de curto prazo}"],
    "Dividendos": ["% de dividendos × resultado do ano anterior.", "{balanco:Resultados transitados}"],
    "Caixa no fim do ano": ["Passa para o balanço e para o ano seguinte; o menor valor é a caixa mínima do resumo.", "{balanco:Caixa e depósitos bancários}, {resumo:Caixa mínima no período}"],
    "Fundo de maneio": ["A sua variação entra no fluxo operacional; a parte operacional entra no FCFF e no valor residual.", "{avaliacao:− Variação do fundo de maneio operacional}"]
  },
  "kpis-avaliacao": {
    "Custo do capital próprio": ["Rf + beta × (Rm − Rf) + prémio adicional + prémio do simulador (Pressupostos › Custo do capital).", "{pressupostos:Custo do capital}"],
    "WACC": ["Média ponderada do custo do capital próprio e do custo da dívida após impostos, com pesos do capital e empréstimos do ano 0.", "{avaliacao:Fator de atualização}"],
    "VAL c/ valor residual": ["Σ FCFF × fator de atualização + valor residual descontado.", "{avaliacao:Fluxo descontado acumulado (c/ valor residual)}"],
    "VAL c/ perpetuidade": ["Σ FCFF × fator de atualização + perpetuidade descontada.", "{avaliacao:Fluxo descontado acumulado (c/ perpetuidade)}"]
  },
  "Free cash flow": {
    "EBIT": ["Vem da Demonstração de Resultados.", "{dr:EBIT (resultado operacional)}"],
    "− Imposto sobre o EBIT": ["EBIT × (taxa de IRC + derrama), se positivo.", "{pressupostos:Fiscalidade, encargos e prazos}"],
    "+ Depreciações e amortizações": ["Vêm da Demonstração de Resultados.", "{dr:Depreciações e amortizações}"],
    "− Variação do fundo de maneio operacional": ["Variação de clientes − fornecedores − IVA e Segurança Social a pagar (sem o IRC).", "{balanco:Clientes}"],
    "− Investimento (CAPEX)": ["Vem de Pressupostos › CAPEX.", "{tesouraria:− Investimento em ativos fixos}"],
    "Free cash flow": ["Base do VAL, da TIR e do payback.", "{avaliacao:VAL c/ valor residual}"],
    "Valor residual / Perpetuidade": ["Somados ao fluxo do último ano antes de descontar.", "{avaliacao:VAL c/ valor residual}, {avaliacao:VAL c/ perpetuidade}"],
    "Fator de atualização": ["Depende do WACC; multiplica cada fluxo.", "{avaliacao:WACC}"],
    "Fluxo descontado acumulado": ["O último valor é o VAL; o momento em que passa a positivo dá o payback.", "{resumo:VAL (valor residual)}"]
  },
  "Ponto crítico": {
    "Custos fixos": ["FSE marcados como fixos + pessoal + amortizações + juros suportados.", "{pressupostos:Fornecimentos e serviços externos (FSE)}"],
    "Custos variáveis": ["FSE não marcados como fixos.", "{pressupostos:Fornecimentos e serviços externos (FSE)}"],
    "Ponto crítico de vendas": ["Usado na margem de segurança e no indicador do resumo.", "{resumo:Ponto crítico ano 1}"],
    "Ponto crítico em quantidade": ["Ponto crítico ÷ preço médio (vendas ÷ quantidades).", "{pressupostos:Vendas e serviços prestados}"],
    "Margem de segurança": ["(Vendas − ponto crítico) ÷ vendas.", "{racios:Ponto crítico de vendas (€)}"]
  },
  "Rácios": {
    "Margem EBITDA / operacional / líquida": ["EBITDA, EBIT e resultado líquido da Demonstração de Resultados ÷ vendas.", "{dr:EBITDA}"],
    "Rendibilidade do ativo": ["EBIT ÷ total do ativo do balanço.", "{balanco:Total do ativo}"],
    "ROE": ["Resultado líquido ÷ total do capital próprio.", "{balanco:Total do capital próprio}"],
    "Rotação do ativo": ["Vendas ÷ total do ativo.", "{balanco:Total do ativo}"],
    "Liquidez geral": ["(Clientes + caixa) ÷ (fornecedores + Estado + crédito de curto prazo).", "{balanco:Clientes}"],
    "Autonomia financeira": ["Total do capital próprio ÷ total do ativo.", "{balanco:Total do capital próprio}"],
    "Solvabilidade": ["Total do capital próprio ÷ total do passivo.", "{balanco:Total do passivo}"],
    "Endividamento": ["Total do passivo ÷ total do ativo.", "{balanco:Total do passivo}"],
    "Cobertura de juros": ["EBIT ÷ juros suportados.", "{dr:Juros e gastos suportados}"]
  },
  "Procurar objetivo": {
    "Indicador": ["O cálculo repete o plano completo até este indicador atingir o valor-alvo.", "{analise:Procurar objetivo}"],
    "Ano": ["Só para indicadores anuais (resultado, EBITDA, caixa, margem de segurança).", "{analise:Procurar objetivo}"],
    "Valor-alvo": ["O valor a atingir.", "{analise:Procurar objetivo}"],
    "Variável a ajustar": ["Aplica-se como um ajuste do simulador (não altera os pressupostos até carregar em \"Aplicar no simulador\").", "{resumo:Simulador}"],
    "Resultado": ["\"Aplicar no simulador\" coloca a variação no slider correspondente.", "{resumo:Simulador}"]
  },
  "Sensibilidade: volume": {
    "Linhas (preço)": ["Somam-se ao ajuste de preço do simulador.", "{resumo:Simulador}"],
    "Colunas (volume)": ["Somam-se ao ajuste de volume do simulador.", "{resumo:Simulador}"],
    "Células": ["Cada célula recalcula todos os mapas; clicar aplica a combinação no simulador.", "{resumo:Simulador}"],
    "Célula central": ["Igual aos valores atuais do plano.", "{resumo:VAL (valor residual)}"]
  },
  "Que variável pesa mais": {
    "Barra à esquerda / direita": ["Diferença do indicador escolhido na grelha acima, recalculando o plano com cada variável a ±10%.", "{analise:Sensibilidade: volume × preço}"],
    "Ordem": ["Ordenadas pela amplitude total (subida − descida).", "{analise:Que variável pesa mais?}"]
  },
  "Cenários": {
    "Nome do cenário": ["Só identificação.", "{analise:Cenários}"],
    "Guardar plano atual como cenário": ["Copia todos os pressupostos e ajustes; os indicadores de cada cenário são recalculados sempre que a tabela aparece.", "{analise:Cenários}"],
    "Colunas da tabela": ["Mesmos cálculos que o Resumo e a Avaliação, aplicados a cada cenário.", "{resumo:Síntese}"],
    "Carregar / Atualizar / ×": ["Carregar substitui os Pressupostos (pode anular com ↶).", "{pressupostos:Identificação e calendário}"]
  },
  "Simulação de Monte Carlo": {
    "Mínimo (%)": ["Em cada simulação sorteia-se um valor entre mínimo e máximo, aplicado como ajuste do simulador à variável.", "{montecarlo:Distribuição}"],
    "Mais provável (%)": ["É o pico da distribuição triangular: os sorteios concentram-se à volta deste valor.", "{montecarlo:Distribuição}"],
    "Máximo (%)": ["Limite superior do sorteio.", "{montecarlo:Distribuição}"],
    "Volatilidade anual (σ, %)": ["Em cada ano soma-se uma variação aleatória normal com este desvio-padrão, só a essa variável.", "{montecarlo:Intervalos ao longo do tempo}"],
    "Nº de simulações": ["Número de vezes que o plano completo é recalculado.", "{montecarlo:Distribuição}"],
    "Semente aleatória": ["Inicia o gerador de números aleatórios; não altera os pressupostos.", "{montecarlo:Distribuição}"]
  },
  "kpis-montecarlo": {
    "Probabilidade de VAL positivo": ["Conta as simulações com VAL (valor residual) > 0.", "{montecarlo:Distribuição}"],
    "VAL esperado (média)": ["Média e percentis do VAL de todas as simulações.", "{montecarlo:Distribuição}"],
    "Prejuízo no 1.º ano": ["Conta as simulações com resultado líquido do ano 1 < 0.", "{montecarlo:Intervalos ao longo do tempo}"],
    "Precisa de crédito de curto prazo": ["Conta as simulações em que o mapa de tesouraria precisaria de financiamento de curto prazo.", "{tesouraria:+ Financiamento de curto prazo}"],
    "Prejuízo acumulado no período": ["Conta as simulações em que a soma dos resultados líquidos é negativa.", "{montecarlo:Distribuição}"]
  },
  "Distribuição": {
    "Barras": ["Construídas a partir do indicador escolhido em todas as simulações.", "{montecarlo:Distribuição}"],
    "Curva verde/laranja": ["Percentagem acumulada das simulações, ordenadas do menor para o maior valor.", "{montecarlo:Distribuição}"],
    "P5 / Mediana / P95": ["Percentis calculados sobre todas as simulações.", "{montecarlo:Intervalos ao longo do tempo}"],
    "Média": ["Soma dos valores ÷ nº de simulações.", "{montecarlo:Distribuição}"]
  },
  "Intervalos ao longo do tempo": {
    "Faixa clara (P5–P95)": ["Percentis de cada ano, sobre todas as simulações.", "{montecarlo:Intervalos ao longo do tempo}"],
    "Faixa escura (P25–P75)": ["Percentis de cada ano.", "{montecarlo:Intervalos ao longo do tempo}"],
    "Mediana": ["Percentil 50 de cada ano.", "{montecarlo:Intervalos ao longo do tempo}"],
    "Plano determinístico": ["Os valores do plano sem incerteza.", "{dr:Resultado líquido do período}, {tesouraria:Caixa no fim do ano}"],
    "Tabela": ["Os percentis do gráfico em números.", "{montecarlo:Intervalos ao longo do tempo}"]
  },
  "Que incerteza mais pesa": {
    "Correlação": ["Correlação de Pearson entre o valor sorteado de cada variável e o indicador escolhido no histograma.", "{montecarlo:Distribuição}"],
    "Sinal": ["Indica a direção da relação.", "{montecarlo:Que incerteza mais pesa no resultado?}"],
    "Descarregar as simulações": ["Exporta os valores sorteados e os resultados de cada simulação.", "{montecarlo:Simulação de Monte Carlo}"]
  }
};
const TAB_NOMES = Object.fromEntries(TABS);
function ligacoes(txt){
  return esc(txt).replace(/\{(\w+):([^}]+)\}/g, (_, tab, alvo) =>
    `<button class="link irpara" data-ir="${tab}" data-alvo="${alvo.replace(/"/g,"&quot;")}" title="Abrir ${TAB_NOMES[tab]||tab}">${TAB_NOMES[tab]||tab} › ${alvo}</button>`);
}
// abre o separador e destaca a linha / caixa / indicador indicado
function irPara_(tab, alvo){
  if (tabAtual !== tab) mostrar(tab);
  const sec = $("t-" + tab), norm = s => s.replace(/\s+/g," ").trim();
  const a = norm(alvo);
  let el = [...sec.querySelectorAll("td.lbl, td:first-child, th:first-child")].find(td => norm(td.textContent) === a)
        || [...sec.querySelectorAll("td.lbl, td:first-child")].find(td => norm(td.textContent).startsWith(a));
  if (el) el = el.closest("tr");
  if (!el){ const k = [...sec.querySelectorAll(".kpi .l")].find(l => norm(l.textContent).startsWith(a)); if (k) el = k.closest(".kpi"); }
  if (!el){ const h = [...sec.querySelectorAll(".card > h2")].find(h => norm(h.textContent).startsWith(a)); if (h) el = h.closest(".card"); }
  if (!el){ const lab = [...sec.querySelectorAll("label.f")].find(l => norm(l.textContent).startsWith(a)); if (lab) el = lab; }
  if (!el) return;
  el.scrollIntoView({behavior:"smooth", block:"center"});
  el.classList.remove("realce"); void el.offsetWidth; el.classList.add("realce");
  setTimeout(() => el.classList.remove("realce"), 2600);
}

function painelCampos(chave){
  const lista = CAMPOS[chave]; if (!lista) return null;
  const id = "c:" + chave, aberta = !!ajudaAberta[id];
  const d = document.createElement("details");
  d.className = "ajuda-sub no-print"; d.dataset.ajuda = id; if (aberta) d.open = true;
  d.innerHTML = `<summary><span class="ajuda-sub-i">i</span>${chave.startsWith("kpis-") ? "O que significa cada indicador" : "O que significa cada campo"}</summary>
    <dl>${lista.map(([t, e]) => { const u = (USOS[chave] || {})[t];
      return `<dt>${t}</dt><dd>${e}${u ? `<div class="uso"><span class="uso-l">Entra no cálculo de:</span> ${esc(u[0])}</div><div class="uso"><span class="uso-l">Ver o impacto em:</span> ${ligacoes(u[1])}</div>` : ""}</dd>`; }).join("")}</dl>`;
  return d;
}
function decorarCampos(raiz){
  if (!ajudaVisivel || !raiz) return;
  raiz.querySelectorAll(".card").forEach(card => {
    if (card.querySelector(":scope > details.ajuda-sub")) return;
    const h2 = card.querySelector(":scope > h2"); if (!h2) return;
    const titulo = h2.textContent.trim();
    const chave = Object.keys(CAMPOS).find(k => !k.startsWith("kpis-") && titulo.startsWith(k));
    if (!chave) return;
    const painel = painelCampos(chave);
    const ref = card.querySelector(":scope > p.hint") || h2;
    ref.after(painel);
  });
  const kk = CAMPOS_KPI[raiz.id];
  if (kk) raiz.querySelectorAll(".kpis").forEach(g => {
    if (g.previousElementSibling && g.previousElementSibling.matches("details.ajuda-sub")) return;
    const p = painelCampos(kk); p.classList.add("ajuda-kpis"); g.before(p);
  });
}
function decorarTudo(){ ["t-resumo","t-pressupostos","t-dr","t-balanco","t-tesouraria","t-avaliacao","t-racios","t-analise","t-montecarlo"].forEach(id => decorarCampos($(id))); }

/* ---------- simulador ---------- */
const SLIDERS = [
  ["vol","Volume de vendas (quantidades)",-50,50,1,"%","Ajusta todas as quantidades vendidas"],
  ["preco","Preço de venda",-30,30,1,"%","Ajusta todos os preços unitários"],
  ["fse","Fornecimentos e serviços externos",-30,50,1,"%","Ajusta todas as rubricas de FSE"],
  ["pessoal","Remunerações",-30,50,1,"%","Ajusta os salários brutos (e encargos)"],
  ["risco","Prémio de risco adicional",0,10,0.5,"pp","Soma-se ao custo do capital próprio"]
];
const SLIDERS_DIRETOS = [
  ["capital.social","Capital social",0,100000,1000,"€"],
  ["avaliacao.g","Crescimento na perpetuidade",0,3,0.25,"%"],
  ["geral.pmr","Prazo médio de recebimento",0,120,5,"dias"]
];
function simAtivo(){ return SLIDERS.some(([k]) => num(S.sim[k]) !== 0); }
function fmtSl(v, u){ return u==="€" ? eur(v)+" €" : u==="dias" ? v+" dias" : fDec.format(v)+" "+u; }
function renderSimulador(){
  const s = SLIDERS.map(([k,l,mn,mx,st,u,sub]) => `<div class="sl"><div class="top"><span>${l}</span><b id="slv-${k}" class="${num(S.sim[k])?"chg":""}">${(num(S.sim[k])>0?"+":"")+fDec.format(num(S.sim[k]))} ${u}</b></div>
      <input type="range" min="${mn}" max="${mx}" step="${st}" value="${num(S.sim[k])}" data-sim="${k}" aria-label="${l}"><span class="sub">${sub}</span></div>`).join("");
  const d = SLIDERS_DIRETOS.map(([path,l,mn,mx,st,u]) => { const v = num(getPath(S,path)); return `<div class="sl"><div class="top"><span>${l}</span><b id="sld-${path.replace(".","-")}">${fmtSl(v,u)}</b></div>
      <input type="range" min="${mn}" max="${mx}" step="${st}" value="${v}" data-direto="${path}" data-u="${u}" aria-label="${l}"><span class="sub">Altera o pressuposto</span></div>`; }).join("");
  return `<div class="card no-print" id="simCard"><h2>Simulador</h2>
    <p class="hint">Arraste para testar cenários em tempo real: todos os mapas e indicadores são recalculados. Os ajustes percentuais aplicam-se por cima dos pressupostos e não os alteram.</p>
    <div class="sim">${s}${d}</div>
    <div class="simbar"><button id="simReset">Repor ajustes</button><button id="simAplicar" title="Grava os ajustes nos pressupostos e repõe os sliders a zero">Aplicar aos pressupostos</button>
    <span class="note">Dica: no separador "Sensibilidade e Cenários" pode procurar o valor necessário para atingir um objetivo.</span></div></div>`;
}
function atualizarSliderLabels(){
  SLIDERS.forEach(([k,,,,,u]) => { const b = $("slv-"+k); if (!b) return; const v = num(S.sim[k]); b.textContent = (v>0?"+":"")+fDec.format(v)+" "+u; b.classList.toggle("chg", v!==0); });
  SLIDERS_DIRETOS.forEach(([path,,,,,u]) => { const b = $("sld-"+path.replace(".","-")); if (b) b.textContent = fmtSl(num(getPath(S,path)), u); });
}
function renderBadge(){
  const b = $("simBadge");
  if (!simAtivo()){ b.classList.remove("on"); b.innerHTML = ""; return; }
  const parts = SLIDERS.filter(([k]) => num(S.sim[k])).map(([k,l,,,,u]) => `${l}: ${(num(S.sim[k])>0?"+":"")+fDec.format(num(S.sim[k]))} ${u}`);
  b.innerHTML = `<b>Simulação ativa</b><span>${parts.join(" · ")}</span><button class="link" id="badgeReset">Repor</button>`;
  b.classList.add("on");
}

function renderResumo(){
  if (!$("simCard")) $("t-resumo").innerHTML = '<div id="ajuda-resumo"></div>' + renderSimulador() + '<div id="resumoOut"></div>';
  $("ajuda-resumo").innerHTML = ajuda("resumo");
  const V = R.val, anoC = 3;
  const okBal = R.check.every(c => Math.abs(c) < 0.5);
  const caixaMin = Math.min(...R.caixa);
  const B = R.base; // resultados sem ajustes do simulador
  const dif = (a, b, f) => (!B || !simAtivo() || !isFinite(a) || !isFinite(b) || Math.abs(a-b) < 0.5) ? "" : `<div class="d ${a>b?"up":"dn"}">${a>b?"▲":"▼"} ${f(a-b)} vs. pressupostos</div>`;
  const kpi = (l,v,s,d) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div>${s?`<div class="s">${s}</div>`:""}${d||""}</div>`;
  $("resumoOut").innerHTML = `
  <div class="kpis">
    ${kpi("Vendas no ano 1 ("+R.anos[0]+")", eur(R.vendas[0])+" €", "Ano cruzeiro ("+R.anos[anoC]+"): "+eur(R.vendas[anoC])+" €", dif(R.vendas[0], B&&B.vendas[0], eur))}
    ${kpi("Resultado líquido ano 1", eur(R.rl[0])+" €", "Ano cruzeiro: "+eur(R.rl[anoC])+" €", dif(R.rl[0], B&&B.rl[0], eur))}
    ${kpi("VAL (valor residual)", eur(V.valVR)+" €", "Com perpetuidade: "+eur(V.valPerp)+" €", dif(V.valVR, B&&B.val.valVR, eur))}
    ${kpi("TIR", isFinite(V.tirVR)? pct(V.tirVR) : "n.a.", isFinite(V.tirVR)? "WACC "+pct(V.wacc) : "Sem fluxos negativos: não há TIR")}
    ${kpi("Ponto crítico ano 1", eur(R.rac.pontoCritico[0])+" €", isFinite(R.rac.pcQtd[0]) ? "≈ "+x2(R.rac.pcQtd[0])+" unidades/dias" : "")}
    ${kpi("Caixa mínima no período", eur(caixaMin)+" €", R.cpNovo.some(v=>v>0) ? "<span class='badge warn'>Recorre a financiamento de curto prazo</span>" : "Sem necessidade de crédito de curto prazo")}
  </div>
  <div class="card">
    <h2>Evolução</h2>
    <p class="hint">Vendas, gastos operacionais e resultado líquido por ano; a linha mostra a caixa no fim do ano.</p>
    ${grafico()}
    <div class="legend"><span><i style="background:${P().vendas}"></i>Vendas</span><span><i style="background:${P().gastos}"></i>Gastos (FSE + pessoal)</span><span><i style="background:${P().rl}"></i>Resultado líquido</span><span><i style="background:${P().caixa};height:2px;vertical-align:3px"></i>Caixa</span></div>
  </div>
  <div class="card scroll">
    <h2>Síntese</h2>
    <p class="hint">Verificação do balanço: ${okBal ? "<span class='badge'>Ativo = Capital Próprio + Passivo em todos os anos</span>" : "<span class='badge bad'>Balanço não fecha — verifique os pressupostos</span>"}</p>
    <table>${anosHead()}<tbody>
      ${linha("Vendas e serviços prestados", R.vendas)}
      ${linha("EBITDA", R.ebitda, "tot")}
      ${linha("Resultado líquido", R.rl, "tot")}
      ${linha("Caixa no fim do ano", R.caixa)}
      ${linha("Capital próprio", R.cp)}
      ${linha("Margem EBITDA", R.rac.margemEbitda, "sub", pct)}
      ${linha("Autonomia financeira", R.rac.autonomia, "sub", pct)}
    </tbody></table>
  </div>`;
}

function grafico(){
  const W=900,H=280,pl=60,pr=60,pt=14,pb=30;
  const gastos = R.fse.map((f,t)=>f+R.pessoal[t]);
  const vals = [...R.vendas, ...gastos, ...R.rl, 0];
  let mx = Math.max(...vals, 1), mn = Math.min(...vals, 0);
  const cmx = Math.max(...R.caixa, 1), cmn = Math.min(...R.caixa, 0);
  const y = v => pt + (mx - v)/(mx - mn)*(H-pt-pb);
  const yc = v => pt + (cmx - v)/(cmx - cmn)*(H-pt-pb);
  const gw = (W-pl-pr)/N, bw = gw/5;
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de vendas, gastos, resultado e caixa">`;
  for (let i=0;i<=4;i++){ const v = mn + (mx-mn)*i/4, yy = y(v);
    s += `<line x1="${pl}" x2="${W-pr}" y1="${yy}" y2="${yy}" stroke="${P().grelha}"/><text x="${pl-8}" y="${yy+4}" font-size="11" text-anchor="end" fill="${P().texto}">${eur(v)}</text>`;
    const cv = cmn + (cmx-cmn)*i/4; s += `<text x="${W-pr+8}" y="${yc(cv)+4}" font-size="11" fill="${P().caixa}">${eur(cv)}</text>`; }
  s += `<line x1="${pl}" x2="${W-pr}" y1="${y(0)}" y2="${y(0)}" stroke="${P().eixo}"/>`;
  const cores = [P().vendas, P().gastos, P().rl], series = [R.vendas, gastos, R.rl];
  for (let t=0;t<N;t++){
    const x0 = pl + gw*t + bw;
    series.forEach((ser,k)=>{ const v = ser[t], ya = y(Math.max(v,0)), yb = y(Math.min(v,0));
      s += `<rect x="${x0+k*bw}" y="${ya}" width="${bw-3}" height="${Math.max(0,yb-ya)}" fill="${cores[k]}" rx="2"><title>${eur(v)} €</title></rect>`; });
    s += `<text x="${pl+gw*t+gw/2}" y="${H-10}" font-size="12" text-anchor="middle" fill="${P().texto}">${R.anos[t]}</text>`;
  }
  s += `<polyline fill="none" stroke="${P().caixa}" stroke-width="2.5" points="${R.caixa.map((c,t)=>`${pl+gw*t+gw/2},${yc(c)}`).join(" ")}"/>`;
  R.caixa.forEach((c,t)=> s += `<circle cx="${pl+gw*t+gw/2}" cy="${yc(c)}" r="4" fill="${P().caixaPonto}" stroke="${P().caixa}" stroke-width="2"><title>Caixa: ${eur(c)} €</title></circle>`);
  return s + "</svg>";
}

function renderDR(){
  $("t-dr").innerHTML = ajuda("dr") + `<div class="card scroll"><h2>Demonstração de Resultados previsional</h2>
  <p class="hint">Valores em euros. Os juros são calculados sobre os saldos no início de cada ano.</p>
  <table>${anosHead()}<tbody>
    ${linha("Vendas e serviços prestados", R.vendas)}
    ${linha("Fornecimentos e serviços externos", neg(R.fse))}
    ${linha("Gastos com o pessoal", neg(R.pessoal))}
    ${linha("&nbsp;&nbsp;Remunerações", neg(R.pessoalBase), "sub")}
    ${linha("&nbsp;&nbsp;Encargos sociais (TSU) e seguro AT", neg(R.tsu.map((v,t)=>v+R.seguroAT[t])), "sub")}
    ${linha("&nbsp;&nbsp;Outros gastos com pessoal (formação, etc.)", neg(R.outrosPessoal), "sub")}
    ${linha("EBITDA", R.ebitda, "tot")}
    ${linha("Depreciações e amortizações", neg(R.depr))}
    ${linha("EBIT (resultado operacional)", R.ebit, "tot")}
    ${linha("Juros e rendimentos obtidos", R.jurosObtidos)}
    ${linha("Juros e gastos suportados", neg(R.jurosSuportados))}
    ${linha("Resultado antes de impostos", R.ebt, "tot")}
    ${linha("IRC", neg(R.irc))}
    ${linha("Derrama municipal", neg(R.derrama))}
    ${linha("Resultado líquido do período", R.rl, "tot")}
    ${linha("Prejuízos fiscais por deduzir (fim do ano)", R.prejReporte, "sub")}
  </tbody></table></div>`;
}

function renderBalanco(){
  const ok = R.check.every(c => Math.abs(c) < 0.5);
  $("t-balanco").innerHTML = ajuda("balanco") + `<div class="card scroll"><h2>Balanço previsional</h2>
  <p class="hint">${ok ? "<span class='badge'>O balanço fecha em todos os anos</span>" : "<span class='badge bad'>Diferença no balanço</span>"}</p>
  <table>${anosHead()}<tbody>
    ${sec("Ativo")}
    ${linha("Ativos fixos líquidos", R.afl)}
    ${linha("Clientes", R.clientes)}
    ${linha("Caixa e depósitos bancários", R.caixa)}
    ${linha("Total do ativo", R.ativo, "tot")}
    ${sec("Capital próprio")}
    ${linha("Capital social e prestações suplementares", R.capitalAcum)}
    ${linha("Reservas legais", R.reservas)}
    ${linha("Resultados transitados", R.resTransitados)}
    ${linha("Resultado líquido do período", R.rl)}
    ${linha("Total do capital próprio", R.cp, "tot")}
    ${sec("Passivo")}
    ${linha("Financiamentos obtidos (médio/longo prazo)", R.empDivida)}
    ${linha("Financiamentos de curto prazo", R.cpNovo)}
    ${linha("Fornecedores", R.fornecedores)}
    ${linha("Estado e outros entes públicos", R.estado)}
    ${linha("Total do passivo", R.passivo, "tot")}
    ${linha("Total capital próprio + passivo", R.cp.map((v,t)=>v+R.passivo[t]), "tot")}
    ${linha("Verificação (ativo − CP − passivo)", R.check, "sub")}
  </tbody></table></div>`;
}

function renderTesouraria(){
  const op = R.rl.map((v,t)=> v + R.depr[t] - R.varFM[t]);
  const fin = R.capitalEntradas.map((v,t)=> v + R.empDesemb[t] - R.empReemb[t] + R.cpNovo[t] - R.cpReemb[t] - R.dividendos[t]);
  $("t-tesouraria").innerHTML = ajuda("tesouraria") + `<div class="card scroll"><h2>Mapa de tesouraria (método indireto)</h2>
  <p class="hint">Se a caixa ficar abaixo do mínimo de segurança, o modelo contrata financiamento de curto prazo, reembolsado no ano seguinte.</p>
  <table>${anosHead()}<tbody>
    ${linha("Caixa no início do ano", R.caixaIni)}
    ${sec("Atividades operacionais")}
    ${linha("Resultado líquido", R.rl)}
    ${linha("+ Depreciações e amortizações", R.depr)}
    ${linha("− Variação do fundo de maneio", neg(R.varFM))}
    ${linha("Fluxo operacional", op, "tot")}
    ${sec("Atividades de investimento")}
    ${linha("− Investimento em ativos fixos", neg(R.capex))}
    ${sec("Atividades de financiamento")}
    ${linha("+ Capital e prestações suplementares", R.capitalEntradas)}
    ${linha("+ Empréstimos obtidos", R.empDesemb)}
    ${linha("− Reembolso de empréstimos", neg(R.empReemb))}
    ${linha("+ Financiamento de curto prazo", R.cpNovo)}
    ${linha("− Reembolso do curto prazo do ano anterior", neg(R.cpReemb))}
    ${linha("− Dividendos", neg(R.dividendos))}
    ${linha("Fluxo de financiamento", fin, "tot")}
    ${linha("Caixa no fim do ano", R.caixa, "tot")}
    ${sec("Fundo de maneio")}
    ${linha("Clientes", R.clientes, "sub")}
    ${linha("Fornecedores", neg(R.fornecedores), "sub")}
    ${linha("Estado (IVA, Segurança Social, IRC a pagar)", neg(R.estado), "sub")}
    ${linha("Fundo de maneio", R.fmTotal)}
  </tbody></table></div>`;
}

function renderAvaliacao(){
  const V = R.val;
  const pb = v => isFinite(v) ? x2(v)+" anos" : "não recupera no período";
  $("t-avaliacao").innerHTML = ajuda("avaliacao") + `
  <div class="kpis">
    <div class="kpi"><div class="l">Custo do capital próprio</div><div class="v">${pct(V.ke)}</div><div class="s">Rf + β × (Rm − Rf) + prémio</div></div>
    <div class="kpi"><div class="l">WACC</div><div class="v">${pct(V.wacc)}</div><div class="s">CP ${pct(V.wE)} · Dívida ${pct(V.wD)}</div></div>
    <div class="kpi"><div class="l">VAL c/ valor residual</div><div class="v">${eur(V.valVR)} €</div><div class="s">TIR ${isFinite(V.tirVR)?pct(V.tirVR):"n.a."} · Payback ${pb(V.pbVR)}</div></div>
    <div class="kpi"><div class="l">VAL c/ perpetuidade</div><div class="v">${eur(V.valPerp)} €</div><div class="s">g = ${pct(V.g)} · TIR ${isFinite(V.tirPerp)?pct(V.tirPerp):"n.a."}</div></div>
  </div>
  <div class="card scroll"><h2>Free cash flow to the firm (ótica do projeto)</h2>
  <p class="hint">O ano 0 não é descontado. TIR "n.a." significa que não há fluxos negativos (sem investimento inicial), pelo que a TIR não existe; o payback é imediato.</p>
  <table>${anosHead()}<tbody>
    ${linha("EBIT", R.ebit)}
    ${linha("− Imposto sobre o EBIT", neg(R.ebit.map(e=> e>0 ? e*(num(S.geral.irc)+num(S.geral.derrama))/100 : 0)))}
    ${linha("+ Depreciações e amortizações", R.depr)}
    ${linha("− Variação do fundo de maneio operacional", neg(R.varFMop))}
    ${linha("− Investimento (CAPEX)", neg(R.capex))}
    ${linha("Free cash flow", R.fcff, "tot")}
    ${linha("Valor residual (ativos fixos + fundo de maneio no último ano)", arr(t=> t===N-1 ? V.vr : 0), "sub")}
    ${linha("Perpetuidade", arr(t=> t===N-1 ? V.perp : 0), "sub")}
    ${linha("Fator de atualização", V.fator, "sub", v=> fDec.format(v).length ? new Intl.NumberFormat("pt-PT",{minimumFractionDigits:3,maximumFractionDigits:3}).format(v) : "")}
    ${linha("Fluxo descontado acumulado (c/ valor residual)", V.descVR)}
    ${linha("Fluxo descontado acumulado (c/ perpetuidade)", V.descPerp)}
  </tbody></table></div>`;
}

function renderRacios(){
  const Q = R.rac;
  $("t-racios").innerHTML = ajuda("racios") + `<div class="card scroll"><h2>Ponto crítico</h2>
  <p class="hint">Custos fixos = FSE marcados como fixos + pessoal + amortizações + juros. Custos variáveis = restantes FSE.</p>
  <table>${anosHead()}<tbody>
    ${linha("Vendas", R.vendas)}
    ${linha("Custos fixos", Q.custosFixos)}
    ${linha("Custos variáveis", Q.custosVar)}
    ${linha("Ponto crítico de vendas (€)", Q.pontoCritico, "tot")}
    ${linha("Ponto crítico em quantidade (ao preço médio)", Q.pcQtd, "", x2)}
    ${linha("Margem de segurança", Q.margemSeg, "", pct)}
  </tbody></table></div>
  <div class="card scroll"><h2>Rácios</h2><table>${anosHead()}<tbody>
    ${sec("Rendibilidade")}
    ${linha("Margem EBITDA", Q.margemEbitda, "", pct)}
    ${linha("Margem operacional", Q.margemOp, "", pct)}
    ${linha("Margem líquida", Q.margemLiq, "", pct)}
    ${linha("Rendibilidade do ativo (EBIT / ativo)", Q.roa, "", pct)}
    ${linha("Rendibilidade do capital próprio (ROE)", Q.roe, "", pct)}
    ${linha("Rotação do ativo", Q.rotacao, "", x2)}
    ${sec("Liquidez e estrutura")}
    ${linha("Liquidez geral", Q.liquidez, "", x2)}
    ${linha("Autonomia financeira", Q.autonomia, "", pct)}
    ${linha("Solvabilidade (CP / passivo)", Q.solvab, "", x2)}
    ${linha("Endividamento", Q.endiv, "", pct)}
    ${linha("Cobertura de juros (EBIT / juros)", Q.cobertura, "", x2)}
  </tbody></table></div>`;
}


/* ---------- sensibilidade, objetivo e cenários ---------- */
const ui = {sensMet:"valVR", gsMet:"rl", gsAno:0, gsAlvo:0, gsVar:"preco", cresc:2, nomeCen:""};
const METRICAS = {
  valVR:["VAL (valor residual)", R => R.val.valVR, true],
  valPerp:["VAL (perpetuidade)", R => R.val.valPerp, true],
  rl:["Resultado líquido do ano", (R,a) => R.rl[a], false],
  rlAcum:["Resultado líquido acumulado", R => sum(R.rl), true],
  ebitda:["EBITDA do ano", (R,a) => R.ebitda[a], false],
  caixaMin:["Caixa mínima no período", R => Math.min(...R.caixa), true],
  caixa:["Caixa no fim do ano", (R,a) => R.caixa[a], false],
  margemSeg:["Margem de segurança do ano (%)", (R,a) => R.rac.margemSeg[a]*100, false]
};
const VARS = {vol:"Volume de vendas", preco:"Preço de venda", fse:"FSE", pessoal:"Remunerações"};
function comSim(over){ const c = Object.assign({}, S, {sim:Object.assign({}, S.sim, over)}); return calcular(c); }
function metrica(Rx, k, a){ const v = METRICAS[k][1](Rx, a); return isFinite(v) ? v : NaN; }

function procurarObjetivo(){
  const k = ui.gsMet, a = +ui.gsAno, alvo = +ui.gsAlvo, v = ui.gsVar;
  const f = x => metrica(comSim({[v]:x}), k, a) - alvo;
  // a métrica é monótona nestas variáveis; procura um intervalo com mudança de sinal
  const pts = [-95,-75,-50,-25,0,25,50,100,200,400,800];
  let lo=null, hi=null;
  for (let i=0;i<pts.length-1;i++){ const a1=f(pts[i]), a2=f(pts[i+1]); if (isFinite(a1)&&isFinite(a2)&&a1*a2<=0){ lo=pts[i]; hi=pts[i+1]; break; } }
  if (lo===null) return null;
  let flo = f(lo);
  for (let i=0;i<80;i++){ const mid=(lo+hi)/2, fm=f(mid); if (flo*fm<=0) hi=mid; else { lo=mid; flo=fm; } }
  return (lo+hi)/2;
}

function tornado(){
  const base = metrica(R, ui.sensMet, +ui.gsAno);
  const testes = [["vol","Volume ±10%",10],["preco","Preço ±10%",10],["fse","FSE ±10%",10],["pessoal","Remunerações ±10%",10],["risco","Prémio de risco ±2 pp",2]];
  const rows = testes.map(([k,l,d]) => {
    const cur = num(S.sim[k]);
    const lo = metrica(comSim({[k]:cur-d}), ui.sensMet, +ui.gsAno) - base, hi = metrica(comSim({[k]:cur+d}), ui.sensMet, +ui.gsAno) - base;
    return {l, lo, hi, amp: Math.abs(hi-lo)};
  }).sort((a,b)=>b.amp-a.amp);
  const mx = Math.max(1, ...rows.map(r=>Math.max(Math.abs(r.lo),Math.abs(r.hi))));
  const W=1200, rh=30, lw=200, cx = lw + (W-lw)/2, sc = (W-lw)/2 - 80;
  let s = `<svg class="chart" viewBox="0 0 ${W} ${rows.length*rh+30}" role="img" aria-label="Gráfico de tornado">`;
  s += `<line x1="${cx}" x2="${cx}" y1="0" y2="${rows.length*rh}" stroke="${P().eixo}"/>`;
  rows.forEach((r,i)=>{ const y=i*rh+6;
    s += `<text x="${lw-10}" y="${y+15}" font-size="12.5" text-anchor="end" fill="${P().tinta}">${r.l}</text>`;
    [[r.lo,"−",P().desce],[r.hi,"+",P().sobe]].forEach(([v,sg,c])=>{ if(!isFinite(v)) return; const w=Math.abs(v)/mx*sc, x = v<0 ? cx-w : cx;
      s += `<rect x="${x}" y="${y}" width="${Math.max(1,w)}" height="20" fill="${c}" opacity="${sg==="+"?0.85:0.75}" rx="2"><title>${sg} : ${eur(v)}</title></rect>`;
      s += `<text x="${v<0? x-6 : x+w+6}" y="${y+14}" font-size="11.5" text-anchor="${v<0?"end":"start"}" fill="${P().texto}">${v>0?"+":""}${eur(v)}</text>`; });
  });
  s += `<text x="${cx}" y="${rows.length*rh+20}" font-size="11.5" text-anchor="middle" fill="${P().texto}">Variação face ao valor atual (${eur(base)})</text>`;
  return s + `</svg><div class="legend"><span><i style="background:${P().desce}"></i>Variável a descer</span><span><i style="background:${P().sobe}"></i>Variável a subir</span></div>`;
}

function renderAnalise(){
  if (tabAtual !== "analise") { renderAnalise.sujo = true; return; }
  renderAnalise.sujo = false;
  const passos = [-20,-10,0,10,20], cv = num(S.sim.vol), cp = num(S.sim.preco);
  const grid = passos.map(dp => passos.map(dv => metrica(comSim({vol:cv+dv, preco:cp+dp}), ui.sensMet, +ui.gsAno)));
  const flat = grid.flat().filter(isFinite), mn = Math.min(...flat), mx = Math.max(...flat);
  const cor = v => { if (!isFinite(v)) return P().vazio; const t = mx>mn ? (v-mn)/(mx-mn) : .5; return v < 0 ? P().heatNeg(t) : P().heatPos(t); };
  const optsMet = Object.entries(METRICAS).map(([k,[l]])=>`<option value="${k}"${k===ui.sensMet?" selected":""}>${l}</option>`).join("");
  const optsGs = Object.entries(METRICAS).map(([k,[l]])=>`<option value="${k}"${k===ui.gsMet?" selected":""}>${l}</option>`).join("");
  const optsAno = R.anos.map((a,t)=>`<option value="${t}"${t===+ui.gsAno?" selected":""}>${a}</option>`).join("");
  const optsVar = Object.entries(VARS).map(([k,l])=>`<option value="${k}"${k===ui.gsVar?" selected":""}>${l}</option>`).join("");
  const precisaAno = !METRICAS[ui.sensMet][2] || !METRICAS[ui.gsMet][2];
  const cen = S.cenarios.map((c,i)=>{ let Rc; try { Rc = calcular(normalizar(c.dados)); } catch(e){ return ""; }
    return `<tr><td class="lbl">${esc(c.nome)}</td><td>${eur(Rc.vendas[0])}</td><td>${eur(Rc.rl[0])}</td><td>${eur(Rc.rl[Math.min(3,N-1)])}</td><td>${eur(Math.min(...Rc.caixa))}</td><td>${eur(Rc.val.valVR)}</td><td>${isFinite(Rc.val.tirVR)?pct(Rc.val.tirVR):"n.a."}</td>
      <td style="white-space:nowrap"><button class="link" data-cen-load="${i}">Carregar</button><button class="link" data-cen-upd="${i}" title="Substituir pelo plano atual">Atualizar</button><button class="x" data-cen-del="${i}" title="Apagar">×</button></td></tr>`; }).join("");
  $("t-analise").innerHTML = ajuda("analise") + `
  <div class="card"><h2>Procurar objetivo</h2>
    <p class="hint">Calcula quanto uma variável tem de mudar para atingir um valor (ex.: que preço dá resultado líquido zero no primeiro ano?).</p>
    <div class="flex">
      <label class="f">Indicador<select data-ui="gsMet">${optsGs}</select></label>
      <label class="f">Ano<select data-ui="gsAno">${optsAno}</select></label>
      <label class="f">Valor-alvo<input type="number" step="any" data-ui="gsAlvo" value="${ui.gsAlvo}"></label>
      <label class="f">Variável a ajustar<select data-ui="gsVar">${optsVar}</select></label>
      <button class="primary" id="gsCalc">Calcular</button>
    </div>
    <div class="res" id="gsRes"></div></div>

  <div class="card scroll"><h2>Sensibilidade: volume × preço</h2>
    <p class="hint">Cada célula recalcula o plano completo. Clique numa célula para a aplicar no simulador. O centro (contorno escuro) é a situação atual.</p>
    <div class="flex" style="margin-bottom:10px"><label class="f">Indicador<select data-ui="sensMet">${optsMet}</select></label>
      ${precisaAno?`<label class="f">Ano<select data-ui="gsAno">${optsAno}</select></label>`:""}</div>
    <table class="heat"><thead><tr><th>Preço ↓ / Volume →</th>${passos.map(d=>`<th>${d>0?"+":""}${d}%</th>`).join("")}</tr></thead><tbody>
    ${grid.map((row,i)=>`<tr><th>${passos[i]>0?"+":""}${passos[i]}%</th>${row.map((v,j)=>`<td class="${i===2&&j===2?"base":""}" style="background:${cor(v)}" data-heat="${passos[j]},${passos[i]}" title="Volume ${passos[j]>0?"+":""}${passos[j]}%, preço ${passos[i]>0?"+":""}${passos[i]}%">${ui.sensMet==="margemSeg"? x2(v)+"%" : eur(v)}</td>`).join("")}</tr>`).join("")}
    </tbody></table></div>

  <div class="card"><h2>Que variável pesa mais?</h2>
    <p class="hint">Impacto no indicador "${METRICAS[ui.sensMet][0]}"${METRICAS[ui.sensMet][2]?"":" ("+R.anos[+ui.gsAno]+")"} de uma variação de cada pressuposto, mantendo os restantes.</p>
    ${tornado()}</div>

  <div class="card scroll"><h2>Cenários</h2>
    <p class="hint">Guarde versões do plano e compare-as lado a lado. Os cenários são incluídos no ficheiro JSON quando usa "Guardar".</p>
    <div class="flex" style="margin-bottom:10px"><label class="f">Nome do cenário<input type="text" data-ui="nomeCen" value="${esc(ui.nomeCen)}" placeholder="ex.: Preço 700 €/dia"></label><button id="cenGuardar">Guardar plano atual como cenário</button></div>
    ${S.cenarios.length ? `<table><thead><tr><th>Cenário</th><th>Vendas ${R.anos[0]}</th><th>RL ${R.anos[0]}</th><th>RL ${R.anos[Math.min(3,N-1)]}</th><th>Caixa mínima</th><th>VAL</th><th>TIR</th><th></th></tr></thead><tbody>
      <tr class="sub"><td class="lbl"><b>Plano atual${simAtivo()?" (com simulação)":""}</b></td><td>${eur(R.vendas[0])}</td><td>${eur(R.rl[0])}</td><td>${eur(R.rl[Math.min(3,N-1)])}</td><td>${eur(Math.min(...R.caixa))}</td><td>${eur(R.val.valVR)}</td><td>${isFinite(R.val.tirVR)?pct(R.val.tirVR):"n.a."}</td><td></td></tr>
      ${cen}</tbody></table>` : `<p class="note">Ainda não há cenários guardados.</p>`}</div>`;
  decorarTudo();
}


/* ---------- simulação de Monte Carlo ---------- */
// gerador pseudo-aleatório com semente (resultados reproduzíveis)
function rng(seed){ let a = (seed >>> 0) || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function triangular(u, a, c, b){ if (b <= a) return c; c = Math.min(b, Math.max(a, c)); const f = (c-a)/(b-a); return u < f ? a + Math.sqrt(u*(b-a)*(c-a)) : b - Math.sqrt((1-u)*(b-a)*(b-c)); }
function normal(r){ let u = 0, v = 0; while (u === 0) u = r(); while (v === 0) v = r(); return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v); }
function percentil(ord, p){ if (!ord.length) return NaN; const i = (ord.length-1)*p, lo = Math.floor(i), hi = Math.ceil(i); return ord[lo] + (ord[hi]-ord[lo])*(i-lo); }
const MC_VARS = [["vol","Volume de vendas"],["preco","Preço de venda"],["fse","Fornecimentos e serviços externos"],["pessoal","Remunerações"]];
const MC_METRICAS = {
  valVR:["VAL (valor residual)", o => o.valVR, false],
  valPerp:["VAL (perpetuidade)", o => o.valPerp, false],
  rlAcum:["Resultado líquido acumulado", o => o.rlAcum, false],
  caixaMin:["Caixa mínima no período", o => o.caixaMin, false],
  rl:["Resultado líquido do ano", (o,a) => o.rl[a], true],
  vendas:["Vendas do ano", (o,a) => o.vendas[a], true],
  caixa:["Caixa no fim do ano", (o,a) => o.caixa[a], true]
};
const mcEstado = {res:null, aCorrer:false, cancelar:false, snap:null};

function mcCorrer(){
  if (mcEstado.aCorrer) return;
  const C = S.mc, n = Math.max(100, Math.min(20000, Math.round(num(C.n)) || 2000));
  const r = rng(Math.round(num(C.semente)) || 1);
  const base = JSON.parse(JSON.stringify(S)); base.cenarios = [];
  const amostras = [];
  mcEstado.aCorrer = true; mcEstado.cancelar = false; mcEstado.snap = snap();
  const t0 = performance.now();
  const lote = () => {
    const fim = Math.min(n, amostras.length + 400);
    for (let i = amostras.length; i < fim; i++){
      const d = {};
      MC_VARS.forEach(([k]) => { const v = C[k]; d[k] = triangular(r(), num(v.min), num(v.moda), num(v.max)); });
      const anual = k => arr(() => Math.max(-90, normal(r)*num(C.anual[k])));
      base.sim = {vol: num(S.sim.vol)+d.vol, preco: num(S.sim.preco)+d.preco, fse: num(S.sim.fse)+d.fse, pessoal: num(S.sim.pessoal)+d.pessoal, risco: num(S.sim.risco),
        anoVol: num(C.anual.vol) ? anual("vol") : null, anoPreco: num(C.anual.preco) ? anual("preco") : null, anoFse: num(C.anual.fse) ? anual("fse") : null};
      const Rx = calcular(base);
      amostras.push({d, valVR:Rx.val.valVR, valPerp:Rx.val.valPerp, rlAcum:sum(Rx.rl), caixaMin:Math.min(...Rx.caixa),
        rl:Rx.rl.slice(), vendas:Rx.vendas.slice(), caixa:Rx.caixa.slice(), credito:Rx.cpNovo.some(v=>v>0.5)});
    }
    const barra = $("mcBarra"); if (barra){ barra.style.width = (100*amostras.length/n).toFixed(1)+"%"; $("mcProg").textContent = `${amostras.length.toLocaleString("pt-PT")} de ${n.toLocaleString("pt-PT")} simulações`; }
    if (amostras.length < n && !mcEstado.cancelar) { setTimeout(lote, 0); return; }
    mcEstado.aCorrer = false;
    mcEstado.res = {amostras, n:amostras.length, ms: performance.now()-t0, anos:R.anos.slice()};
    renderMonteCarlo();
    toast(`${amostras.length.toLocaleString("pt-PT")} simulações concluídas`);
  };
  renderMonteCarlo();
  setTimeout(lote, 20);
}

function mcHistograma(vals, titulo){
  const ord = Float64Array.from(vals.filter(isFinite)).sort();
  if (!ord.length) return `<p class="note">Sem valores válidos para este indicador.</p>`;
  const mn = ord[0], mx = ord[ord.length-1], nb = 40;
  const w = (mx - mn) / nb || 1, cont = new Array(nb).fill(0);
  ord.forEach(v => cont[Math.min(nb-1, Math.floor((v-mn)/w))]++);
  const cmax = Math.max(...cont), W=1100, H=300, pl=50, pr=50, pt=24, pb=36, iw=W-pl-pr, ih=H-pt-pb;
  const x = v => pl + (v-mn)/(mx-mn || 1)*iw, y = c => pt + ih - c/cmax*ih;
  const media = ord.reduce((s,v)=>s+v,0)/ord.length, p5 = percentil(ord,.05), p50 = percentil(ord,.5), p95 = percentil(ord,.95);
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Histograma: ${esc(titulo)}">`;
  for (let i=0;i<=4;i++){ const yy = pt + ih*i/4; s += `<line x1="${pl}" x2="${W-pr}" y1="${yy}" y2="${yy}" stroke="${P().grelha}"/><text x="${W-pr+8}" y="${yy+4}" font-size="11" fill="${P().texto}">${100-25*i}%</text>`; }
  cont.forEach((c,i) => { const a = mn + i*w, bx = x(a), bw = Math.max(1, iw/nb - 2), neg = a + w/2 < 0;
    s += `<rect x="${bx+1}" y="${y(c)}" width="${bw}" height="${pt+ih-y(c)}" fill="${neg ? P().neg : P().vendas}" opacity="${neg?.75:.85}" rx="1.5"><title>${eur(a)} a ${eur(a+w)} €: ${c} simulações (${pct(c/ord.length)})</title></rect>`; });
  // curva acumulada
  const pts = []; for (let i=0;i<=60;i++){ const v = mn + (mx-mn)*i/60; let k = 0, lo2 = 0, hi2 = ord.length; while (lo2 < hi2){ const mid = (lo2+hi2)>>1; if (ord[mid] <= v) lo2 = mid+1; else hi2 = mid; } k = lo2; pts.push(`${x(v)},${pt + ih - k/ord.length*ih}`); }
  s += `<polyline fill="none" stroke="${P().acum}" stroke-width="2.5" points="${pts.join(" ")}"/>`;
  if (mn < 0 && mx > 0) s += `<line x1="${x(0)}" x2="${x(0)}" y1="${pt-6}" y2="${pt+ih}" stroke="${P().neg}" stroke-width="1.5" stroke-dasharray="4 3"/><text x="${x(0)+4}" y="${pt-10}" font-size="11" fill="${P().neg}">0</text>`;
  [[p5,"P5"],[p50,"Mediana"],[p95,"P95"]].forEach(([v,l]) => { s += `<line x1="${x(v)}" x2="${x(v)}" y1="${pt}" y2="${pt+ih}" stroke="${P().mediana}" stroke-width="1" stroke-dasharray="${l==="Mediana"?"":"2 3"}"/><text x="${x(v)}" y="${pt+ih+14}" font-size="11" text-anchor="middle" fill="${P().tinta}">${l}</text>`; });
  for (let i=0;i<=5;i++){ const v = mn + (mx-mn)*i/5; s += `<text x="${x(v)}" y="${H-6}" font-size="11" text-anchor="middle" fill="${P().texto}">${eur(v)}</text>`; }
  s += `</svg><div class="legend"><span><i style="background:${P().vendas}"></i>Frequência</span><span><i style="background:${P().neg}"></i>Valores negativos</span><span><i style="background:${P().acum};height:3px;vertical-align:3px"></i>Probabilidade acumulada (eixo à direita)</span><span>Média: <b>${eur(media)} €</b></span><span>P5: ${eur(p5)} € · P95: ${eur(p95)} €</span></div>`;
  return s;
}

function mcLeque(key){
  const A = mcEstado.res.amostras, anos = mcEstado.res.anos;
  const q = anos.map((_,t) => { const ord = Float64Array.from(A.map(o => o[key][t])).sort(); return [.05,.25,.5,.75,.95].map(p => percentil(ord,p)); });
  const det = key === "rl" ? R.rl : key === "caixa" ? R.caixa : R.vendas;
  const todos = q.flat().concat(det, [0]), mx = Math.max(...todos), mn = Math.min(...todos);
  const W=1100, H=300, pl=70, pr=30, pt=16, pb=30, iw=W-pl-pr, ih=H-pt-pb;
  const x = t => pl + iw*t/(anos.length-1), y = v => pt + (mx-v)/(mx-mn || 1)*ih;
  const area = (i,j) => q.map((v,t)=>`${x(t)},${y(v[j])}`).join(" ") + " " + q.map((v,t)=>[t,v]).reverse().map(([t,v])=>`${x(t)},${y(v[i])}`).join(" ");
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de leque">`;
  for (let i=0;i<=4;i++){ const v = mn + (mx-mn)*i/4; s += `<line x1="${pl}" x2="${W-pr}" y1="${y(v)}" y2="${y(v)}" stroke="${P().grelha}"/><text x="${pl-8}" y="${y(v)+4}" font-size="11" text-anchor="end" fill="${P().texto}">${eur(v)}</text>`; }
  if (mn < 0) s += `<line x1="${pl}" x2="${W-pr}" y1="${y(0)}" y2="${y(0)}" stroke="${P().neg}" stroke-dasharray="4 3"/>`;
  s += `<polygon points="${area(0,4)}" fill="${P().banda1}"/><polygon points="${area(1,3)}" fill="${P().banda2}"/>`;
  s += `<polyline fill="none" stroke="${P().mediana}" stroke-width="2.5" points="${q.map((v,t)=>`${x(t)},${y(v[2])}`).join(" ")}"/>`;
  s += `<polyline fill="none" stroke="${P().acum}" stroke-width="2" stroke-dasharray="6 4" points="${det.map((v,t)=>`${x(t)},${y(v)}`).join(" ")}"/>`;
  anos.forEach((a,t) => { s += `<circle cx="${x(t)}" cy="${y(q[t][2])}" r="3.5" fill="${P().mediana}"><title>${a}: mediana ${eur(q[t][2])} € · P5 ${eur(q[t][0])} € · P95 ${eur(q[t][4])} €</title></circle><text x="${x(t)}" y="${H-8}" font-size="12" text-anchor="middle" fill="${P().texto}">${a}</text>`; });
  s += `</svg><div class="legend"><span><i style="background:${P().banda1}"></i>P5–P95 (90% das simulações)</span><span><i style="background:${P().banda2}"></i>P25–P75 (50%)</span><span><i style="background:${P().mediana};height:3px;vertical-align:3px"></i>Mediana</span><span><i style="background:${P().acum};height:3px;vertical-align:3px"></i>Plano determinístico</span></div>`;
  const linhas = [["P5",0],["P25",1],["Mediana",2],["P75",3],["P95",4]].map(([l,i]) => linha(l, q.map(v=>v[i]), i===2?"tot":""));
  return {svg:s, tabela:`<table>${anosHead()}<tbody>${linhas.join("")}${linha("Plano determinístico", det, "sub")}</tbody></table>`};
}

function mcCorrelacoes(chave, ano){
  const A = mcEstado.res.amostras, f = MC_METRICAS[chave][1];
  const ys = A.map(o => f(o, ano)), ok = ys.map(isFinite);
  const corr = (xs) => { const xv = [], yv = []; xs.forEach((v,i)=>{ if (ok[i]){ xv.push(v); yv.push(ys[i]); } });
    const n = xv.length; if (n < 3) return NaN; const mx = sum(xv)/n, my = sum(yv)/n; let sxy=0, sxx=0, syy=0;
    for (let i=0;i<n;i++){ const a = xv[i]-mx, b = yv[i]-my; sxy += a*b; sxx += a*a; syy += b*b; } return sxx && syy ? sxy/Math.sqrt(sxx*syy) : NaN; };
  const rows = MC_VARS.map(([k,l]) => ({l, c: corr(A.map(o => o.d[k]))})).filter(r => isFinite(r.c)).sort((a,b)=>Math.abs(b.c)-Math.abs(a.c));
  const W=1100, rh=30, lw=260, cx = lw + (W-lw)/2, sc = (W-lw)/2 - 60;
  let s = `<svg class="chart" viewBox="0 0 ${W} ${rows.length*rh+28}" role="img" aria-label="Correlação das incertezas com o indicador">`;
  s += `<line x1="${cx}" x2="${cx}" y1="0" y2="${rows.length*rh}" stroke="${P().eixo}"/>`;
  rows.forEach((r,i) => { const yy = i*rh+5, w = Math.abs(r.c)*sc, xx = r.c < 0 ? cx-w : cx;
    s += `<text x="${lw-10}" y="${yy+15}" font-size="12.5" text-anchor="end" fill="${P().tinta}">${r.l}</text><rect x="${xx}" y="${yy}" width="${Math.max(1,w)}" height="20" rx="2" fill="${r.c<0?P().desce:P().sobe}"/>`;
    s += `<text x="${r.c<0? xx-6 : xx+w+6}" y="${yy+14}" font-size="11.5" text-anchor="${r.c<0?"end":"start"}" fill="${P().texto}">${fDec.format(r.c)}</text>`; });
  s += `<text x="${cx}" y="${rows.length*rh+20}" font-size="11.5" text-anchor="middle" fill="${P().texto}">Correlação com "${MC_METRICAS[chave][0]}" (−1 a +1)</text></svg>`;
  return s;
}

function renderMonteCarlo(){
  if (tabAtual !== "montecarlo") return;
  const C = S.mc, res = mcEstado.res, aCorrer = mcEstado.aCorrer;
  const desatual = res && mcEstado.snap !== snap();
  const linhaVar = ([k,l]) => `<tr><td class="lbl">${l}</td>
    <td>${`<input type="number" step="any" data-mc="${k}.min" value="${num(C[k].min)}">`}</td><td><input type="number" step="any" data-mc="${k}.moda" value="${num(C[k].moda)}"></td><td><input type="number" step="any" data-mc="${k}.max" value="${num(C[k].max)}"></td>
    <td>${k==="pessoal" ? '<span class="note">—</span>' : `<input type="number" step="any" min="0" data-mc="anual.${k}" value="${num(C.anual[k])}">`}</td></tr>`;
  const optsMet = Object.entries(MC_METRICAS).map(([k,[l]])=>`<option value="${k}"${k===C.metrica?" selected":""}>${l}</option>`).join("");
  const optsAno = R.anos.map((a,t)=>`<option value="${t}"${t===+C.ano?" selected":""}>${a}</option>`).join("");
  let out = "";
  if (aCorrer) out = `<div class="card"><h2>A simular…</h2><div class="prog"><div id="mcBarra"></div></div><p class="note" id="mcProg">A preparar</p><button id="mcCancelar">Cancelar</button></div>`;
  else if (!res) out = `<div class="card"><p class="note" style="margin:0">Defina as incertezas acima e carregue em <b>Correr simulação</b>.</p></div>`;
  else {
    const A = res.amostras, n = A.length, ano = +C.ano, metD = MC_METRICAS[C.metrica];
    const prob = f => A.filter(f).length / n;
    const ordVal = Float64Array.from(A.map(o=>o.valVR).filter(isFinite)).sort();
    const vals = A.map(o => metD[1](o, ano));
    const kpi = (l,v,s,cls) => `<div class="kpi"><div class="l">${l}</div><div class="v ${cls||""}">${v}</div>${s?`<div class="s">${s}</div>`:""}</div>`;
    const pVal = prob(o => o.valVR > 0), pRl1 = prob(o => o.rl[0] < 0), pCred = prob(o => o.credito), pAcum = prob(o => o.rlAcum < 0);
    const leque = mcLeque(C.leque);
    out = `
    ${desatual ? `<div class="res on bad" style="margin:0 0 14px">Os pressupostos mudaram desde a última simulação. <button class="link" id="mcCorrer2">Correr novamente</button></div>` : ""}
    <div class="kpis">
      ${kpi("Probabilidade de VAL positivo", pct(pVal), "VAL com valor residual", pVal >= .8 ? "up" : pVal < .5 ? "dn" : "")}
      ${kpi("VAL esperado (média)", eur(sum(Array.from(ordVal))/ordVal.length)+" €", `P5 ${eur(percentil(ordVal,.05))} € · P95 ${eur(percentil(ordVal,.95))} €`)}
      ${kpi("Prejuízo no 1.º ano ("+R.anos[0]+")", pct(pRl1), "Probabilidade de resultado líquido negativo", pRl1 > .5 ? "dn" : "")}
      ${kpi("Precisa de crédito de curto prazo", pct(pCred), "Caixa abaixo do mínimo de segurança em algum ano", pCred > .25 ? "dn" : "")}
      ${kpi("Prejuízo acumulado no período", pct(pAcum), "Soma dos resultados líquidos < 0", pAcum > .1 ? "dn" : "")}
    </div>
    <div class="card"><h2>Distribuição: ${metD[0]}${metD[2] ? " ("+R.anos[ano]+")" : ""}</h2>
      <p class="hint">${n.toLocaleString("pt-PT")} simulações em ${fDec.format(res.ms/1000)} s. Passe o rato pelas barras para ver cada intervalo.</p>
      <div class="flex" style="margin-bottom:10px"><label class="f">Indicador<select data-mcui="metrica">${optsMet}</select></label>
        ${metD[2] ? `<label class="f">Ano<select data-mcui="ano">${optsAno}</select></label>` : ""}</div>
      ${mcHistograma(vals, metD[0])}</div>
    <div class="card scroll"><h2>Intervalos ao longo do tempo</h2>
      <p class="hint">Faixas de resultados possíveis em cada ano, comparadas com o plano determinístico (sem incerteza).</p>
      <div class="flex" style="margin-bottom:10px"><label class="f">Indicador<select data-mcui="leque">
        <option value="rl"${C.leque==="rl"?" selected":""}>Resultado líquido</option><option value="caixa"${C.leque==="caixa"?" selected":""}>Caixa no fim do ano</option><option value="vendas"${C.leque==="vendas"?" selected":""}>Vendas</option></select></label></div>
      ${leque.svg}${leque.tabela}</div>
    <div class="card"><h2>Que incerteza mais pesa no resultado?</h2>
      <p class="hint">Correlação entre o valor sorteado de cada variável e o indicador escolhido acima. Quanto maior a barra, mais essa incerteza explica a variação.</p>
      ${mcCorrelacoes(C.metrica, ano)}
      <div class="row-actions"><button id="mcCSV">Descarregar as simulações (CSV)</button></div></div>`;
  }
  $("t-montecarlo").innerHTML = ajuda("montecarlo") + `
  <div class="card"><h2>Simulação de Monte Carlo</h2>
    <p class="hint">O plano é recalculado milhares de vezes. Em cada simulação, cada variável é sorteada numa distribuição triangular (mínimo, mais provável, máximo), em % face aos pressupostos e ao simulador. A volatilidade anual acrescenta uma variação aleatória diferente em cada ano.</p>
    <div class="scroll"><table class="in mcvars"><thead><tr><th>Variável</th><th>Mínimo (%)</th><th>Mais provável (%)</th><th>Máximo (%)</th><th>Volatilidade anual (σ, %)</th></tr></thead>
      <tbody>${MC_VARS.map(linhaVar).join("")}</tbody></table></div>
    <div class="flex" style="margin-top:12px">
      <label class="f">Nº de simulações<select data-mcui="n">${[500,1000,2000,5000,10000].map(v=>`<option value="${v}"${v===+C.n?" selected":""}>${v.toLocaleString("pt-PT")}</option>`).join("")}</select></label>
      <label class="f">Semente aleatória<input type="number" step="1" data-mc="semente" value="${num(C.semente)}"></label>
      <button class="primary" id="mcCorrer"${aCorrer?" disabled":""}>Correr simulação</button>
      <button id="mcNovaSemente" title="Nova semente aleatória e correr">Nova semente</button>
    </div>
    <p class="note" style="margin-top:8px">A mesma semente dá sempre os mesmos resultados, para poder comparar alterações aos pressupostos.</p></div>
  ${out}`;
  decorarTudo();
}

/* ---------- pressupostos (entradas) ---------- */
function inp(path, val, cls, type){
  type = type || "number";
  return `<input type="${type}" class="${cls||""}" data-path="${path}" value="${esc(val)}"${type==="number"?' step="any"':""}>`;
}
function campo(lbl, path, val, sufixo){
  return `<label class="f">${lbl}${sufixo?` <span class="note">(${sufixo})</span>`:""}${inp(path, val)}</label>`;
}
function anosHeadIn(primeira, extra){ return `<thead><tr><th>${primeira}</th>${extra||""}${R.anos.map(a=>`<th>${a}</th>`).join("")}<th></th></tr></thead>`; }
function linhaAnos(path, vals){ return vals.map((v,t)=>`<td>${inp(path+"."+t, v)}${t===0?`<button class="fill" data-fill="${path}" title="Preencher os anos seguintes a partir deste valor, com o crescimento indicado no topo">⇢</button>`:""}</td>`).join(""); }
function selAno(path, val){ return `<select data-path="${path}" data-num="1">${R.anos.map((a,t)=>`<option value="${t}"${t===num(val)?" selected":""}>${a}</option>`).join("")}</select>`; }

function renderPressupostos(){
  const g = S.geral;
  $("t-pressupostos").innerHTML = ajuda("pressupostos") + `
  <div class="card"><h2>Identificação e calendário</h2><p class="hint">O ano 0 é o primeiro ano de atividade. Os campos amarelos são editáveis; tudo é recalculado automaticamente e guardado neste navegador. O botão ⇢ junto ao primeiro ano preenche os anos seguintes com o crescimento indicado.</p>
    <div class="grid2">
      <label class="f">Empresa${inp("meta.empresa", S.meta.empresa, "", "text")}</label>
      <label class="f">Projeto${inp("meta.projeto", S.meta.projeto, "", "text")}</label>
      ${campo("Ano de início (ano 0)","meta.anoInicio",S.meta.anoInicio)}
      ${campo("Meses de atividade no ano 0","meta.mesesAno0",S.meta.mesesAno0,"1–12")}
      <label class="f">Crescimento anual para o botão ⇢ <span class="note">(%)</span><input type="number" step="any" data-ui="cresc" value="${ui.cresc}"></label>
    </div></div>

  <div class="card scroll"><h2>Vendas e serviços prestados</h2><p class="hint">Quantidade × preço unitário, sem IVA. Para serviços, a quantidade pode ser dias, horas ou projetos.</p>
    <table class="in">${anosHeadIn("Linha de receita",'<th></th>')}<tbody>
    ${S.vendas.map((v,i)=>`
      <tr><td rowspan="2">${inp(`vendas.${i}.nome`, v.nome, "name", "text")}</td><td class="note">Quantidade</td>${linhaAnos(`vendas.${i}.qtd`, v.qtd)}<td rowspan="2"><button class="x" data-del="vendas.${i}" title="Remover">×</button></td></tr>
      <tr><td class="note">Preço (€)</td>${linhaAnos(`vendas.${i}.preco`, v.preco)}</tr>`).join("")}
    </tbody></table>
    <div class="row-actions"><button class="link" data-add="vendas">+ Linha de receita</button></div></div>

  <div class="card scroll"><h2>Fornecimentos e serviços externos (FSE)</h2><p class="hint">Valores anuais sem IVA. Desmarque "Fixo" para custos que variam com as vendas (ex.: subcontratação, comissões).</p>
    <table class="in">${anosHeadIn("Rubrica","<th>Fixo</th>")}<tbody>
    ${S.fse.map((f,i)=>`<tr><td>${inp(`fse.${i}.nome`, f.nome, "name", "text")}</td><td style="text-align:center"><input type="checkbox" data-path="fse.${i}.fixo"${f.fixo?" checked":""}></td>${linhaAnos(`fse.${i}.valores`, f.valores)}<td><button class="x" data-del="fse.${i}" title="Remover">×</button></td></tr>`).join("")}
    <tr class="tot"><td>Total FSE</td><td></td>${R.fse.map(v=>`<td>${eur(v)}</td>`).join("")}<td></td></tr>
    </tbody></table>
    <div class="row-actions"><button class="link" data-add="fse">+ Rubrica</button></div></div>

  <div class="card scroll"><h2>Pessoal</h2><p class="hint">Número de pessoas por ano, remuneração bruta mensal e nº de meses pagos (14 inclui subsídios de férias e Natal). No ano 0 é proporcional aos meses de atividade.</p>
    <table class="in"><thead><tr><th>Função</th><th>Bruto/mês</th><th>Meses</th>${R.anos.map(a=>`<th>${a}</th>`).join("")}<th></th></tr></thead><tbody>
    ${S.pessoal.map((p,i)=>`<tr><td>${inp(`pessoal.${i}.nome`, p.nome, "name", "text")}</td><td>${inp(`pessoal.${i}.salario`, p.salario)}</td><td>${inp(`pessoal.${i}.meses`, p.meses, "small")}</td>${linhaAnos(`pessoal.${i}.n`, p.n)}<td><button class="x" data-del="pessoal.${i}" title="Remover">×</button></td></tr>`).join("")}
    <tr><td colspan="3">Outros gastos com pessoal (formação, HST…) €/ano</td>${linhaAnos("outrosPessoal", S.outrosPessoal)}<td></td></tr>
    <tr class="tot"><td colspan="3">Total gastos com pessoal</td>${R.pessoal.map(v=>`<td>${eur(v)}</td>`).join("")}<td></td></tr>
    </tbody></table>
    <div class="row-actions"><button class="link" data-add="pessoal">+ Função</button></div></div>

  <div class="card"><h2>Fiscalidade, encargos e prazos</h2>
    <div class="grid2">
      ${campo("Taxa de IRC","geral.irc",g.irc,"%; PME: 15% até 50.000 € de matéria coletável")}
      ${campo("Derrama municipal","geral.derrama",g.derrama,"%")}
      ${campo("TSU entidade empregadora","geral.tsu",g.tsu,"%")}
      ${campo("TSU trabalhador","geral.ssTrab",g.ssTrab,"%; só afeta a tesouraria")}
      ${campo("Seguro de acidentes de trabalho","geral.seguroAT",g.seguroAT,"% das remunerações")}
      ${campo("IVA nas vendas","geral.ivaVendas",g.ivaVendas,"%")}
      ${campo("IVA nas compras","geral.ivaCompras",g.ivaCompras,"%")}
      ${campo("Prazo médio de recebimento","geral.pmr",g.pmr,"dias")}
      ${campo("Prazo médio de pagamento","geral.pmp",g.pmp,"dias")}
      ${campo("Reserva legal","geral.reservaLegal",g.reservaLegal,"% do resultado")}
      ${campo("Dividendos","geral.dividendos",g.dividendos,"% do resultado do ano anterior")}
    </div><p class="note" style="margin-top:10px">Prejuízos fiscais: reporte sem limite temporal, dedução até 65% do lucro tributável.</p></div>

  <div class="card scroll"><h2>Investimento em ativos fixos (CAPEX)</h2><p class="hint">Amortização em linha reta, ano completo a partir do ano de aquisição. Valores sem IVA.</p>
    <table class="in"><thead><tr><th>Ativo</th><th>Ano</th><th>Valor (€)</th><th>Vida útil (anos)</th><th></th></tr></thead><tbody>
    ${S.capex.length ? S.capex.map((c,i)=>`<tr><td>${inp(`capex.${i}.nome`, c.nome, "name", "text")}</td><td>${selAno(`capex.${i}.ano`, c.ano)}</td><td>${inp(`capex.${i}.valor`, c.valor)}</td><td>${inp(`capex.${i}.vida`, c.vida, "small")}</td><td><button class="x" data-del="capex.${i}" title="Remover">×</button></td></tr>`).join("") : `<tr><td colspan="5" class="note">Sem investimento em ativos fixos.</td></tr>`}
    </tbody></table>
    <div class="row-actions"><button class="link" data-add="capex">+ Investimento</button></div></div>

  <div class="card scroll"><h2>Financiamento</h2><p class="hint">Capital social entra no ano 0. Empréstimos: desembolso no início do ano, juros sobre o capital em dívida, reembolso de capital constante após a carência.</p>
    <div class="grid2" style="margin-bottom:12px">${campo("Capital social (ano 0)","capital.social",S.capital.social,"€")}</div>
    <table class="in">${anosHeadIn("Prestações suplementares / aumentos de capital (€)")}<tbody><tr><td></td>${linhaAnos("capital.suplementares", S.capital.suplementares)}<td></td></tr></tbody></table>
    <table class="in" style="margin-top:12px"><thead><tr><th>Empréstimo</th><th>Ano</th><th>Montante (€)</th><th>Taxa (%)</th><th>Prazo total (anos)</th><th>Carência (anos)</th><th></th></tr></thead><tbody>
    ${S.emprestimos.length ? S.emprestimos.map((e,i)=>`<tr><td>${inp(`emprestimos.${i}.nome`, e.nome, "name", "text")}</td><td>${selAno(`emprestimos.${i}.ano`, e.ano)}</td><td>${inp(`emprestimos.${i}.valor`, e.valor)}</td><td>${inp(`emprestimos.${i}.taxa`, e.taxa, "small")}</td><td>${inp(`emprestimos.${i}.prazo`, e.prazo, "small")}</td><td>${inp(`emprestimos.${i}.carencia`, e.carencia, "small")}</td><td><button class="x" data-del="emprestimos.${i}" title="Remover">×</button></td></tr>`).join("") : `<tr><td colspan="7" class="note">Sem empréstimos.</td></tr>`}
    </tbody></table>
    <div class="row-actions"><button class="link" data-add="emprestimos">+ Empréstimo</button></div></div>

  <div class="card"><h2>Tesouraria</h2>
    <div class="grid2">
      ${campo("Caixa mínima de segurança","tesouraria.minimo",S.tesouraria.minimo,"€")}
      ${campo("Taxa do financiamento de curto prazo","tesouraria.taxaCP",S.tesouraria.taxaCP,"%")}
      ${campo("Aplicar excedentes acima de","tesouraria.limiar",S.tesouraria.limiar,"€")}
      ${campo("Taxa das aplicações","tesouraria.taxaAplic",S.tesouraria.taxaAplic,"%")}
    </div></div>

  <div class="card"><h2>Custo do capital</h2><p class="hint">CAPM: Rcp = Rf + β × (Rm − Rf) + prémio. Valores de referência (dez. 2026): OT a 10 anos ≈ 3,8%; prémio de risco de mercado maduro ≈ 4,2% (Damodaran).</p>
    <div class="grid2">
      ${campo("Taxa sem risco (Rf)","avaliacao.rf",S.avaliacao.rf,"%")}
      ${campo("Beta","avaliacao.beta",S.avaliacao.beta)}
      ${campo("Rendibilidade do mercado (Rm)","avaliacao.rm",S.avaliacao.rm,"%")}
      ${campo("Prémio adicional (país, dimensão, startup)","avaliacao.premio",S.avaliacao.premio,"%")}
      ${campo("Crescimento na perpetuidade (g)","avaliacao.g",S.avaliacao.g,"%")}
    </div></div>`;
  decorarTudo();
}

/* ---------- ciclo ---------- */
function getPath(o, path){ return path.split(".").reduce((a,k)=>a[k], o); }
function setPath(o, path, v){ const ks = path.split("."), last = ks.pop(); const p = ks.reduce((a,k)=>a[k], o); p[last] = v; }

function recalcular(){
  R = calcular(S);
  R.base = simAtivo() ? calcular(Object.assign({}, S, {sim:{}})) : null;
}
function renderSaidas(){
  renderResumo(); renderDR(); renderBalanco(); renderTesouraria(); renderAvaliacao(); renderRacios(); renderAnalise(); renderBadge();
  if (tabAtual === "montecarlo" && !mcEstado.aCorrer && mcEstado.res && !document.activeElement?.dataset?.mc) renderMonteCarlo();
  decorarTudo();
  $("hdrEmpresa").textContent = S.meta.empresa || "Plano Financeiro a 5 Anos";
  $("hdrProjeto").textContent = S.meta.projeto || "Análise de viabilidade económica e financeira";
  document.title = (S.meta.empresa ? S.meta.empresa + " — " : "") + "Plano Financeiro a 5 Anos";
}
function atualizarTotaisEntrada(){
  // totais dentro das tabelas de entrada sem redesenhar os campos (mantém o foco)
  const sec = $("t-pressupostos");
  sec.querySelectorAll("table.in tr.tot").forEach(tr => {
    const lbl = tr.firstElementChild.textContent;
    const vals = lbl.startsWith("Total FSE") ? R.fse : lbl.startsWith("Total gastos") ? R.pessoal : null;
    if (!vals) return;
    const tds = [...tr.querySelectorAll("td")].slice(lbl.startsWith("Total FSE") ? 2 : 1, -1);
    tds.forEach((td,t)=> td.textContent = eur(vals[t]));
  });
}
function tudo(){ recalcular(); renderPressupostos(); if ($("simCard")) $("t-resumo").innerHTML = ""; renderSaidas(); atualizarHistBotoes(); }

/* ---------- anular / refazer ---------- */
const hist = {pilha:[], pos:-1, h:null};
function snap(){ return JSON.stringify(S); }
function registar(imediato){
  const fazer = () => { const s = snap(); if (hist.pilha[hist.pos] === s) return;
    hist.pilha = hist.pilha.slice(0, hist.pos+1); hist.pilha.push(s); if (hist.pilha.length > 150) hist.pilha.shift(); hist.pos = hist.pilha.length-1; atualizarHistBotoes(); };
  clearTimeout(hist.h); if (imediato) fazer(); else hist.h = setTimeout(fazer, 500);
}
function irPara(d){
  clearTimeout(hist.h);
  const np = hist.pos + d; if (np < 0 || np >= hist.pilha.length) return;
  hist.pos = np; S = normalizar(JSON.parse(hist.pilha[np])); guardarLocal(); tudo(); toast(d<0 ? "Anulado" : "Refeito");
}
function atualizarHistBotoes(){ const u=$("btnUndo"), r=$("btnRedo"); if (!u) return; u.disabled = hist.pos <= 0; r.disabled = hist.pos >= hist.pilha.length-1; }
function mudou(imediato){ guardarLocal(); registar(imediato); }

let timer;
function onInput(e){
  const el = e.target, path = el.dataset.path;
  if (el.dataset.ui){ ui[el.dataset.ui] = el.value; return; }
  if (!path) return;
  let v;
  if (el.type === "checkbox") v = el.checked;
  else if (el.type === "number" || el.dataset.num) v = el.value === "" ? 0 : +el.value;
  else v = el.value;
  setPath(S, path, v);
  mudou();
  clearTimeout(timer);
  timer = setTimeout(()=>{ recalcular(); if (path === "meta.anoInicio" || path === "meta.mesesAno0") renderPressupostos(); else atualizarTotaisEntrada(); renderSaidas(); }, 120);
}

function novaLinha(tipo){
  const z = arr(0);
  const m = {vendas:{nome:"Nova receita", qtd:z.slice(), preco:z.slice()}, fse:{nome:"Nova rubrica", fixo:true, valores:z.slice()},
    pessoal:{nome:"Nova função", n:z.slice(), salario:0, meses:14}, capex:{nome:"Novo ativo", ano:0, valor:0, vida:3},
    emprestimos:{nome:"Empréstimo bancário", ano:0, valor:0, taxa:5, prazo:5, carencia:1}};
  S[tipo].push(m[tipo]); mudou(true); tudo();
}

function preencher(path){
  const a = getPath(S, path), g = num(ui.cresc)/100;
  for (let t=1;t<N;t++) a[t] = +(num(a[0])*Math.pow(1+g, t)).toFixed(2);
  mudou(true); recalcular(); renderPressupostos(); renderSaidas(); toast("Anos seguintes preenchidos (+" + fDec.format(num(ui.cresc)) + "%/ano)");
}

function descarregar(nome, conteudo, tipo){
  const blob = new Blob([conteudo], {type:tipo});
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nome;
  document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function nomeFicheiro(ext){ return ((S.meta.empresa||"plano").replace(/[^\p{L}\p{N} _-]/gu,"").trim().replace(/\s+/g,"_") || "plano") + "_plano_financeiro." + ext; }

function exportarCSV(){
  const linhas = [];
  const q = s => `"${String(s).replace(/"/g,'""')}"`;
  const n2 = v => isFinite(v) ? (Math.round(v*100)/100).toString().replace(".",",") : "";
  document.querySelectorAll("main section.tab:not(#t-pressupostos):not(#t-analise) table").forEach(tb => {
    const titulo = tb.closest(".card")?.querySelector("h2")?.textContent || "";
    linhas.push(q(titulo));
    linhas.push([q("")].concat(R.anos.map(a=>q(a))).join(";"));
    tb.querySelectorAll("tbody tr").forEach(tr => {
      const tds = [...tr.children];
      if (tr.classList.contains("sec")) { linhas.push(q(tds[0].textContent)); return; }
      linhas.push(tds.map((td,i)=> i===0 ? q(td.textContent.trim()) : q(td.textContent)).join(";"));
    });
    linhas.push("");
  });
  descarregar(nomeFicheiro("csv"), "﻿" + linhas.join("\r\n"), "text/csv;charset=utf-8");
}

let mostrar;
function init(){
  $("tabs").innerHTML = TABS.map(([k,l])=>`<button data-tab="${k}">${l}</button>`).join("");
  mostrar = k => { tabAtual = k;
    document.querySelectorAll("nav button").forEach(b=>b.classList.toggle("on", b.dataset.tab===k));
    document.querySelectorAll("section.tab").forEach(s=>s.classList.toggle("on", s.id==="t-"+k));
    if (k === "resumo") { $("t-resumo").innerHTML = ""; renderResumo(); }
    if (k === "analise") renderAnalise();
    if (k === "montecarlo") { renderMonteCarlo(); if (!mcEstado.res && !mcEstado.aCorrer) mcCorrer(); }
    decorarTudo();
    if (k === "pressupostos" && mostrar.pressSujo) { renderPressupostos(); mostrar.pressSujo = false; }
    try { history.replaceState(null, "", "#"+k); } catch(e){} };
  $("tabs").addEventListener("click", e => { const b = e.target.closest("button[data-tab]"); if (b){ mostrar(b.dataset.tab); window.scrollTo(0,0);} });

  // pressupostos
  const sec = $("t-pressupostos");
  sec.addEventListener("input", onInput);
  sec.addEventListener("change", e => { if (e.target.type==="checkbox" || e.target.tagName==="SELECT") onInput(e); });
  sec.addEventListener("click", e => {
    const add = e.target.closest("[data-add]"), del = e.target.closest("[data-del]"), fill = e.target.closest("[data-fill]");
    if (add) novaLinha(add.dataset.add);
    if (fill) preencher(fill.dataset.fill);
    if (del){ const [tipo, i] = del.dataset.del.split("."); S[tipo].splice(+i,1); mudou(true); tudo(); }
  });

  // simulador (sliders em tempo real)
  const res = $("t-resumo");
  let raf = 0;
  res.addEventListener("input", e => {
    const el = e.target;
    if (el.dataset.sim) S.sim[el.dataset.sim] = +el.value;
    else if (el.dataset.direto) setPath(S, el.dataset.direto, +el.value);
    else return;
    atualizarSliderLabels();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(()=>{ recalcular(); renderSaidas(); });
  });
  res.addEventListener("change", e => { if (e.target.dataset.sim || e.target.dataset.direto){ mudou(true); if (e.target.dataset.direto) mostrar.pressSujo = true; } });
  res.addEventListener("click", e => {
    if (e.target.id === "simReset"){ S.sim = {vol:0, preco:0, fse:0, pessoal:0, risco:0}; mudou(true); tudo(); toast("Ajustes repostos"); }
    if (e.target.id === "simAplicar"){
      if (!simAtivo()) { toast("Não há ajustes para aplicar"); return; }
      if (!confirm("Gravar os ajustes do simulador nos pressupostos (quantidades, preços, FSE, salários e prémio de risco)?")) return;
      const k = x => 1 + num(S.sim[x])/100;
      S.vendas.forEach(v => { v.qtd = v.qtd.map(q => +(q*k("vol")).toFixed(2)); v.preco = v.preco.map(p => +(p*k("preco")).toFixed(2)); });
      S.fse.forEach(f => f.valores = f.valores.map(x => +(x*k("fse")).toFixed(2)));
      S.pessoal.forEach(p => p.salario = +(p.salario*k("pessoal")).toFixed(2));
      S.avaliacao.premio = num(S.avaliacao.premio) + num(S.sim.risco);
      S.sim = {vol:0, preco:0, fse:0, pessoal:0, risco:0};
      mudou(true); tudo(); toast("Ajustes gravados nos pressupostos");
    }
  });
  $("simBadge").addEventListener("click", e => { if (e.target.id === "badgeReset"){ S.sim = {vol:0, preco:0, fse:0, pessoal:0, risco:0}; mudou(true); tudo(); } });

  // análise
  const an = $("t-analise");
  an.addEventListener("change", e => { const k = e.target.dataset.ui; if (!k) return; ui[k] = e.target.value; if (e.target.tagName === "SELECT") renderAnalise(); });
  an.addEventListener("input", e => { const k = e.target.dataset.ui; if (k) ui[k] = e.target.value; });
  an.addEventListener("click", e => {
    const t = e.target, heat = t.closest("[data-heat]");
    if (heat){ const [dv, dp] = heat.dataset.heat.split(",").map(Number);
      S.sim.vol = num(S.sim.vol) + dv; S.sim.preco = num(S.sim.preco) + dp; mudou(true); recalcular(); renderSaidas();
      toast(`Simulação: volume ${S.sim.vol>0?"+":""}${S.sim.vol}%, preço ${S.sim.preco>0?"+":""}${S.sim.preco}%`); return; }
    if (t.id === "gsCalc"){
      const x = procurarObjetivo(), box = $("gsRes"), nomeV = VARS[ui.gsVar], met = METRICAS[ui.gsMet][0] + (METRICAS[ui.gsMet][2] ? "" : " de " + R.anos[+ui.gsAno]);
      box.className = "res on";
      if (x === null){ box.classList.add("bad"); box.innerHTML = `Não foi possível atingir ${eur(+ui.gsAlvo)} em "${met}" ajustando ${nomeV.toLowerCase()} entre −95% e +800%.`; return; }
      const atual = num(S.sim[ui.gsVar]), delta = x - atual;
      let extra = "";
      if (ui.gsVar === "preco" && S.vendas.length){ const p0 = num(S.vendas[0].preco[+ui.gsAno]); if (p0) extra = ` (${esc(S.vendas[0].nome)}: ${eur(p0*(1+x/100))} € em ${R.anos[+ui.gsAno]})`; }
      if (ui.gsVar === "vol" && S.vendas.length){ const q0 = num(S.vendas[0].qtd[+ui.gsAno]); if (q0) extra = ` (${esc(S.vendas[0].nome)}: ${x2(q0*(1+x/100))} em ${R.anos[+ui.gsAno]})`; }
      box.innerHTML = `Para "${met}" = <b>${eur(+ui.gsAlvo)}</b>, ${nomeV.toLowerCase()} tem de variar <b>${delta>=0?"+":""}${fDec.format(delta)}%</b> face à situação atual${extra}. <button class="link" id="gsAplicar" data-x="${x}">Aplicar no simulador</button>`;
      return; }
    if (t.id === "gsAplicar"){ S.sim[ui.gsVar] = +(+t.dataset.x).toFixed(2); mudou(true); recalcular(); renderSaidas(); mostrar("resumo"); toast("Aplicado no simulador"); return; }
    if (t.id === "cenGuardar"){
      const nome = (ui.nomeCen || "").trim() || ("Cenário " + (S.cenarios.length+1));
      const dados = JSON.parse(JSON.stringify(Object.assign({}, S, {cenarios:undefined})));
      S.cenarios.push({nome, dados}); ui.nomeCen = ""; mudou(true); renderAnalise(); toast("Cenário guardado"); return; }
    if (t.dataset.cenLoad){ const c = S.cenarios[+t.dataset.cenLoad];
      if (!confirm(`Carregar o cenário "${c.nome}"? Os pressupostos atuais serão substituídos (pode anular com ↶).`)) return;
      const cen = S.cenarios; S = normalizar(Object.assign({}, c.dados, {cenarios:cen})); mudou(true); tudo(); toast("Cenário carregado"); return; }
    if (t.dataset.cenUpd){ const c = S.cenarios[+t.dataset.cenUpd]; c.dados = JSON.parse(JSON.stringify(Object.assign({}, S, {cenarios:undefined}))); mudou(true); renderAnalise(); toast(`"${c.nome}" atualizado`); return; }
    if (t.dataset.cenDel){ const i = +t.dataset.cenDel; if (!confirm(`Apagar o cenário "${S.cenarios[i].nome}"?`)) return; S.cenarios.splice(i,1); mudou(true); renderAnalise(); return; }
  });

  // Monte Carlo
  const mcSec = $("t-montecarlo");
  mcSec.addEventListener("input", e => { const p = e.target.dataset.mc; if (!p) return; setPath(S.mc, p, e.target.value === "" ? 0 : +e.target.value); mudou(); });
  mcSec.addEventListener("change", e => { const k = e.target.dataset.mcui; if (!k) return; S.mc[k] = k === "ano" || k === "n" ? +e.target.value : e.target.value; mudou(true); if (k !== "n") renderMonteCarlo(); });
  mcSec.addEventListener("click", e => {
    const id = e.target.id;
    if (id === "mcCorrer" || id === "mcCorrer2") mcCorrer();
    if (id === "mcNovaSemente"){ S.mc.semente = Math.floor(Math.random()*1e6); mudou(true); mcCorrer(); }
    if (id === "mcCancelar") mcEstado.cancelar = true;
    if (id === "mcCSV"){
      const A = mcEstado.res.amostras, anos = mcEstado.res.anos;
      const cab = ["simulacao", ...MC_VARS.map(([k])=>"var_"+k+"_pct"), "VAL_residual", "VAL_perpetuidade", "RL_acumulado", "caixa_minima", "credito_cp", ...anos.map(a=>"RL_"+a), ...anos.map(a=>"caixa_"+a)];
      const n2 = v => isFinite(v) ? (Math.round(v*100)/100).toString().replace(".",",") : "";
      const linhas = A.map((o,i) => [i+1, ...MC_VARS.map(([k])=>n2(o.d[k])), n2(o.valVR), n2(o.valPerp), n2(o.rlAcum), n2(o.caixaMin), o.credito?1:0, ...o.rl.map(n2), ...o.caixa.map(n2)].join(";"));
      descarregar(nomeFicheiro("csv").replace("_plano_financeiro","_montecarlo"), "﻿" + [cab.join(";"), ...linhas].join("\r\n"), "text/csv;charset=utf-8");
    }
  });

  // botões gerais
  document.addEventListener("toggle", e => { const d = e.target; if (!d.dataset || !d.dataset.ajuda) return;
    ajudaAberta[d.dataset.ajuda] = d.open; const t = d.querySelector(".ajuda-toggle"); if (t) t.textContent = d.open ? "Esconder" : "Mostrar"; }, true);
  $("btnAjuda").onclick = () => { aplicarAjudaVisivel(!ajudaVisivel); if (!ajudaVisivel) document.querySelectorAll("details.ajuda, details.ajuda-sub").forEach(d => d.remove()); renderAnalise.sujo = true; if (ajudaVisivel) Object.keys(AJUDA).forEach(k => ajudaAberta[k] = true); tudo(); if (tabAtual === "montecarlo") renderMonteCarlo(); toast(ajudaVisivel ? "Ajudas visíveis" : "Ajudas escondidas"); };
  document.addEventListener("click", e => { const b = e.target.closest(".irpara"); if (b){ e.preventDefault(); irPara_(b.dataset.ir, b.dataset.alvo); } });
  $("btnTema").onclick = () => { aplicarTema(tema === "mindful" ? "classico" : "mindful", true); toast("Estilo " + PALETAS[tema].nome); };
  $("btnUndo").onclick = () => irPara(-1);
  $("btnRedo").onclick = () => irPara(1);
  document.addEventListener("keydown", e => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const k = e.key.toLowerCase();
    if (k === "z" && !e.shiftKey){ e.preventDefault(); irPara(-1); }
    else if (k === "y" || (k === "z" && e.shiftKey)){ e.preventDefault(); irPara(1); }
  });
  $("btnExemplo").onclick = () => { if (confirm("Substituir os dados atuais pelo exemplo Mindful Agile? (pode anular com ↶)")){ S = normalizar(exemplo()); mudou(true); tudo(); toast("Exemplo carregado"); } };
  $("btnLimpar").onclick = () => { if (confirm("Começar um plano novo? (pode anular com ↶)")){ S = normalizar(branco()); mudou(true); tudo(); mostrar("pressupostos"); toast("Plano em branco"); } };
  $("btnGuardar").onclick = () => { descarregar(nomeFicheiro("json"), JSON.stringify(S, null, 2), "application/json"); toast("Ficheiro descarregado"); };
  $("btnAbrir").onclick = () => $("fileIn").click();
  $("fileIn").onchange = e => { const f = e.target.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = () => { try { S = normalizar(JSON.parse(rd.result)); mudou(true); tudo(); toast("Plano aberto"); } catch(err){ alert("Não foi possível ler o ficheiro: " + err.message); } };
    rd.readAsText(f); e.target.value = ""; };
  $("btnCSV").onclick = exportarCSV;
  $("btnImprimir").onclick = () => { const ant = tabAtual; renderAnalise.forcar = true; tabAtual = "analise"; renderAnalise(); tabAtual = ant; window.print(); };

  let temaGuardado = null; try { temaGuardado = localStorage.getItem(TEMA_KEY); } catch(e){}
  aplicarTema(temaGuardado || "mindful", false);
  let ajudaGuardada = null; try { ajudaGuardada = localStorage.getItem(AJUDA_KEY); } catch(e){}
  aplicarAjudaVisivel(ajudaGuardada !== "0");
  S = normalizar(lerLocal() || exemplo());
  registar(true);
  tudo();
  const h = (location.hash||"").slice(1);
  mostrar(TABS.some(t=>t[0]===h) ? h : "resumo");
}

if (typeof document !== "undefined") init();
if (typeof module !== "undefined") module.exports = {calcular, exemplo, branco, normalizar};
