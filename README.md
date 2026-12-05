# CampusPI (CPI)

Token ERC-20 de pontos do campus. Alunos ganham CPI em eventos e premiações e gastam na cantina ou na loja de brindes credenciada.

Projeto acadêmico (Blockchain, Smart Contracts e Web3). Rede de teste Sepolia: o token não tem valor financeiro.

## Contrato

- Rede: Ethereum Sepolia (chainId 11155111)
- Endereço: `0x5E8555c48dF2dA954Da91200Cf4f943968d2E815`
- Etherscan: https://sepolia.etherscan.io/address/0x5E8555c48dF2dA954Da91200Cf4f943968d2E815#code
- Hash do deploy: `0xe174bf157f86223c35e72e93302be01751fe44eda4d7652baeeb4a06328dd5f5`
- Compilador: Solidity 0.8.24, otimização 200 runs

## Tokenomics

| Item | Valor |
|---|---|
| Nome / símbolo | CampusPI / CPI |
| Decimais | 18 |
| Reserva inicial | 100.000 CPI (administração do programa) |
| Teto de emissão | 1.000.000 CPI |
| Emissão | `premiar`: mint pela administração por participação em eventos |
| Uso | `comprar`: pagamento na cantina ou na loja de brindes |
| Queima | `burn`: lojas retiram de circulação o que receberam |

## Funcionalidades

- ERC-20: `balanceOf`, `transfer`, `totalSupply`, `approve`, `transferFrom`, `allowance`
- Extras:
  - **Mint** (`premiar`, com teto)
  - **Burn**
  - **Pause** (`setPausado`)
  - Lojas credenciadas (`setLoja`, `comprar`)
- Frontend:
  - conectar MetaMask, saldo, transferir, comprar, premiar, queimar, pausar
  - dashboard (supply, teto, holders) e histórico de eventos

## Relatório

[relatorio.pdf](relatorio.pdf): relatório técnico (tokenomics, arquitetura, deploy, custos de gas e testes).

## Estrutura

```
contracts/CampusPI.sol      smart contract
test/CampusPI.test.js       15 testes (Hardhat + Chai)
frontend/                   interface Web3 (HTML, CSS, JS, ethers.js v6)
frontend/config.js          endereço do contrato, rede e catálogo
```

## Executar

```bash
python -m http.server 5600 --directory frontend   # abrir http://localhost:5600
npm install && npm test                           # testes
```
