const { expect } = require("chai");
const { ethers } = require("hardhat");

const cpi = (n) => ethers.parseUnits(String(n), 18);

describe("CampusPI", function () {
  let token, admin, aluno, cantina, outro;

  beforeEach(async () => {
    [admin, aluno, cantina, outro] = await ethers.getSigners();
    token = await ethers.deployContract("CampusPI");
  });

  describe("Deploy", () => {
    it("define nome, símbolo, decimais e supply inicial", async () => {
      expect(await token.name()).to.equal("CampusPI");
      expect(await token.symbol()).to.equal("CPI");
      expect(await token.decimals()).to.equal(18);
      expect(await token.totalSupply()).to.equal(cpi(100000));
      expect(await token.balanceOf(admin.address)).to.equal(cpi(100000));
      expect(await token.owner()).to.equal(admin.address);
    });
  });

  describe("Transferências", () => {
    it("transfere e emite Transfer", async () => {
      await expect(token.transfer(aluno.address, cpi(50)))
        .to.emit(token, "Transfer").withArgs(admin.address, aluno.address, cpi(50));
      expect(await token.balanceOf(aluno.address)).to.equal(cpi(50));
    });

    it("reverte sem saldo suficiente", async () => {
      await expect(token.connect(aluno).transfer(outro.address, 1)).to.be.revertedWith("Saldo insuficiente");
    });

    it("reverte para o endereço zero", async () => {
      await expect(token.transfer(ethers.ZeroAddress, 1)).to.be.revertedWith("Endereco invalido");
    });

    it("approve + transferFrom consomem a allowance", async () => {
      await token.approve(aluno.address, cpi(30));
      await token.connect(aluno).transferFrom(admin.address, outro.address, cpi(20));
      expect(await token.balanceOf(outro.address)).to.equal(cpi(20));
      expect(await token.allowance(admin.address, aluno.address)).to.equal(cpi(10));
      await expect(token.connect(aluno).transferFrom(admin.address, outro.address, cpi(11)))
        .to.be.revertedWith("Allowance insuficiente");
    });
  });

  describe("Premiação (mint)", () => {
    it("administrador premia aluno", async () => {
      await expect(token.premiar(aluno.address, cpi(10), "Semana de Computacao"))
        .to.emit(token, "Premiacao").withArgs(aluno.address, cpi(10), "Semana de Computacao");
      expect(await token.totalSupply()).to.equal(cpi(100010));
    });

    it("aluno não pode premiar", async () => {
      await expect(token.connect(aluno).premiar(aluno.address, 1, "x")).to.be.revertedWith("Apenas o administrador");
    });

    it("respeita o teto de 1.000.000 CPI", async () => {
      await token.premiar(aluno.address, cpi(900000), "teto");
      await expect(token.premiar(aluno.address, 1, "acima")).to.be.revertedWith("Teto de emissao atingido");
    });
  });

  describe("Burn", () => {
    it("queima e reduz o supply", async () => {
      await token.burn(cpi(1000));
      expect(await token.totalSupply()).to.equal(cpi(99000));
      await expect(token.connect(aluno).burn(1)).to.be.revertedWith("Saldo insuficiente");
    });
  });

  describe("Compras", () => {
    beforeEach(async () => {
      await token.premiar(aluno.address, cpi(20), "Hackathon");
    });

    it("paga em loja credenciada e emite Compra", async () => {
      await token.setLoja(cantina.address, true, "Cantina");
      await expect(token.connect(aluno).comprar(cantina.address, cpi(5), "Cafe"))
        .to.emit(token, "Compra").withArgs(aluno.address, cantina.address, cpi(5), "Cafe");
      expect(await token.balanceOf(cantina.address)).to.equal(cpi(5));
    });

    it("recusa loja não credenciada", async () => {
      await expect(token.connect(aluno).comprar(outro.address, 1, "x")).to.be.revertedWith("Loja nao credenciada");
    });

    it("só o administrador credencia lojas", async () => {
      await expect(token.connect(aluno).setLoja(cantina.address, true, "Cantina")).to.be.revertedWith("Apenas o administrador");
    });
  });

  describe("Pausa", () => {
    it("bloqueia transferências e premiações enquanto pausado", async () => {
      await token.setPausado(true);
      await expect(token.transfer(aluno.address, 1)).to.be.revertedWith("Token pausado");
      await expect(token.premiar(aluno.address, 1, "x")).to.be.revertedWith("Token pausado");
      await token.setPausado(false);
      await token.transfer(aluno.address, 1);
      expect(await token.balanceOf(aluno.address)).to.equal(1);
    });

    it("aluno não pode pausar", async () => {
      await expect(token.connect(aluno).setPausado(true)).to.be.revertedWith("Apenas o administrador");
    });
  });

  describe("Administração", () => {
    it("transfere a administração", async () => {
      await token.transferirAdministracao(outro.address);
      expect(await token.owner()).to.equal(outro.address);
      await expect(token.premiar(aluno.address, 1, "x")).to.be.revertedWith("Apenas o administrador");
    });
  });
});
