// Configuração do frontend: endereço do contrato e rede.
window.APP_CONFIG = {
  CONTRACT_ADDRESS: "0x5E8555c48dF2dA954Da91200Cf4f943968d2E815",
  DEPLOY_BLOCK: 12272844, // bloco do deploy (acelera a leitura do histórico)
  CHAIN_ID: 11155111,
  CHAIN_NAME: "Sepolia",
  RPC_URL: "https://ethereum-sepolia-rpc.publicnode.com",
  EXPLORER: "https://sepolia.etherscan.io",
};

// Cardápio da cantina e catálogo da loja de brindes (preços em CPI).
window.CATALOGO = [
  { item: "Café", preco: 3, tipo: "Cantina" },
  { item: "Suco natural", preco: 5, tipo: "Cantina" },
  { item: "Salgado", preco: 6, tipo: "Cantina" },
  { item: "Almoço", preco: 15, tipo: "Cantina" },
  { item: "Caderno CampusPI", preco: 30, tipo: "Brindes" },
  { item: "Caneca CampusPI", preco: 40, tipo: "Brindes" },
  { item: "Garrafa térmica", preco: 50, tipo: "Brindes" },
  { item: "Camiseta CampusPI", preco: 120, tipo: "Brindes" },
];
