// CampusPI — frontend Web3 (ethers.js v6 + MetaMask).
const CFG = window.APP_CONFIG;
const $ = (id) => document.getElementById(id);
const fmt = (v) => Number(ethers.formatUnits(v, 18)).toLocaleString("pt-BR", { maximumFractionDigits: 4 });
const curto = (a) => a.slice(0, 6) + "..." + a.slice(-4);
const ZERO = ethers.ZeroAddress;

// Leitura via RPC público (sem carteira); escrita via MetaMask.
const leitura = new ethers.JsonRpcProvider(CFG.RPC_URL);
const tokenLeitura = new ethers.Contract(CFG.CONTRACT_ADDRESS, window.TOKEN_ABI, leitura);
let signer = null, conta = null, tokenEscrita = null;
let ehDono = false, ehLoja = false, pausado = false;
let lojas = new Map();       // endereço -> nome (lojas credenciadas)
let itemSelecionado = null;

// ---------- Utilidades de interface ----------

function toast(msg, erro = false) {
  const t = document.createElement("div");
  t.className = "toast" + (erro ? " err" : "");
  t.textContent = msg;
  $("toasts").appendChild(t);
  setTimeout(() => t.remove(), 5000);
}

function linkTx(hash) {
  return `<a href="${CFG.EXPLORER}/tx/${hash}" target="_blank">${curto(hash)}</a>`;
}

function linkEnd(a) {
  return `<a href="${CFG.EXPLORER}/address/${a}" target="_blank">${curto(a)}</a>`;
}

function erroLegivel(e) {
  const m = e?.reason || e?.info?.error?.message || e?.shortMessage || e?.message || String(e);
  if (e?.code === "ACTION_REJECTED" || /user rejected/i.test(m)) return "Transação cancelada na MetaMask.";
  if (/insufficient funds/i.test(m)) return "ETH de teste insuficiente para pagar o gas.";
  return m.replace(/^execution reverted: /, "");
}

function trocarAba(nome) {
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === nome));
  document.querySelectorAll(".panel").forEach((p) => p.classList.toggle("hidden", p.id !== "tab-" + nome));
  if (nome === "historico") carregarHistorico();
}

// Envia uma transação, mostrando o andamento na caixa indicada.
async function enviarTx(caixaId, fn, sucesso) {
  const caixa = $(caixaId);
  if (!tokenEscrita) { toast("Conecte a MetaMask primeiro.", true); return false; }
  try {
    caixa.innerHTML = `<div class="tx"><span class="spinner"></span>Confirme na MetaMask...</div>`;
    const tx = await fn(tokenEscrita);
    caixa.innerHTML = `<div class="tx"><span class="spinner"></span>Aguardando confirmação do bloco... ${linkTx(tx.hash)}</div>`;
    const rec = await tx.wait();
    caixa.innerHTML = `<div class="tx ok">${sucesso}. Bloco ${rec.blockNumber} · gas usado ${rec.gasUsed.toLocaleString("pt-BR")} · ${linkTx(tx.hash)}</div>`;
    toast(sucesso);
    atualizarDashboard();
    return true;
  } catch (e) {
    caixa.innerHTML = `<div class="tx err">${erroLegivel(e)}</div>`;
    return false;
  }
}

// ---------- Carteira ----------

async function conectar() {
  if (!window.ethereum) { toast("MetaMask não encontrada. Instale a extensão.", true); return; }
  try {
    const browser = new ethers.BrowserProvider(window.ethereum);
    await browser.send("eth_requestAccounts", []);
    await garantirSepolia();
    signer = await new ethers.BrowserProvider(window.ethereum).getSigner();
    conta = await signer.getAddress();
    tokenEscrita = new ethers.Contract(CFG.CONTRACT_ADDRESS, window.TOKEN_ABI, signer);
    $("btnConectar").textContent = curto(conta);
    $("netStatus").textContent = "Conectado · " + CFG.CHAIN_NAME;
    $("netStatus").classList.add("on");
    await atualizarDashboard();
  } catch (e) {
    toast(erroLegivel(e), true);
  }
}

async function garantirSepolia() {
  const hex = "0x" + CFG.CHAIN_ID.toString(16);
  const atual = await window.ethereum.request({ method: "eth_chainId" });
  if (atual !== hex) {
    await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hex }] });
  }
}

async function adicionarTokenMetaMask() {
  if (!window.ethereum) return toast("MetaMask não encontrada.", true);
  try {
    await window.ethereum.request({
      method: "wallet_watchAsset",
      params: { type: "ERC20", options: { address: CFG.CONTRACT_ADDRESS, symbol: "CPI", decimals: 18 } },
    });
  } catch (e) { toast(erroLegivel(e), true); }
}

// ---------- Dashboard ----------

async function atualizarDashboard() {
  try {
    const [supply, max, dono, p] = await Promise.all([
      tokenLeitura.totalSupply(), tokenLeitura.MAX_SUPPLY(), tokenLeitura.owner(), tokenLeitura.paused(),
    ]);
    pausado = p;
    $("stSupply").textContent = fmt(supply);
    $("stMax").textContent = fmt(max);
    $("alertPausa").classList.toggle("hidden", !pausado);
    $("statusPausa").className = "tag " + (pausado ? "tag-danger" : "tag-ok");
    $("statusPausa").textContent = pausado ? "Pausado" : "Ativo";
    $("btnPausa").textContent = pausado ? "Despausar token" : "Pausar token";
    $("btnPausa").className = "btn " + (pausado ? "btn-primary" : "btn-danger");

    if (conta) {
      const [saldo, loja] = await Promise.all([tokenLeitura.balanceOf(conta), tokenLeitura.lojaCredenciada(conta)]);
      ehDono = dono.toLowerCase() === conta.toLowerCase();
      ehLoja = loja;
      $("stSaldo").textContent = fmt(saldo) + " CPI";
      $("cSaldo").textContent = fmt(saldo) + " CPI";
      $("cEndereco").innerHTML = linkEnd(conta);
      $("stPerfil").textContent = ehDono ? "Administrador" : ehLoja ? "Loja credenciada" : "Aluno";
    }
    await carregarLojasEHolders();
  } catch (e) {
    console.error(e);
    toast("Não foi possível ler o contrato. Confira o endereço em config.js.", true);
  }
}

// Lê logs em blocos (o RPC público limita o intervalo por consulta).
async function lerEventos(filtro) {
  const fim = await leitura.getBlockNumber();
  const passo = 49000;
  let inicio = CFG.DEPLOY_BLOCK || Math.max(0, fim - passo * 4);
  const todos = [];
  for (let de = inicio; de <= fim; de += passo + 1) {
    const ate = Math.min(de + passo, fim);
    todos.push(...(await tokenLeitura.queryFilter(filtro, de, ate)));
  }
  return todos;
}

async function carregarLojasEHolders() {
  const [eLojas, eTransf] = await Promise.all([
    lerEventos(tokenLeitura.filters.LojaAtualizada()),
    lerEventos(tokenLeitura.filters.Transfer()),
  ]);

  lojas = new Map();
  for (const ev of eLojas) {
    const [end, ativa, nome] = ev.args;
    if (ativa) lojas.set(end, nome); else lojas.delete(end);
  }
  renderLojas();

  const saldos = new Map();
  for (const ev of eTransf) {
    const [de, para, v] = ev.args;
    if (de !== ZERO) saldos.set(de, (saldos.get(de) || 0n) - v);
    if (para !== ZERO) saldos.set(para, (saldos.get(para) || 0n) + v);
  }
  $("stHolders").textContent = [...saldos.values()].filter((v) => v > 0n).length;
}

function renderLojas() {
  const sel = $("cpLoja");
  sel.innerHTML = lojas.size
    ? [...lojas].map(([e, n]) => `<option value="${e}">${n} (${curto(e)})</option>`).join("")
    : `<option value="">Nenhuma loja credenciada</option>`;

  $("listaLojas").innerHTML = [...lojas].map(([e, n]) => `
    <div class="item">
      <div class="item-main"><div class="item-title">${n}</div><div class="item-sub">${e}</div></div>
      <div class="item-right"><span class="tag tag-ok">Credenciada</span>
        <button class="btn btn-outline btn-sm" onclick="descredenciar('${e}','${n.replace(/'/g, "")}')">Descredenciar</button></div>
    </div>`).join("");
}

// ---------- Ações ----------

async function transferir() {
  const para = $("trPara").value.trim(), valor = $("trValor").value;
  if (!ethers.isAddress(para)) return toast("Endereço de destino inválido.", true);
  if (!(Number(valor) > 0)) return toast("Informe uma quantidade válida.", true);
  await enviarTx("txTransferir", (c) => c.transfer(para, ethers.parseUnits(valor, 18)), `${valor} CPI transferidos`);
}

async function queimar() {
  const valor = $("burnValor").value;
  if (!(Number(valor) > 0)) return toast("Informe uma quantidade válida.", true);
  await enviarTx("txBurn", (c) => c.burn(ethers.parseUnits(valor, 18)), `${valor} CPI queimados`);
}

async function premiar() {
  const aluno = $("prAluno").value.trim(), valor = $("prValor").value, motivo = $("prMotivo").value.trim();
  if (!ethers.isAddress(aluno)) return toast("Carteira do aluno inválida.", true);
  if (!(Number(valor) > 0)) return toast("Informe uma quantidade válida.", true);
  if (!motivo) return toast("Informe o motivo da premiação.", true);
  if (conta && !ehDono) return toast("Somente a administração pode premiar.", true);
  await enviarTx("txPremiar", (c) => c.premiar(aluno, ethers.parseUnits(valor, 18), motivo), `Aluno premiado com ${valor} CPI`);
}

async function comprar() {
  const loja = $("cpLoja").value;
  if (!loja) return toast("Nenhuma loja credenciada.", true);
  if (!itemSelecionado) return toast("Selecione um item.", true);
  const { item, preco } = itemSelecionado;
  await enviarTx("txComprar", (c) => c.comprar(loja, ethers.parseUnits(String(preco), 18), item), `Compra de ${item} paga (${preco} CPI)`);
}

async function credenciarLoja() {
  const end = $("lojaEnd").value.trim(), nome = $("lojaNome").value.trim();
  if (!ethers.isAddress(end)) return toast("Endereço da loja inválido.", true);
  if (!nome) return toast("Informe o nome da loja.", true);
  if (conta && !ehDono) return toast("Somente a administração pode credenciar lojas.", true);
  await enviarTx("txLoja", (c) => c.setLoja(end, true, nome), `${nome} credenciada`);
}

async function descredenciar(end, nome) {
  await enviarTx("txLoja", (c) => c.setLoja(end, false, nome), `${nome} descredenciada`);
}

async function alternarPausa() {
  if (conta && !ehDono) return toast("Somente a administração pode pausar.", true);
  await enviarTx("txPausa", (c) => c.setPausado(!pausado), pausado ? "Token reativado" : "Token pausado");
}

// ---------- Catálogo ----------

function renderCatalogo() {
  $("catalogo").innerHTML = window.CATALOGO.map((p, i) => `
    <button class="prod" data-i="${i}">
      <div class="prod-tipo">${p.tipo}</div>
      <div class="prod-nome">${p.item}</div>
      <div class="prod-preco">${p.preco} CPI</div>
    </button>`).join("");
  document.querySelectorAll(".prod").forEach((b) => b.addEventListener("click", () => {
    document.querySelectorAll(".prod").forEach((x) => x.classList.remove("sel"));
    b.classList.add("sel");
    itemSelecionado = window.CATALOGO[b.dataset.i];
    $("cpResumo").textContent = `${itemSelecionado.item}: ${itemSelecionado.preco} CPI`;
    $("btnComprar").disabled = false;
  }));
}

// ---------- Histórico ----------

async function carregarHistorico() {
  const lista = $("listaHistorico");
  lista.innerHTML = `<div class="item"><span><span class="spinner"></span>Carregando eventos...</span></div>`;
  try {
    const [transf, prem, comp] = await Promise.all([
      lerEventos(tokenLeitura.filters.Transfer()),
      lerEventos(tokenLeitura.filters.Premiacao()),
      lerEventos(tokenLeitura.filters.Compra()),
    ]);
    // Premiações e compras substituem o Transfer da mesma transação.
    const especiais = new Set([...prem, ...comp].map((e) => e.transactionHash));
    const itens = [
      ...prem.map((e) => ({ e, tag: "Premiação", cls: "tag-ok", titulo: e.args[2], sub: `para ${curto(e.args[0])}`, v: e.args[1] })),
      ...comp.map((e) => ({ e, tag: "Compra", cls: "tag-orange", titulo: e.args[3], sub: `${curto(e.args[0])} pagou ${lojas.get(e.args[1]) || curto(e.args[1])}`, v: e.args[2] })),
      ...transf.filter((e) => !especiais.has(e.transactionHash)).map((e) => {
        const [de, para, v] = e.args;
        if (de === ZERO) return { e, tag: "Emissão", cls: "tag-ok", titulo: "Reserva inicial", sub: `para ${curto(para)}`, v };
        if (para === ZERO) return { e, tag: "Queima", cls: "tag-danger", titulo: "Tokens queimados", sub: `por ${curto(de)}`, v };
        return { e, tag: "Transferência", cls: "tag-muted", titulo: "Transferência", sub: `${curto(de)} para ${curto(para)}`, v };
      }),
    ].sort((a, b) => b.e.blockNumber - a.e.blockNumber || b.e.index - a.e.index);

    lista.innerHTML = itens.length ? itens.map((x) => `
      <div class="item">
        <div class="item-main"><div class="item-title">${x.titulo}</div><div class="item-sub">${x.sub} · bloco ${x.e.blockNumber} · ${linkTx(x.e.transactionHash)}</div></div>
        <div class="item-right"><span class="tag ${x.cls}">${x.tag}</span> <span class="item-valor">${fmt(x.v)} CPI</span></div>
      </div>`).join("") : `<div class="item muted">Nenhum evento ainda.</div>`;
  } catch (e) {
    lista.innerHTML = `<div class="item tx err">${erroLegivel(e)}</div>`;
  }
}

// ---------- Inicialização ----------

$("btnConectar").addEventListener("click", conectar);
$("btnAddToken").addEventListener("click", adicionarTokenMetaMask);
$("btnTransferir").addEventListener("click", transferir);
$("btnBurn").addEventListener("click", queimar);
$("btnPremiar").addEventListener("click", premiar);
$("btnComprar").addEventListener("click", comprar);
$("btnLoja").addEventListener("click", credenciarLoja);
$("btnPausa").addEventListener("click", alternarPausa);
$("btnAtualizar").addEventListener("click", carregarHistorico);
document.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => trocarAba(t.dataset.tab)));

$("cContrato").innerHTML = linkEnd(CFG.CONTRACT_ADDRESS);
$("footerContrato").innerHTML = `Contrato: <a href="${CFG.EXPLORER}/address/${CFG.CONTRACT_ADDRESS}#code" target="_blank">${CFG.CONTRACT_ADDRESS}</a>`;
renderCatalogo();
if (ethers.isAddress(CFG.CONTRACT_ADDRESS)) atualizarDashboard();
else toast("Configure o endereço do contrato em config.js.", true);

if (window.ethereum) {
  window.ethereum.on?.("accountsChanged", () => conectar());
  window.ethereum.on?.("chainChanged", () => location.reload());
}
