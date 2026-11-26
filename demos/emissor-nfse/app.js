// Prototipo do Emissor NFS-e. Tudo roda no navegador, com os dados de dados.js;
// nada e enviado a lugar nenhum.
"use strict";

const $ = (seletor, raiz = document) => raiz.querySelector(seletor);
const $$ = (seletor, raiz = document) => Array.from(raiz.querySelectorAll(seletor));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const so = (s) => String(s || "").replace(/\D/g, "");
const brl = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const ESTADOS = { autorizada: "Autorizada", a_confirmar: "A confirmar", recusada: "Recusada", cancelada: "Cancelada", enviando: "Enviando" };

const capitalizar = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const minuscula = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const data = (iso) => iso.slice(0, 10).split("-").reverse().join("/");
const dataHora = (s) => data(s) + (s.length > 10 ? " " + s.slice(11, 16) : "");
const nomeMes = (iso) => MESES[Number(iso.slice(5, 7)) - 1] + " de " + iso.slice(0, 4);
const diasAte = (iso) => Math.round((Date.parse(iso) - Date.parse(HOJE)) / 864e5);
const agora = () => new Date().toTimeString().slice(0, 5);
const codigoServico = (c) => c.replace(/^(\d{2})(\d{2})(\d{2})$/, "$1.$2.$3");
const formatarCep = (c) => (c || "").replace(/^(\d{5})(\d{3})$/, "$1-$2");
const cliente = (id) => CLIENTES.find((c) => c.id === Number(id));
const nota = (id) => NOTAS.find((n) => n.id === Number(id));
const proximoNumero = () => Math.max(...NOTAS.map((n) => n.numero || 0)) + 1;
const proximoId = () => Math.max(...NOTAS.map((n) => n.id)) + 1;
const autorizadas = (lista) => lista.filter((n) => n.estado === "autorizada");
const soma = (lista) => lista.reduce((total, n) => total + n.valor, 0);
const estadoHtml = (e) => `<span class="estado estado--${e}">${ESTADOS[e]}</span>`;

function formatarDocumento(d) {
  return d.length === 14
    ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5")
    : d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
}

function mascaraDocumento(valor, tipo) {
  const d = so(valor).slice(0, tipo === "PJ" ? 14 : 11);
  if (tipo === "PJ") {
    return d.replace(/^(\d{2})(\d)/, "$1.$2").replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/\.(\d{3})(\d)/, ".$1/$2").replace(/(\d{4})(\d)/, "$1-$2");
  }
  return d.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}

function cnpjValido(c) {
  if (!/^\d{14}$/.test(c) || /^(\d)\1+$/.test(c)) return false;
  const digito = (base) => {
    let total = 0;
    let peso = base.length - 7;
    for (const d of base) {
      total += Number(d) * peso--;
      if (peso < 2) peso = 9;
    }
    const resto = total % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const d1 = digito(c.slice(0, 12));
  return c.endsWith(`${d1}${digito(c.slice(0, 12) + d1)}`);
}

function cpfValido(c) {
  if (!/^\d{11}$/.test(c) || /^(\d)\1+$/.test(c)) return false;
  const digito = (n) => {
    let total = 0;
    for (let i = 0; i < n; i++) total += Number(c[i]) * (n + 1 - i);
    const resto = (total * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return digito(9) === Number(c[9]) && digito(10) === Number(c[10]);
}

function lerValor(texto) {
  let t = String(texto).replace(/[^\d,.]/g, "");
  if (!t.includes(",") && /^\d+\.\d{1,2}$/.test(t)) return Number(t);
  t = t.replace(/\./g, "").replace(",", ".");
  const v = Number(t);
  return t && Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : null;
}
const valorCampo = (v) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function ultimoDiaDoMesPassado() {
  const [ano, mes] = HOJE.split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1, 0)).toISOString().slice(0, 10);
}

function enderecoTexto(e) {
  return `${esc(e.logradouro)}, ${esc(e.numero)}, ${esc(e.bairro)}, ${esc(e.municipio)}/${esc(e.uf)}, CEP <span class="mono">${formatarCep(e.cep)}</span>`;
}

// ---------------------------------------------------------------- avisos e modal

let temporizadorAviso;
function avisar(texto) {
  const el = $("#aviso-flutuante");
  el.textContent = texto;
  el.classList.add("visivel");
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => el.classList.remove("visivel"), 4200);
}

function abrirModal(html, ligar) {
  const modal = $("#modal");
  const caixa = $(".modal__caixa", modal);
  caixa.innerHTML = html;
  modal.hidden = false;
  if (ligar) ligar(caixa);
  const foco = $("[autofocus]", caixa) || $("button", caixa);
  if (foco) foco.focus();
}
const fecharModal = () => { $("#modal").hidden = true; };

function alertaGeral() {
  const dias = diasAte(CERTIFICADO.validade);
  $("#alerta-geral").innerHTML = dias <= 45
    ? `<div>O certificado A1 vence em <strong>${dias} dias</strong>, em <span class="mono">${data(CERTIFICADO.validade)}</span>. Troque antes disso para a emissão não parar. <a href="#/configuracoes">Ver certificado</a></div>`
    : "";
}

// ---------------------------------------------------------------- acoes de NFS-e

function mostrarPdf(n) {
  avisar(`No sistema, o DANFSe da NFS-e ${n.numero} baixa em PDF. Na demonstração, a prévia fica na página da nota.`);
}

function mostrarXml(n) {
  const c = cliente(n.clienteId);
  const tag = c.documento.length === 14 ? "CNPJ" : "CPF";
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<NFSe versao="1.00" xmlns="http://www.sped.fazenda.gov.br/nfse">
  <infNFSe Id="NFS${n.chave}">
    <xLocEmi>${PRESTADOR.municipio}</xLocEmi>
    <nNFSe>${n.numero}</nNFSe>
    <cLocIncid>${PRESTADOR.ibge}</cLocIncid>
    <dhProc>${n.emitidaEm}T10:12:44-03:00</dhProc>
    <emit>
      <CNPJ>${PRESTADOR.documento}</CNPJ>
      <xNome>${PRESTADOR.nome}</xNome>
    </emit>
    <valores>
      <vLiq>${n.valor.toFixed(2)}</vLiq>
    </valores>
    <DPS versao="1.00">
      <infDPS>
        <toma>
          <${tag}>${c.documento}</${tag}>
          <xNome>${c.nome}</xNome>
        </toma>
        <serv>
          <cServ>
            <cTribNac>${n.servico}</cTribNac>
            <xDescServ>${n.descricao}</xDescServ>
          </cServ>
        </serv>
      </infDPS>
    </DPS>
  </infNFSe>
  <Signature>...</Signature>
</NFSe>`;
  abrirModal(`
    <h2 id="modal-titulo">XML da NFS-e ${n.numero}</h2>
    <p class="legenda">Trecho simplificado. No sistema, o arquivo completo, assinado pelo Padrão Nacional, baixa direto.</p>
    <pre class="codigo codigo--solto">${esc(xml)}</pre>
    <div class="modal__acoes"><button class="botao" data-fechar autofocus>Fechar</button></div>`);
}

function prepararEmail(n) {
  const c = cliente(n.clienteId);
  abrirModal(`
    <h2 id="modal-titulo">Rascunho de e-mail ao cliente</h2>
    <p class="legenda">O rascunho vai para a sua caixa de e-mail, com a nota anexada. Você revisa e envia de lá: o sistema nunca envia sozinho.</p>
    <div class="email">
      <div><span class="legenda">Para</span> ${esc(c.email)}</div>
      <div><span class="legenda">Assunto</span> NFS-e ${n.numero} - ${esc(PRESTADOR.nome)}</div>
      <div>
        <p>Olá,</p>
        <p>Segue a NFS-e ${n.numero}, referente a ${esc(minuscula(n.descricao))}, no valor de ${brl(n.valor)}. O PDF e o XML vão anexos.</p>
        <p class="sem-margem">Atenciosamente,<br>${esc(PRESTADOR.nome)}</p>
      </div>
      <div><span class="anexo">NFSe-${n.numero}.pdf</span><span class="anexo">NFSe-${n.numero}.xml</span></div>
    </div>
    <div class="modal__acoes">
      <button class="botao botao--secundario" data-fechar>Fechar</button>
      <button class="botao" id="criar-rascunho">Criar rascunho no meu e-mail</button>
    </div>`, (caixa) => {
    $("#criar-rascunho", caixa).addEventListener("click", () => {
      n.eventos.push({ quando: `${HOJE} ${agora()}`, texto: "Rascunho de e-mail ao cliente criado, com PDF e XML anexos" });
      fecharModal();
      if (location.hash.startsWith("#/notas/")) render();
      avisar("Rascunho criado na sua caixa de e-mail, com o PDF e o XML. Revise e envie de lá.");
    });
  });
}

function cancelar(n) {
  abrirModal(`
    <h2 id="modal-titulo">Cancelar a NFS-e ${n.numero}</h2>
    <p class="legenda">O cancelamento vai ao Padrão Nacional como evento e não pode ser desfeito. Em homologação, não tem efeito fiscal.</p>
    <div class="campo"><label for="motivo">Motivo</label>
      <select id="motivo"><option>1 - Erro na emissão</option><option>2 - Serviço não prestado</option><option>9 - Outros</option></select></div>
    <div class="campo"><label for="justificativa">Justificativa</label>
      <textarea id="justificativa" placeholder="Pelo menos 15 caracteres" autofocus></textarea></div>
    <p class="aviso aviso--erro" id="erro-cancelamento" hidden></p>
    <div class="modal__acoes">
      <button class="botao botao--secundario" data-fechar>Voltar</button>
      <button class="botao botao--perigo" id="confirmar-cancelamento">Cancelar NFS-e</button>
    </div>`, (caixa) => {
    $("#confirmar-cancelamento", caixa).addEventListener("click", () => {
      const justificativa = $("#justificativa", caixa).value.trim();
      if (justificativa.length < 15) {
        const erro = $("#erro-cancelamento", caixa);
        erro.textContent = "Escreva a justificativa com pelo menos 15 caracteres.";
        erro.hidden = false;
        return;
      }
      n.estado = "cancelada";
      n.motivo = `${$("#motivo", caixa).value}. ${justificativa}`;
      n.eventos.push({ quando: `${HOJE} ${agora()}`, texto: "Cancelada: " + n.motivo });
      fecharModal();
      render();
      avisar(`NFS-e ${n.numero} cancelada.`);
    });
  });
}

// ---------------------------------------------------------------- painel

function telaPainel() {
  const mes = HOJE.slice(0, 7);
  const doMes = NOTAS.filter((n) => n.emitidaEm.startsWith(mes));
  const aConfirmar = NOTAS.filter((n) => n.estado === "a_confirmar");
  const recusadas = NOTAS.filter((n) => n.estado === "recusada");
  const pelaApi = doMes.filter((n) => n.origem === "api");
  const vistos = new Set();
  const ultimas = [...NOTAS]
    .sort((a, b) => b.emitidaEm.localeCompare(a.emitidaEm) || b.id - a.id)
    .filter((n) => n.estado === "autorizada" && !vistos.has(n.clienteId) && vistos.add(n.clienteId))
    .slice(0, 4);
  const pendencias = [
    ...recusadas.map((n) => `<li><span>${estadoHtml("recusada")}&nbsp; ${esc(cliente(n.clienteId).nome)}, enviada em <span class="mono">${data(n.emitidaEm)}</span></span>
      <a class="botao botao--secundario botao--pequeno" href="#/emitir?corrigir=${n.id}">Corrigir e reenviar</a></li>`),
    ...aConfirmar.map((n) => `<li><span>${estadoHtml("a_confirmar")}&nbsp; ${esc(cliente(n.clienteId).nome)}, enviada em <span class="mono">${data(n.emitidaEm)}</span></span>
      <a class="botao botao--secundario botao--pequeno" href="#/notas/${n.id}">Ver</a></li>`),
    `<li><span>Certificado A1 vence em <span class="mono">${data(CERTIFICADO.validade)}</span></span>
      <a class="botao botao--secundario botao--pequeno" href="#/configuracoes">Ver</a></li>`,
  ];
  return {
    titulo: "Painel",
    html: `
    <div class="titulo-pagina">
      <div><h1>Painel</h1><p class="legenda">${capitalizar(nomeMes(HOJE))}</p></div>
      <div class="botoes"><a class="botao botao--secundario" href="#/clientes/novo">Novo cliente</a><a class="botao" href="#/emitir">Nova NFS-e</a></div>
    </div>
    <section class="resumo" aria-label="Resumo do mês">
      <div><div class="resumo__rotulo">Autorizadas no mês</div><div class="resumo__numero">${brl(soma(autorizadas(doMes)))}</div><div class="resumo__extra">${autorizadas(doMes).length} NFS-e</div></div>
      <div><div class="resumo__rotulo">A confirmar</div><div class="resumo__numero">${brl(soma(aConfirmar))}</div><div class="resumo__extra">${aConfirmar.length} NFS-e</div></div>
      <div><div class="resumo__rotulo">Recusadas para corrigir</div><div class="resumo__numero">${recusadas.length}</div><div class="resumo__extra">${recusadas.length ? "desde " + data(recusadas[0].emitidaEm) : "nenhuma"}</div></div>
      <div><div class="resumo__rotulo">Emitidas pela API</div><div class="resumo__numero">${pelaApi.length} de ${doMes.length}</div><div class="resumo__extra">no mês</div></div>
    </section>
    <section>
      <div class="titulo-pagina titulo-pagina--bloco"><h2 class="sem-margem">Repetir uma NFS-e</h2><span class="legenda">As últimas autorizadas, uma por cliente</span></div>
      <div class="repetir">${ultimas.map((n) => `
        <div><span class="legenda mono">Nº ${n.numero} · ${data(n.emitidaEm)}</span>
          <strong>${esc(cliente(n.clienteId).nome)}</strong>
          <span class="mono">${brl(n.valor)}</span>
          <a class="botao botao--secundario botao--pequeno" href="#/emitir?modelo=${n.id}">Repetir e revisar</a></div>`).join("")}
      </div>
    </section>
    <section class="bloco espaco-topo"><h2>Pendências</h2><ul class="pendencias">${pendencias.join("")}</ul></section>`,
  };
}

// ---------------------------------------------------------------- lista de notas

function acoesDaLinha(n) {
  if (n.estado === "recusada") return `<a class="botao botao--secundario botao--pequeno" href="#/emitir?corrigir=${n.id}">Corrigir</a>`;
  const repetir = `<a class="botao botao--secundario botao--pequeno" href="#/emitir?modelo=${n.id}">Repetir</a>`;
  if (!n.numero) return repetir;
  return repetir +
    `<button class="botao botao--secundario botao--pequeno" data-acao="pdf" data-id="${n.id}">PDF</button>` +
    `<button class="botao botao--secundario botao--pequeno" data-acao="xml" data-id="${n.id}">XML</button>`;
}

function linhaNota(n) {
  const c = cliente(n.clienteId);
  const api = n.origem === "api";
  return `<div class="linha">
    <span class="linha__numero mono">${n.numero ? "Nº " + n.numero : "-"}</span>
    <span class="linha__data mono">${data(n.emitidaEm)}</span>
    <div class="linha__texto"><a class="linha__cliente" href="#/notas/${n.id}">${esc(c.nome)}</a><div class="linha__descricao">${esc(n.descricao)}</div></div>
    <span class="linha__origem"><span class="etiqueta${api ? " etiqueta--api" : ""}">${api ? "API" : "Tela"}</span></span>
    ${estadoHtml(n.estado)}
    <span class="linha__valor${n.estado === "cancelada" ? " riscado" : ""}">${brl(n.valor)}</span>
    <span class="linha__acoes">${acoesDaLinha(n)}</span>
  </div>`;
}

function listaNotas(busca = "", estado = "") {
  const termo = busca.trim().toLowerCase();
  const filtradas = NOTAS
    .filter((n) => !estado || n.estado === estado)
    .filter((n) => !termo || [cliente(n.clienteId).nome, n.descricao, String(n.numero || "")].some((t) => t.toLowerCase().includes(termo)))
    .sort((a, b) => b.emitidaEm.localeCompare(a.emitidaEm) || b.id - a.id);
  if (!filtradas.length) return `<p class="vazio">Nenhuma NFS-e com esse filtro.</p>`;
  const grupos = new Map();
  filtradas.forEach((n) => {
    const mes = n.emitidaEm.slice(0, 7);
    if (!grupos.has(mes)) grupos.set(mes, []);
    grupos.get(mes).push(n);
  });
  return [...grupos].map(([mes, lista]) => `
    <section class="mes">
      <div class="mes__topo"><span>${capitalizar(nomeMes(mes))}</span><span>${brl(soma(autorizadas(lista)))}</span></div>
      ${lista.map(linhaNota).join("")}
    </section>`).join("");
}

function telaNotas() {
  const opcoes = Object.entries(ESTADOS).filter(([e]) => e !== "enviando")
    .map(([e, rotulo]) => `<option value="${e}">${rotulo}</option>`).join("");
  return {
    titulo: "Notas",
    html: `
    <div class="titulo-pagina">
      <div><h1>Notas</h1><p class="legenda">Agrupadas pelo mês de emissão. O subtotal soma só as autorizadas.</p></div>
      <div class="botoes"><button class="botao botao--secundario" id="caixa-postal">Trazer da caixa postal</button><a class="botao" href="#/emitir">Nova NFS-e</a></div>
    </div>
    <div class="filtros">
      <div class="campo"><label for="busca">Buscar</label><input id="busca" type="search" placeholder="Cliente, descrição ou número"></div>
      <div class="campo"><label for="filtro-estado">Estado</label><select id="filtro-estado"><option value="">Todos</option>${opcoes}</select></div>
    </div>
    <div id="lista-notas"></div>`,
    ligar() {
      const atualizar = () => { $("#lista-notas").innerHTML = listaNotas($("#busca").value, $("#filtro-estado").value); };
      $("#busca").addEventListener("input", atualizar);
      $("#filtro-estado").addEventListener("change", atualizar);
      atualizar();
      $("#caixa-postal").addEventListener("click", (e) => {
        const botao = e.currentTarget;
        botao.disabled = true;
        botao.textContent = "Conferindo...";
        setTimeout(() => {
          botao.disabled = false;
          botao.textContent = "Trazer da caixa postal";
          avisar("Caixa postal conferida: nenhuma NFS-e emitida fora do sistema desde a última leitura.");
        }, 1100);
      });
    },
  };
}

// ---------------------------------------------------------------- detalhe e DANFSe

function danfse(n) {
  const c = cliente(n.clienteId);
  const s = SERVICOS[n.servico];
  return `<article class="danfse" aria-label="Prévia do DANFSe">
    <div class="danfse__topo">
      <div><strong>DANFSe</strong><span class="legenda">Documento Auxiliar da NFS-e</span></div>
      <div class="direita mono">${n.numero ? "Nº " + n.numero : "Sem número"}<br><span class="legenda">Emissão ${data(n.emitidaEm)}</span></div>
    </div>
    ${n.chave ? `<div class="danfse__secao"><div class="danfse__rotulo">Chave de acesso</div><div class="mono quebra">${n.chave}</div></div>` : ""}
    <div class="danfse__secao"><div class="danfse__rotulo">Prestador</div>
      <div class="danfse__grade"><strong>${esc(PRESTADOR.nome)}</strong><span class="mono">${formatarDocumento(PRESTADOR.documento)}</span><span>IM <span class="mono">${PRESTADOR.im}</span>, ${PRESTADOR.municipio}/${PRESTADOR.uf}</span></div></div>
    <div class="danfse__secao"><div class="danfse__rotulo">Tomador</div>
      <div class="danfse__grade"><strong>${esc(c.nome)}</strong><span class="mono">${formatarDocumento(c.documento)}</span><span>${esc(c.email)}</span></div>
      ${c.endereco ? `<div class="espaco-pequeno">${enderecoTexto(c.endereco)}</div>` : ""}</div>
    <div class="danfse__secao"><div class="danfse__rotulo">Serviço</div>
      <div class="danfse__grade"><span>Código <span class="mono">${codigoServico(n.servico)}</span><br>${esc(s.nome)}</span><span>NBS <span class="mono">${s.nbs}</span></span><span>Competência <span class="mono">${data(n.competencia)}</span><br>Local: ${PRESTADOR.municipio}/${PRESTADOR.uf}</span></div></div>
    <div class="danfse__secao"><div class="danfse__rotulo">Descrição</div><div>${esc(n.descricao)}</div></div>
    <div class="danfse__secao"><div class="danfse__rotulo">Valores</div>
      <div class="danfse__grade"><span>Valor do serviço<br><span class="mono">${brl(n.valor)}</span></span><span>ISSQN<br>Pelo Simples Nacional</span><span>Tributos aproximados<br><span class="mono">${brl(n.valor * 0.06)}</span></span></div>
      <div class="danfse__total"><span>Valor líquido</span><span class="mono${n.estado === "cancelada" ? " riscado" : ""}">${brl(n.valor)}</span></div></div>
    <div class="danfse__marca">${n.estado === "cancelada" ? "Cancelada<br>" : ""}NFS-e de teste<br>sem validade jurídica</div>
  </article>`;
}

function acoesDoDetalhe(n) {
  if (n.estado === "recusada") return `<a class="botao" href="#/emitir?corrigir=${n.id}">Corrigir e reenviar</a>`;
  if (n.estado === "a_confirmar") return `<button class="botao" id="conferir-agora">Conferir agora</button>`;
  const base = `<a class="botao botao--secundario" href="#/emitir?modelo=${n.id}">Repetir</a>
    <button class="botao botao--secundario" data-acao="pdf" data-id="${n.id}">PDF</button>
    <button class="botao botao--secundario" data-acao="xml" data-id="${n.id}">XML</button>`;
  if (n.estado === "cancelada") return base;
  return base + `<button class="botao botao--secundario" data-acao="email" data-id="${n.id}">Preparar e-mail</button>
    <button class="botao botao--perigo" data-acao="cancelar" data-id="${n.id}">Cancelar</button>`;
}

function telaNota(id) {
  const n = nota(id);
  if (!n) return { titulo: "Nota", html: `<p class="vazio">NFS-e não encontrada. <a href="#/notas">Voltar à lista</a></p>` };
  const c = cliente(n.clienteId);
  const titulo = n.numero ? `NFS-e ${n.numero}` : "NFS-e sem número";
  const avisos = {
    recusada: `<div class="aviso aviso--erro"><strong>Recusada pelo Padrão Nacional.</strong> ${esc(n.detalhe)}</div>`,
    a_confirmar: `<div class="aviso aviso--alerta"><strong>A confirmar.</strong> A DPS foi enviada, mas o Padrão Nacional não respondeu a tempo. O sistema confere de novo toda manhã e nunca reenvia sozinho, para não gerar nota em dobro.</div>`,
    cancelada: `<div class="aviso aviso--info"><strong>Cancelada.</strong> ${esc(n.motivo)}</div>`,
  };
  const modelo = n.modeloId ? nota(n.modeloId) : null;
  return {
    titulo,
    html: `
    <p class="legenda migalha"><a href="#/notas">Notas</a> / ${titulo}</p>
    <div class="titulo-pagina">
      <div><h1>${titulo}</h1><p class="legenda">${esc(c.nome)} · <span class="mono">${brl(n.valor)}</span> · ${estadoHtml(n.estado)}</p></div>
      <div class="botoes">${acoesDoDetalhe(n)}</div>
    </div>
    ${avisos[n.estado] || ""}
    <div class="colunas">
      <div>${danfse(n)}</div>
      <aside>
        <section class="bloco bloco--forte"><h2>Envio</h2>
          <dl class="dados">
            <div><dt>Ambiente</dt><dd>Homologação</dd></div>
            <div><dt>Origem</dt><dd>${n.origem === "api" ? "API, pelo sistema de cobrança" : "Tela"}</dd></div>
            <div><dt>DPS</dt><dd class="mono">Série 900, nº ${40 + n.id}</dd></div>
            ${modelo ? `<div><dt>Modelo</dt><dd>Copiada da <a href="#/notas/${modelo.id}">NFS-e ${modelo.numero}</a></dd></div>` : ""}
          </dl>
        </section>
        <section class="bloco"><h2>Histórico</h2>
          <ul class="eventos">${n.eventos.map((e) => `<li><span class="legenda mono">${dataHora(e.quando)}</span><br>${esc(e.texto)}</li>`).join("")}</ul>
        </section>
      </aside>
    </div>`,
    ligar() {
      const botao = $("#conferir-agora");
      if (!botao) return;
      botao.addEventListener("click", () => {
        botao.disabled = true;
        botao.textContent = "Conferindo...";
        setTimeout(() => {
          const numero = proximoNumero();
          Object.assign(n, { numero, estado: "autorizada", chave: chaveDeAcesso(numero, n.emitidaEm) });
          n.eventos.push({ quando: `${HOJE} ${agora()}`, texto: `Confirmada na consulta: NFS-e ${numero} autorizada` });
          render();
          avisar(`Confirmada: a NFS-e ${numero} foi autorizada.`);
        }, 900);
      });
    },
  };
}

// ---------------------------------------------------------------- emissao

let rascunho = null;
let envio = null;

function telaEmitir(params) {
  const modelo = params.get("modelo") ? nota(params.get("modelo")) : null;
  const corrigindo = params.get("corrigir") ? nota(params.get("corrigir")) : null;
  const base = corrigindo || modelo;
  rascunho = {
    clienteId: base ? base.clienteId : Number(params.get("cliente")) || "",
    servico: base ? base.servico : PERFIL.servicoPadrao,
    descricao: base ? base.descricao : "",
    valor: base ? base.valor : null,
    competencia: corrigindo ? corrigindo.competencia : HOJE,
    modeloId: modelo ? modelo.id : null,
    corrigindoId: corrigindo && corrigindo.estado === "recusada" ? corrigindo.id : null,
  };
  envio = null;
  const titulo = rascunho.corrigindoId ? "Corrigir NFS-e recusada" : "Nova NFS-e";
  const legenda = rascunho.corrigindoId
    ? `Recusada em <span class="mono">${data(corrigindo.emitidaEm)}</span>. ${esc(corrigindo.detalhe)}`
    : modelo
      ? `Copiada da NFS-e <span class="mono">${modelo.numero}</span>. Confira a descrição e a competência antes de emitir.`
      : "Escolha o cliente, descreva o serviço e confira a revisão ao lado.";
  const opcoesClientes = CLIENTES.map((c) => `<option value="${c.id}"${c.id === Number(rascunho.clienteId) ? " selected" : ""}>${esc(c.nome)} · ${formatarDocumento(c.documento)}</option>`).join("");
  const opcoesServicos = Object.entries(SERVICOS).map(([codigo, s]) => `<option value="${codigo}"${codigo === rascunho.servico ? " selected" : ""}>${codigoServico(codigo)} · ${esc(s.nome)}</option>`).join("");
  return {
    titulo,
    html: `
    <div class="titulo-pagina"><div><h1>${titulo}</h1><p class="legenda">${legenda}</p></div></div>
    <div class="emissao">
      <form id="formulario-nfse" novalidate autocomplete="off"><fieldset id="campos">
        <div class="campo"><label for="cliente">Cliente</label>
          <select id="cliente"><option value="">Escolha um cliente</option>${opcoesClientes}</select>
          <a class="legenda" href="#/clientes/novo">Cadastrar cliente novo</a></div>
        <div class="campo"><label for="servico">Serviço</label><select id="servico">${opcoesServicos}</select></div>
        <div class="campo"><label for="descricao">Descrição</label><textarea id="descricao" maxlength="1000">${esc(rascunho.descricao)}</textarea></div>
        <div class="grade-2">
          <div class="campo"><label for="valor">Valor (R$)</label><input id="valor" class="mono" inputmode="decimal" placeholder="0,00" value="${rascunho.valor ? valorCampo(rascunho.valor) : ""}"></div>
          <div class="campo"><label for="competencia">Competência</label><input id="competencia" class="mono" type="date" value="${rascunho.competencia}"></div>
        </div>
        <div class="atalhos"><span class="legenda">Competência:</span>
          <button type="button" class="botao botao--secundario botao--pequeno" data-competencia="${HOJE}">Hoje</button>
          <button type="button" class="botao botao--secundario botao--pequeno" data-competencia="${ultimoDiaDoMesPassado()}">Último dia do mês passado</button></div>
      </fieldset></form>
      <aside id="revisao" class="revisao" aria-label="Revisão da NFS-e" aria-live="polite"></aside>
    </div>`,
    ligar() {
      const formulario = $("#formulario-nfse");
      formulario.addEventListener("input", lerFormulario);
      formulario.addEventListener("change", lerFormulario);
      formulario.addEventListener("submit", (e) => e.preventDefault());
      $$("[data-competencia]").forEach((b) => b.addEventListener("click", () => { $("#competencia").value = b.dataset.competencia; lerFormulario(); }));
      $("#valor").addEventListener("blur", () => { const v = lerValor($("#valor").value); if (v) $("#valor").value = valorCampo(v); });
      renderRevisao();
    },
  };
}

// So redesenha a revisao quando algo mudou: o "change" que o campo dispara ao
// perder o foco chegaria no meio do clique em Emitir e trocaria o botao.
function lerFormulario() {
  const antes = JSON.stringify(rascunho);
  Object.assign(rascunho, {
    clienteId: $("#cliente").value,
    servico: $("#servico").value,
    descricao: $("#descricao").value,
    valor: lerValor($("#valor").value),
    competencia: $("#competencia").value,
  });
  if (JSON.stringify(rascunho) !== antes) renderRevisao();
}

function renderRevisao() {
  const alvo = $("#revisao");
  if (!alvo) return;
  const r = rascunho;
  const c = cliente(r.clienteId);
  const s = SERVICOS[r.servico];
  const falta = (t) => `<span class="falta">${t}</span>`;
  const pedeIbsCbs = r.competencia >= "2027-01-01";
  const bloqueio2027 = pedeIbsCbs && !PERFIL.ibsCbs;
  const pronto = c && r.descricao.trim() && r.valor && r.competencia && !bloqueio2027;
  let fim;
  if (envio === "enviando") {
    fim = `<p class="aviso aviso--info" role="status">${estadoHtml("enviando")}&nbsp; Enviando ao Padrão Nacional. Aguarde a resposta, sem clicar de novo.</p>`;
  } else if (envio && envio.nota) {
    const n = envio.nota;
    fim = `<div class="aviso aviso--sucesso"><strong>NFS-e ${n.numero} autorizada</strong> em <span class="mono">${data(n.emitidaEm)}</span>.</div>
      <div class="legenda">Chave de acesso</div><div class="chave">${n.chave}</div>
      <div class="botoes"><a class="botao" href="#/notas/${n.id}">Ver NFS-e</a>
        <button class="botao botao--secundario" data-acao="pdf" data-id="${n.id}">PDF</button>
        <button class="botao botao--secundario" data-acao="xml" data-id="${n.id}">XML</button>
        <button class="botao botao--secundario" data-acao="email" data-id="${n.id}">Preparar e-mail</button></div>
      <p class="legenda espaco-pequeno"><a href="#/emitir" id="emitir-outra">Emitir outra NFS-e</a></p>`;
  } else if (bloqueio2027) {
    fim = `<p class="aviso aviso--erro" role="alert">A partir das competências de 2027, a NFS-e leva IBS e CBS, e o perfil fiscal ainda não tem esses códigos. Peça ao contador e preencha em <a href="#/configuracoes">Configurações</a>.</p>
      <button class="botao botao--largo" disabled>Emitir NFS-e de teste</button>`;
  } else {
    fim = `<button class="botao botao--largo" id="botao-emitir"${pronto ? "" : " disabled"}>${r.corrigindoId ? "Reenviar NFS-e de teste" : "Emitir NFS-e de teste"}</button>
      <p class="legenda">${pronto ? "Esta NFS-e é de teste, sem validade jurídica." : "Complete o que falta acima para emitir."}</p>`;
  }
  alvo.innerHTML = `
    <div class="revisao__topo"><h2>O que vai na NFS-e</h2><span class="selo-ambiente">Homologação</span></div>
    <dl class="dados">
      <div><dt>Prestador</dt><dd>${esc(PRESTADOR.nome)}, <span class="mono">${formatarDocumento(PRESTADOR.documento)}</span>. IM <span class="mono">${PRESTADOR.im}</span>.</dd></div>
      <div><dt>Tomador</dt><dd>${c ? `${esc(c.nome)}, <span class="mono">${formatarDocumento(c.documento)}</span>` : falta("Falta escolher")}</dd></div>
      <div><dt>Endereço</dt><dd>${c ? (c.endereco ? enderecoTexto(c.endereco) : "Sem endereço: vão só documento e nome.") : "Vem do cliente"}</dd></div>
      <div><dt>Serviço</dt><dd>Código <span class="mono">${codigoServico(r.servico)}</span>, NBS <span class="mono">${s.nbs}</span>, prestado em ${PRESTADOR.municipio} <span class="mono">${PRESTADOR.ibge}</span></dd></div>
      <div><dt>Descrição</dt><dd>${r.descricao.trim() ? esc(r.descricao.trim()).replace(/\n/g, "<br>") : falta("Falta escrever")}</dd></div>
      <div><dt>Competência</dt><dd class="mono">${r.competencia ? data(r.competencia) : falta("Falta informar")}</dd></div>
      <div><dt>Tributos</dt><dd>${PERFIL.regime}. ISSQN pelo Simples, não retido. Alíquota aproximada de <span class="mono">${PERFIL.aliquotaAprox}%</span>.</dd></div>
      ${pedeIbsCbs && PERFIL.ibsCbs ? `<div><dt>IBS e CBS</dt><dd>Operação <span class="mono">${PERFIL.ibsCbs.cIndOp}</span>, CST <span class="mono">${PERFIL.ibsCbs.cst}</span>, classificação <span class="mono">${PERFIL.ibsCbs.cClassTrib}</span></dd></div>` : ""}
    </dl>
    <div class="revisao__valor"><span>Valor do serviço</span><span class="revisao__numero">${brl(r.valor || 0)}</span></div>
    <div class="revisao__envio">${fim}</div>`;
  const botao = $("#botao-emitir");
  if (botao) botao.addEventListener("click", emitir);
  const outra = $("#emitir-outra");
  if (outra) outra.addEventListener("click", (e) => { e.preventDefault(); if (location.hash === "#/emitir") render(); else location.hash = "#/emitir"; });
  $("#campos").disabled = envio !== null;
}

function emitir() {
  envio = "enviando";
  renderRevisao();
  setTimeout(() => {
    const r = rascunho;
    const numero = proximoNumero();
    const quando = `${HOJE} ${agora()}`;
    let n;
    if (r.corrigindoId) {
      n = nota(r.corrigindoId);
      Object.assign(n, { servico: r.servico, descricao: r.descricao.trim(), valor: r.valor, competencia: r.competencia, emitidaEm: HOJE, numero, estado: "autorizada", chave: chaveDeAcesso(numero, HOJE) });
      n.eventos.push({ quando, texto: "Corrigida e reenviada com a mesma série e o mesmo número de DPS" }, { quando, texto: `NFS-e ${numero} autorizada` });
    } else {
      const id = proximoId();
      n = {
        id, numero, clienteId: Number(r.clienteId), servico: r.servico, descricao: r.descricao.trim(), valor: r.valor,
        competencia: r.competencia, emitidaEm: HOJE, estado: "autorizada", origem: "tela", modeloId: r.modeloId,
        chave: chaveDeAcesso(numero, HOJE),
        eventos: [{ quando, texto: `DPS enviada ao Padrão Nacional, série 900, número ${40 + id}` }, { quando, texto: `NFS-e ${numero} autorizada` }],
      };
      NOTAS.push(n);
    }
    envio = { nota: n };
    renderRevisao();
  }, 1400);
}

// ---------------------------------------------------------------- clientes

function itensClientes(termo, atualId) {
  const t = termo.trim().toLowerCase();
  const d = so(termo);
  const lista = CLIENTES.filter((c) => !t || c.nome.toLowerCase().includes(t) || (d && c.documento.includes(d)));
  if (!lista.length) return `<li class="vazio">Nenhum cliente com essa busca.</li>`;
  return lista.map((c) => `<li><a href="#/clientes/${c.id}"${c.id === atualId ? ' class="ativo"' : ""}><strong>${esc(c.nome)}</strong><span class="legenda mono">${formatarDocumento(c.documento)}</span></a></li>`).join("");
}

function fichaCliente(c) {
  const notas = NOTAS.filter((n) => n.clienteId === c.id).sort((a, b) => b.emitidaEm.localeCompare(a.emitidaEm) || b.id - a.id);
  return `
    <section class="bloco bloco--forte">
      <div class="titulo-pagina titulo-pagina--bloco">
        <div><h2 class="titulo-ficha">${esc(c.nome)}</h2><p class="legenda mono sem-margem">${c.documento.length === 14 ? "CNPJ" : "CPF"} ${formatarDocumento(c.documento)}</p></div>
        <a class="botao" href="#/emitir?cliente=${c.id}">Emitir NFS-e</a>
      </div>
      <dl class="dados">
        <div><dt>E-mail</dt><dd>${esc(c.email)}</dd></div>
        <div><dt>Endereço</dt><dd>${c.endereco ? enderecoTexto(c.endereco) : "Sem endereço. Para pessoa física, a NFS-e pode ir só com documento e nome."}</dd></div>
        ${c.endereco ? `<div><dt>Município</dt><dd>${esc(c.endereco.municipio)}/${esc(c.endereco.uf)}, código IBGE <span class="mono">${esc(c.endereco.ibge)}</span></dd></div>` : ""}
        <div><dt>Faturado</dt><dd><span class="mono">${brl(soma(autorizadas(notas)))}</span> em ${autorizadas(notas).length} NFS-e autorizadas</dd></div>
      </dl>
    </section>
    <section><h2>NFS-e deste cliente</h2>${notas.length ? notas.map(linhaNota).join("") : `<p class="vazio">Nenhuma NFS-e ainda.</p>`}</section>`;
}

function formularioCliente() {
  return `
    <section class="bloco bloco--forte">
      <h2 class="titulo-ficha">Novo cliente</h2>
      <form id="form-cliente" novalidate autocomplete="off">
        <div class="escolha" role="radiogroup" aria-label="Tipo de cliente">
          <label><input type="radio" name="tipo" value="PJ" checked> Pessoa jurídica</label>
          <label><input type="radio" name="tipo" value="PF"> Pessoa física</label>
        </div>
        <div class="campo"><label for="doc" id="rotulo-doc">CNPJ</label>
          <div class="campo-com-botao"><input id="doc" class="mono" inputmode="numeric" placeholder="00.000.000/0000-00">
            <button type="button" class="botao botao--secundario" id="buscar-doc">Buscar dados</button></div>
          <span class="legenda" id="dica-doc">Para testar: <button type="button" class="link" data-exemplo="77888999000181">77.888.999/0001-81</button></span></div>
        <p id="aviso-doc" class="aviso" hidden></p>
        <div class="campo"><label for="nome" id="rotulo-nome">Razão social</label><input id="nome"></div>
        <div class="campo"><label for="email">E-mail para a nota</label><input id="email" type="email" placeholder="financeiro@example.com"></div>
        <h3 class="espaco-topo-pequeno">Endereço <span class="legenda">(opcional para pessoa física)</span></h3>
        <div class="grade-3">
          <div class="campo"><label for="cep">CEP</label><input id="cep" class="mono" inputmode="numeric" placeholder="00000-000"></div>
          <div class="campo"><label for="municipio">Município</label><input id="municipio" readonly placeholder="Vem do CEP"></div>
          <div class="campo"><label for="ibge">Código IBGE</label><input id="ibge" class="mono" readonly placeholder="Vem do CEP"></div>
        </div>
        <div class="grade-3">
          <div class="campo"><label for="logradouro">Logradouro</label><input id="logradouro"></div>
          <div class="campo"><label for="numero">Número</label><input id="numero"></div>
          <div class="campo"><label for="bairro">Bairro</label><input id="bairro"></div>
        </div>
        <p id="erro-cliente" class="aviso aviso--erro" hidden></p>
        <div class="botoes"><button class="botao" type="submit">Salvar cliente</button><a class="botao botao--secundario" href="#/clientes">Cancelar</a></div>
      </form>
    </section>`;
}

function ligarFormularioCliente() {
  const form = $("#form-cliente");
  const doc = $("#doc");
  let cepAchado = null;
  const tipo = () => $("input[name=tipo]:checked", form).value;
  const mostrar = (el, classe, html) => { el.className = "aviso " + classe; el.innerHTML = html; el.hidden = !html; };

  $$("input[name=tipo]", form).forEach((r) => r.addEventListener("change", () => {
    const pj = tipo() === "PJ";
    $("#rotulo-doc").textContent = pj ? "CNPJ" : "CPF";
    doc.placeholder = pj ? "00.000.000/0000-00" : "000.000.000-00";
    doc.value = mascaraDocumento(doc.value, tipo());
    $("#buscar-doc").hidden = !pj;
    $("#dica-doc").hidden = !pj;
    $("#rotulo-nome").textContent = pj ? "Razão social" : "Nome completo";
    $("#aviso-doc").hidden = true;
  }));
  doc.addEventListener("input", () => { doc.value = mascaraDocumento(doc.value, tipo()); });

  const preencherCep = (cep) => {
    cepAchado = CEPS[cep] || null;
    if (!cepAchado) return false;
    $("#cep").value = formatarCep(cep);
    $("#municipio").value = `${cepAchado.municipio}/${cepAchado.uf}`;
    $("#ibge").value = cepAchado.ibge;
    if (!$("#logradouro").value) $("#logradouro").value = cepAchado.logradouro;
    if (!$("#bairro").value) $("#bairro").value = cepAchado.bairro;
    return true;
  };

  const buscar = () => {
    const d = so(doc.value);
    const aviso = $("#aviso-doc");
    if (!cnpjValido(d)) return mostrar(aviso, "aviso--erro", "CNPJ inválido: confira os dígitos.");
    const existente = CLIENTES.find((c) => c.documento === d);
    if (existente) return mostrar(aviso, "aviso--alerta", `Este CNPJ já é cliente: <a href="#/clientes/${existente.id}">${esc(existente.nome)}</a>.`);
    const botao = $("#buscar-doc");
    botao.disabled = true;
    botao.textContent = "Buscando...";
    setTimeout(() => {
      botao.disabled = false;
      botao.textContent = "Buscar dados";
      const achado = BASE_PUBLICA[d];
      if (!achado) return mostrar(aviso, "aviso--alerta", "Não achamos este CNPJ na base pública. Preencha à mão.");
      $("#nome").value = achado.nome;
      $("#numero").value = achado.endereco.numero;
      $("#logradouro").value = achado.endereco.logradouro;
      $("#bairro").value = achado.endereco.bairro;
      preencherCep(achado.endereco.cep);
      mostrar(aviso, "aviso--sucesso", "Razão social e endereço vieram da base pública da Receita. Confira antes de salvar.");
    }, 700);
  };
  $("#buscar-doc").addEventListener("click", buscar);
  $("[data-exemplo]", form).addEventListener("click", (e) => { doc.value = mascaraDocumento(e.currentTarget.dataset.exemplo, "PJ"); buscar(); });

  $("#cep").addEventListener("input", (e) => { e.target.value = so(e.target.value).slice(0, 8).replace(/^(\d{5})(\d)/, "$1-$2"); });
  $("#cep").addEventListener("blur", () => {
    const cep = so($("#cep").value);
    if (!cep) { cepAchado = null; $("#municipio").value = ""; $("#ibge").value = ""; return; }
    if (!preencherCep(cep)) {
      $("#municipio").value = "";
      $("#ibge").value = "";
      mostrar($("#aviso-doc"), "aviso--alerta", "CEP não encontrado. Na demonstração, use 01010-000 ou 20010-000.");
    }
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const d = so(doc.value);
    const pj = tipo() === "PJ";
    const nome = $("#nome").value.trim();
    const email = $("#email").value.trim().toLowerCase();
    const temEndereco = ["#cep", "#logradouro", "#numero", "#bairro"].some((s) => $(s).value.trim());
    const erros = [];
    if (!(pj ? cnpjValido(d) : cpfValido(d))) erros.push(pj ? "CNPJ inválido." : "CPF inválido.");
    else if (CLIENTES.some((c) => c.documento === d)) erros.push("Este documento já é cliente.");
    if (nome.length < 3) erros.push(pj ? "Falta a razão social." : "Falta o nome.");
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) erros.push("E-mail inválido.");
    if (pj && !temEndereco) erros.push("Pessoa jurídica precisa de endereço.");
    if (temEndereco && (!cepAchado || !$("#logradouro").value.trim() || !$("#numero").value.trim())) erros.push("Complete o endereço: CEP encontrado, logradouro e número.");
    const erro = $("#erro-cliente");
    if (erros.length) { erro.textContent = erros.join(" "); erro.hidden = false; return; }
    const id = Math.max(...CLIENTES.map((c) => c.id)) + 1;
    CLIENTES.push({
      id, nome, documento: d, email,
      endereco: temEndereco ? { logradouro: $("#logradouro").value.trim(), numero: $("#numero").value.trim(), bairro: $("#bairro").value.trim(), cep: so($("#cep").value), municipio: cepAchado.municipio, uf: cepAchado.uf, ibge: cepAchado.ibge } : null,
    });
    location.hash = `#/clientes/${id}`;
    avisar("Cliente cadastrado. Já dá para emitir NFS-e para ele.");
  });
}

function telaClientes(selecionado) {
  const novo = selecionado === "novo";
  const atual = novo ? null : cliente(selecionado) || CLIENTES[0];
  return {
    titulo: novo ? "Novo cliente" : "Clientes",
    html: `
    <div class="titulo-pagina">
      <div><h1>Clientes</h1><p class="legenda">Cadastre uma vez e emita quantas vezes precisar. Com o CNPJ, o resto vem da base pública.</p></div>
      <a class="botao" href="#/clientes/novo">Novo cliente</a>
    </div>
    <div class="clientes">
      <div>
        <div class="campo sem-margem"><label for="busca-cliente">Buscar</label><input id="busca-cliente" type="search" placeholder="Nome ou documento"></div>
        <ul class="lista-clientes" id="lista-clientes">${itensClientes("", atual && atual.id)}</ul>
      </div>
      <div>${novo ? formularioCliente() : fichaCliente(atual)}</div>
    </div>`,
    ligar() {
      $("#busca-cliente").addEventListener("input", (e) => { $("#lista-clientes").innerHTML = itensClientes(e.target.value, atual && atual.id); });
      if (novo) ligarFormularioCliente();
    },
  };
}

// ---------------------------------------------------------------- API

const ENDPOINTS = [
  ["POST", "/v1/clientes", "Cadastra um cliente. Com só o CNPJ, completa razão social e endereço."],
  ["GET", "/v1/clientes?documento=", "Busca um cliente pelo CNPJ ou CPF."],
  ["POST", "/v1/nfse", "Emite uma NFS-e. Responde na hora com o id e avisa o resultado por webhook."],
  ["GET", "/v1/nfse/{id}", "Estado, número, chave de acesso e motivo da recusa, se houver."],
  ["GET", "/v1/nfse/{id}/pdf", "DANFSe em PDF."],
  ["GET", "/v1/nfse/{id}/xml", "XML autorizado, assinado pelo Padrão Nacional."],
  ["POST", "/v1/nfse/{id}/cancelamento", "Cancela com motivo e justificativa."],
  ["GET", "/v1/nfse?competencia=2026-11", "Lista por competência, para conciliação."],
];

const CORPO_EXEMPLO = {
  tomador: { documento: "11222333000181" },
  servico: { codigo_tributacao_nacional: "010701" },
  descricao: "Horas extras de suporte, novembro de 2026",
  valor: 480.0,
  competencia: HOJE,
};
const URL_API = "https://api.emissor.example/v1/nfse";
const CHAVE_IDEMPOTENCIA = "pedido-8812";

function exemploCodigo(linguagem) {
  const json = JSON.stringify(CORPO_EXEMPLO, null, 2).replace('"valor": 480', '"valor": 480.00');
  if (linguagem === "Python") {
    return `import os
import requests

resposta = requests.post(
    "${URL_API}",
    headers={
        "Authorization": f"Bearer {os.environ['NFSE_CHAVE']}",
        "Idempotency-Key": "${CHAVE_IDEMPOTENCIA}",
    },
    json=${json.replace(/\n/g, "\n    ")},
    timeout=30,
)
resposta.raise_for_status()
print(resposta.json()["id"])`;
  }
  if (linguagem === "JavaScript") {
    return `const resposta = await fetch("${URL_API}", {
  method: "POST",
  headers: {
    "Authorization": \`Bearer \${process.env.NFSE_CHAVE}\`,
    "Idempotency-Key": "${CHAVE_IDEMPOTENCIA}",
    "Content-Type": "application/json",
  },
  body: JSON.stringify(${json.replace(/\n/g, "\n  ")}),
});
const nfse = await resposta.json();`;
  }
  return `curl ${URL_API} \\
  -H "Authorization: Bearer $NFSE_CHAVE" \\
  -H "Idempotency-Key: ${CHAVE_IDEMPOTENCIA}" \\
  -H "Content-Type: application/json" \\
  -d '${json}'`;
}

let notaDaApi = null;

function testarApi() {
  const saida = $("#saida");
  const botao = $("#testar");
  $("#console").hidden = false;
  botao.disabled = true;
  const linhas = [`> POST /v1/nfse   Idempotency-Key: ${CHAVE_IDEMPOTENCIA}`];
  const escrever = () => { saida.textContent = linhas.join("\n"); };
  if (notaDaApi) {
    linhas.push("< 200 OK   (chave de idempotência já usada: devolve a mesma NFS-e, sem emitir de novo)",
      JSON.stringify({ id: `nfse_${notaDaApi.id}`, estado: notaDaApi.estado, numero: notaDaApi.numero }, null, 2));
    escrever();
    botao.disabled = false;
    return;
  }
  escrever();
  setTimeout(() => {
    linhas.push("< 202 Accepted", JSON.stringify({ id: `nfse_${proximoId()}`, estado: "enviando", ambiente: "homologacao", links: { self: `/v1/nfse/nfse_${proximoId()}` } }, null, 2));
    escrever();
  }, 500);
  setTimeout(() => {
    const id = proximoId();
    const numero = proximoNumero();
    const quando = `${HOJE} ${agora()}`;
    notaDaApi = {
      id, numero, clienteId: 1, servico: CORPO_EXEMPLO.servico.codigo_tributacao_nacional, descricao: CORPO_EXEMPLO.descricao,
      valor: CORPO_EXEMPLO.valor, competencia: HOJE, emitidaEm: HOJE, estado: "autorizada", origem: "api",
      chave: chaveDeAcesso(numero, HOJE),
      eventos: [
        { quando, texto: `Pedido recebido pela API, com Idempotency-Key ${CHAVE_IDEMPOTENCIA}` },
        { quando, texto: `DPS enviada ao Padrão Nacional, série 900, número ${40 + id}` },
        { quando, texto: `NFS-e ${numero} autorizada` },
        { quando, texto: "Webhook nfse.autorizada entregue ao sistema de cobrança (200)" },
      ],
    };
    NOTAS.push(notaDaApi);
    linhas.push("", "< webhook nfse.autorizada  ->  https://cobranca.example.com/webhooks/nfse",
      JSON.stringify({ evento: "nfse.autorizada", nfse: { id: `nfse_${id}`, numero, chave_de_acesso: notaDaApi.chave, valor: CORPO_EXEMPLO.valor, pdf: `/v1/nfse/nfse_${id}/pdf`, xml: `/v1/nfse/nfse_${id}/xml` } }, null, 2),
      "  entregue: 200 OK em 184 ms");
    escrever();
    botao.disabled = false;
    botao.textContent = "Enviar o mesmo pedido de novo";
    avisar(`NFS-e ${numero} autorizada pela API. Ela já aparece em Notas.`);
  }, 1900);
}

function telaApi() {
  const abas = ["curl", "Python", "JavaScript"];
  return {
    titulo: "API",
    html: `
    <div class="titulo-pagina">
      <div><h1>API</h1><p class="legenda">Tudo o que a tela faz também está na API: cadastrar cliente, emitir, consultar, baixar PDF e XML e cancelar.</p></div>
      <button class="botao botao--secundario" id="ir-endpoints">Ver endpoints</button>
    </div>
    <div class="colunas">
      <div>
        <section class="bloco bloco--forte"><h2>Emita pelo seu sistema</h2>
          <p>O ERP, o sistema de cobrança ou a loja virtual manda um pedido e recebe a NFS-e autorizada de volta, por webhook. Quem não quer integrar usa a tela. Os dois caminhos passam pelas mesmas regras.</p>
          <ul class="pendencias">
            <li><span><strong>Sem nota em dobro.</strong> O mesmo pedido, com a mesma <span class="mono">Idempotency-Key</span>, nunca gera duas NFS-e.</span></li>
            <li><span><strong>Homologação primeiro.</strong> Cada chave pertence a um ambiente, e a de teste nunca emite nota real.</span></li>
            <li><span><strong>Webhook assinado.</strong> Cada entrega leva o cabeçalho <span class="mono">X-Assinatura</span>, um HMAC-SHA256 do corpo.</span></li>
            <li><span><strong>Recusa explicada.</strong> Quando o Padrão Nacional recusa, a resposta traz o código e o motivo em português.</span></li>
          </ul>
        </section>
        <section class="bloco"><h2>Exemplo: emitir uma NFS-e</h2>
          <div class="abas" role="tablist">${abas.map((a, i) => `<button role="tab" aria-selected="${i === 0}" data-aba="${a}">${a}</button>`).join("")}</div>
          <pre class="codigo" id="codigo-exemplo"></pre>
          <div class="botoes espaco-pequeno"><button class="botao" id="testar">Testar agora em homologação</button></div>
          <div class="console" id="console" hidden><pre class="codigo" id="saida"></pre></div>
        </section>
        <section class="bloco" id="endpoints"><h2>Endpoints</h2>
          <div class="tabela-rolavel"><table class="tabela">
            <thead><tr><th>Método</th><th>Caminho</th><th>Para quê</th></tr></thead>
            <tbody>${ENDPOINTS.map(([m, caminho, texto]) => `<tr><td><span class="metodo${m === "GET" ? " metodo--get" : ""}">${m}</span></td><td class="mono">${esc(caminho)}</td><td>${texto}</td></tr>`).join("")}</tbody>
          </table></div>
        </section>
      </div>
      <aside>
        <section class="bloco bloco--forte"><h2>Chaves de acesso</h2>
          <dl class="dados">
            <div><dt>Homologação</dt><dd><span class="mono">nfse_test_••••••a90b</span><br><span class="legenda">Criada em 02/11/2026. Usada hoje.</span></dd></div>
            <div><dt>Produção</dt><dd>Liberada depois do primeiro envio aprovado em homologação.<br><span class="legenda">Bloqueada na demonstração.</span></dd></div>
          </dl>
          <div id="chave-nova"></div>
          <button class="botao botao--secundario botao--largo espaco-pequeno" id="gerar-chave">Gerar chave de homologação</button>
        </section>
        <section class="bloco"><h2>Webhook</h2>
          <div class="campo"><label for="url-webhook">Endereço</label><input id="url-webhook" class="mono" value="https://cobranca.example.com/webhooks/nfse"></div>
          <div class="rotulo">Eventos</div>
          ${["nfse.autorizada", "nfse.recusada", "nfse.cancelada"].map((e) => `<label class="marcar"><input type="checkbox" checked> <span class="mono">${e}</span></label>`).join("")}
          <h3 class="espaco-topo-pequeno">Últimas entregas</h3>
          <table class="tabela"><tbody>
            <tr><td class="mono">05/11 06:00</td><td class="mono">nfse.autorizada</td><td class="mono direita">200</td></tr>
            <tr><td class="mono">05/11 06:00</td><td class="mono">nfse.autorizada</td><td class="mono direita">200</td></tr>
            <tr><td class="mono">05/10 06:00</td><td class="mono">nfse.autorizada</td><td class="mono direita">200</td></tr>
          </tbody></table>
        </section>
      </aside>
    </div>`,
    ligar() {
      const mostrarAba = (aba) => {
        $$("[data-aba]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.aba === aba)));
        $("#codigo-exemplo").textContent = exemploCodigo(aba);
      };
      $$("[data-aba]").forEach((b) => b.addEventListener("click", () => mostrarAba(b.dataset.aba)));
      mostrarAba("curl");
      $("#testar").addEventListener("click", testarApi);
      if (notaDaApi) $("#testar").textContent = "Enviar o mesmo pedido de novo";
      $("#ir-endpoints").addEventListener("click", () => $("#endpoints").scrollIntoView({ behavior: "smooth" }));
      $("#gerar-chave").addEventListener("click", () => {
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        const chave = "nfse_test_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
        $("#chave-nova").innerHTML = `<p class="aviso aviso--alerta espaco-pequeno">Copie agora: a chave não aparece de novo. Guarde num cofre de senhas, nunca no código.</p>
          <div class="chave-nova">${chave}</div>
          <button class="botao botao--secundario botao--pequeno" id="copiar-chave">Copiar</button>`;
        $("#copiar-chave").addEventListener("click", () => {
          navigator.clipboard?.writeText(chave).then(() => avisar("Chave copiada."), () => avisar("Não deu para copiar. Selecione a chave e copie à mão."));
        });
      });
    },
  };
}

// ---------------------------------------------------------------- configuracoes

function telaConfiguracoes() {
  const dias = diasAte(CERTIFICADO.validade);
  const ibs = PERFIL.ibsCbs;
  return {
    titulo: "Configurações",
    html: `
    <div class="titulo-pagina"><div><h1>Configurações</h1><p class="legenda">Empresa emissora, certificado, ambiente e perfil fiscal.</p></div></div>
    <div class="grade-blocos">
      <section class="bloco bloco--forte"><h2>Empresa emissora</h2>
        <dl class="dados">
          <div><dt>Razão social</dt><dd>${esc(PRESTADOR.nome)}</dd></div>
          <div><dt>CNPJ</dt><dd class="mono">${formatarDocumento(PRESTADOR.documento)}</dd></div>
          <div><dt>Inscrição municipal</dt><dd class="mono">${PRESTADOR.im}</dd></div>
          <div><dt>Município</dt><dd>${PRESTADOR.municipio}/${PRESTADOR.uf}, IBGE <span class="mono">${PRESTADOR.ibge}</span></dd></div>
        </dl>
      </section>
      <section class="bloco bloco--forte"><h2>Certificado digital</h2>
        <p class="aviso aviso--alerta">Vence em <strong>${dias} dias</strong>. O aviso fica no topo de todas as telas até a troca.</p>
        <dl class="dados">
          <div><dt>Tipo</dt><dd>${CERTIFICADO.tipo}, arquivo .pfx</dd></div>
          <div><dt>Titular</dt><dd>${CERTIFICADO.titular}</dd></div>
          <div><dt>CNPJ</dt><dd class="mono">${formatarDocumento(CERTIFICADO.documento)}</dd></div>
          <div><dt>Validade</dt><dd class="mono">${data(CERTIFICADO.validade)}</dd></div>
        </dl>
        <p class="legenda espaco-pequeno">O arquivo e a senha ficam cifrados no servidor e nunca aparecem na tela nem nos registros.</p>
        <button class="botao botao--secundario" disabled>Trocar certificado</button> <span class="legenda">Desligado na demonstração</span>
      </section>
      <section class="bloco"><h2>Ambiente</h2>
        <div class="escolha"><label><input type="radio" name="ambiente" checked> Homologação</label><label><input type="radio" name="ambiente" disabled> Produção</label></div>
        <p class="legenda sem-margem">Sem configuração explícita, tudo acontece em homologação, e o ambiente aparece no topo de toda página. Na produção, o botão de emitir muda de cor e passa a dizer "Emitir NFS-e real".</p>
      </section>
      <section class="bloco"><h2>Perfil fiscal</h2>
        <dl class="dados">
          <div><dt>Regime</dt><dd>${PERFIL.regime} <span class="mono legenda">opSimpNac ${PERFIL.opSimpNac}</span></dd></div>
          <div><dt>Apuração</dt><dd>Pelo Simples Nacional <span class="mono legenda">regApTribSN ${PERFIL.regApTribSN}</span></dd></div>
          <div><dt>ISSQN</dt><dd>Operação tributável, não retido <span class="mono legenda">tribISSQN ${PERFIL.tribISSQN}, tpRetISSQN ${PERFIL.tpRetISSQN}</span></dd></div>
          <div><dt>Tributos</dt><dd>Alíquota aproximada de <span class="mono">${PERFIL.aliquotaAprox}%</span></dd></div>
          <div><dt>Serviço padrão</dt><dd><span class="mono">${codigoServico(PERFIL.servicoPadrao)}</span> · ${SERVICOS[PERFIL.servicoPadrao].nome}</dd></div>
          <div><dt>IBS e CBS</dt><dd>${ibs
            ? `Operação <span class="mono">${ibs.cIndOp}</span>, CST <span class="mono">${ibs.cst}</span>, classificação <span class="mono">${ibs.cClassTrib}</span>`
            : `<span class="falta">Não preenchido.</span> Obrigatório nas competências de 2027 em diante. Peça os códigos ao contador.`}</dd></div>
        </dl>
        ${ibs ? "" : `<button class="botao botao--secundario espaco-pequeno" id="preencher-ibs">Preencher IBS e CBS de exemplo</button>`}
      </section>
    </div>`,
    ligar() {
      const botao = $("#preencher-ibs");
      if (botao) botao.addEventListener("click", () => {
        PERFIL.ibsCbs = { cIndOp: "100301", cst: "000", cClassTrib: "000001" };
        render();
        avisar("Códigos de IBS e CBS de exemplo preenchidos. Agora a emissão aceita competências de 2027.");
      });
    },
  };
}

// ---------------------------------------------------------------- rotas

function rota() {
  const [caminho, busca] = location.hash.replace(/^#\/?/, "").split("?");
  return { partes: caminho.split("/").filter(Boolean), params: new URLSearchParams(busca || "") };
}

function render() {
  const { partes, params } = rota();
  const secao = partes[0] || "painel";
  const telas = {
    painel: telaPainel,
    notas: () => (partes[1] ? telaNota(partes[1]) : telaNotas()),
    emitir: () => telaEmitir(params),
    clientes: () => telaClientes(partes[1]),
    api: telaApi,
    configuracoes: telaConfiguracoes,
  };
  const tela = (telas[secao] || telaPainel)();
  fecharModal();
  $("#conteudo").innerHTML = tela.html;
  $$(".nav a").forEach((a) => a.classList.toggle("ativo", a.dataset.nav === secao));
  document.title = `${tela.titulo} - Emissor NFS-e`;
  window.scrollTo(0, 0);
  if (tela.ligar) tela.ligar();
}

document.addEventListener("click", (e) => {
  if (e.target.closest("[data-fechar]")) { fecharModal(); return; }
  const link = e.target.closest("a[href^='#/']");
  if (link && link.getAttribute("href") === location.hash) { e.preventDefault(); render(); return; }
  const botao = e.target.closest("[data-acao]");
  if (!botao) return;
  const n = nota(botao.dataset.id);
  const acoes = { pdf: mostrarPdf, xml: mostrarXml, email: prepararEmail, cancelar };
  if (n && acoes[botao.dataset.acao]) acoes[botao.dataset.acao](n);
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#modal").hidden) fecharModal(); });
window.addEventListener("hashchange", render);

alertaGeral();
render();
