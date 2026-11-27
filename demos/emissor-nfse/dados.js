// Dados fictícios com identificadores de demonstração e e-mails em example.com.
"use strict";

const HOJE = "2026-11-24";

const PRESTADOR = {
  nome: "Exemplo Serviços Digitais Ltda",
  documento: "CNPJ-DEMO-EMISSOR",
  im: "IM-DEMO",
  municipio: "São Paulo",
  uf: "SP",
  ibge: "3550308",
  email: "contato@example.com",
};

const CERTIFICADO = {
  tipo: "A1",
  titular: "EXEMPLO SERVICOS DIGITAIS LTDA",
  documento: PRESTADOR.documento,
  validade: "2027-01-02",
};

const SERVICOS = {
  "010101": { nome: "Análise e desenvolvimento de sistemas", nbs: "115021000" },
  "010701": { nome: "Suporte técnico em informática", nbs: "115013000" },
  "170101": { nome: "Assessoria ou consultoria", nbs: "113051000" },
};

const PERFIL = {
  regime: "Simples Nacional, ME ou EPP",
  opSimpNac: "3",
  regApTribSN: "1",
  tribISSQN: "1",
  tpRetISSQN: "1",
  aliquotaAprox: "6,00",
  servicoPadrao: "010101",
  ibsCbs: null,
};

const CLIENTES = [
  { id: 1, nome: "Comércio Exemplo A Ltda.", documento: "CNPJ-DEMO-A", email: "financeiro@example.com",
    endereco: { logradouro: "Rua das Palmeiras", numero: "120", bairro: "Centro", cep: "01010000", municipio: "São Paulo", uf: "SP", ibge: "3550308" } },
  { id: 2, nome: "Papelaria Exemplo B Ltda.", documento: "CNPJ-DEMO-B", email: "compras@example.com",
    endereco: { logradouro: "Avenida das Andorinhas", numero: "45", bairro: "Jardim Primavera", cep: "13010000", municipio: "Campinas", uf: "SP", ibge: "3509502" } },
  { id: 3, nome: "Clínica Exemplo C Ltda.", documento: "CNPJ-DEMO-C", email: "adm@example.com",
    endereco: { logradouro: "Rua dos Ipês", numero: "900", bairro: "Gonzaga", cep: "11060000", municipio: "Santos", uf: "SP", ibge: "3548500" } },
  { id: 4, nome: "Oficina Exemplo D Ltda.", documento: "CNPJ-DEMO-D", email: "oficina@example.com",
    endereco: { logradouro: "Rua do Exemplo", numero: "77", bairro: "Mooca", cep: "03101000", municipio: "São Paulo", uf: "SP", ibge: "3550308" } },
  { id: 5, nome: "Pessoa Exemplo E", documento: "CPF-DEMO-E", email: "ana@example.com", endereco: null },
];

const DOCUMENTO_EXEMPLO = { PJ: "CNPJ-DEMO-NOVO", PF: "CPF-DEMO-NOVO" };
const EMPRESA_EXEMPLO = {
  nome: "Transportadora Exemplo F Ltda.",
  endereco: { logradouro: "Rua das Acácias", numero: "310", bairro: "Vila Nova", cep: "04001000", municipio: "São Paulo", uf: "SP", ibge: "3550308" },
};
const CEPS = {
  "01010000": { logradouro: "Rua das Palmeiras", bairro: "Centro", municipio: "São Paulo", uf: "SP", ibge: "3550308" },
  "04001000": { logradouro: "Rua das Acácias", bairro: "Vila Nova", municipio: "São Paulo", uf: "SP", ibge: "3550308" },
  "13010000": { logradouro: "Avenida das Andorinhas", bairro: "Jardim Primavera", municipio: "Campinas", uf: "SP", ibge: "3509502" },
  "20010000": { logradouro: "Rua do Mercado", bairro: "Centro", municipio: "Rio de Janeiro", uf: "RJ", ibge: "3304557" },
};

function chaveDeAcesso(numero, data) {
  return `DEMO-${data}-${numero}`;
}

function novaNota(id, numero, clienteId, servico, descricao, valor, data, estado, origem, extra = {}) {
  const hora = origem === "api" ? "06:00" : "10:" + String(10 + id).padStart(2, "0");
  const eventos = [];
  if (origem === "api") eventos.push({ quando: data + " " + hora, texto: "Pedido recebido pela API, com Idempotency-Key cobranca-" + data.slice(0, 7) + "-" + clienteId });
  eventos.push({ quando: data + " " + hora, texto: "DPS enviada ao Padrão Nacional, série 900, número " + (40 + id) });
  if (estado === "autorizada" || estado === "cancelada") {
    eventos.push({ quando: data + " " + hora, texto: "NFS-e " + numero + " autorizada" });
    if (origem === "api") eventos.push({ quando: data + " " + hora, texto: "Webhook nfse.autorizada entregue ao sistema de cobrança (200)" });
    else eventos.push({ quando: data + " " + hora, texto: "Rascunho de e-mail ao cliente criado, com PDF e XML anexos" });
  }
  if (estado === "recusada") eventos.push({ quando: data + " " + hora, texto: "Recusada pelo Padrão Nacional" });
  if (estado === "a_confirmar") eventos.push({ quando: data + " " + hora, texto: "Sem resposta do Padrão Nacional a tempo. O sistema confere de novo toda manhã, sem reenviar" });
  if (estado === "cancelada") eventos.push({ quando: data + " 15:40", texto: "Cancelada: " + extra.motivo });
  return {
    id, numero, clienteId, servico, descricao, valor, competencia: data, emitidaEm: data, estado, origem,
    chave: numero ? chaveDeAcesso(numero, data) : null, eventos, ...extra,
  };
}

const NOTAS = [
  novaNota(1, 24, 1, "010101", "Manutenção mensal do sistema de pedidos, setembro de 2026", 2800, "2026-09-05", "autorizada", "api"),
  novaNota(2, 25, 3, "010701", "Suporte técnico mensal, setembro de 2026", 950, "2026-09-05", "autorizada", "api"),
  novaNota(3, 26, 2, "170101", "Levantamento de requisitos do novo cadastro de clientes", 3000, "2026-09-18", "autorizada", "tela"),
  novaNota(4, 27, 1, "010101", "Manutenção mensal do sistema de pedidos, outubro de 2026", 2800, "2026-10-05", "autorizada", "api"),
  novaNota(5, 28, 3, "010701", "Suporte técnico mensal, outubro de 2026", 950, "2026-10-05", "autorizada", "api"),
  novaNota(6, 29, 5, "010101", "Desenvolvimento de site pessoal", 1800, "2026-10-14", "cancelada", "tela",
    { motivo: "1 - Erro na emissão. Valor diferente do combinado." }),
  novaNota(7, 30, 5, "010101", "Desenvolvimento de site pessoal", 1600, "2026-10-14", "autorizada", "tela", { modeloId: 6 }),
  novaNota(8, null, 4, "010701", "Suporte técnico mensal, outubro de 2026", 650, "2026-10-20", "recusada", "tela",
    { detalhe: "O código de tributação informado não é aceito no município de incidência. Corrija o serviço e reenvie: a DPS mantém a mesma série e o mesmo número." }),
  novaNota(9, 31, 1, "010101", "Manutenção mensal do sistema de pedidos, novembro de 2026", 2800, "2026-11-05", "autorizada", "api"),
  novaNota(10, 32, 3, "010701", "Suporte técnico mensal, novembro de 2026", 950, "2026-11-05", "autorizada", "api"),
  novaNota(11, 33, 2, "170101", "Consultoria em automação do cadastro de clientes", 4200, "2026-11-12", "autorizada", "tela"),
  novaNota(12, null, 4, "010701", "Suporte técnico mensal, novembro de 2026", 650, "2026-11-21", "a_confirmar", "tela"),
];
