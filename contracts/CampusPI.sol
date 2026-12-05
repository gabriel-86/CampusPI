// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title CampusPI (CPI)
/// @notice Token ERC-20 de pontos do campus: alunos ganham CPI em eventos e
///         premiações e gastam na cantina ou na loja de brindes.
contract CampusPI {
    string public constant name = "CampusPI";
    string public constant symbol = "CPI";
    uint8 public constant decimals = 18;
    uint256 public constant MAX_SUPPLY = 1_000_000 * 10 ** 18; // teto de emissão

    uint256 public totalSupply;
    address public owner;  // administração do programa (pode premiar e pausar)
    bool public paused;    // pausa de emergência

    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    mapping(address => bool) public lojaCredenciada; // cantina e loja de brindes

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);
    event Premiacao(address indexed aluno, uint256 valor, string motivo);
    event Compra(address indexed aluno, address indexed loja, uint256 valor, string item);
    event LojaAtualizada(address indexed loja, bool credenciada, string nome);
    event Pausado(bool pausado);
    event DonoAlterado(address indexed antigo, address indexed novo);

    modifier somenteDono() {
        require(msg.sender == owner, "Apenas o administrador");
        _;
    }

    modifier quandoAtivo() {
        require(!paused, "Token pausado");
        _;
    }

    /// @dev Emite a reserva inicial (10% do teto) para a administração.
    constructor() {
        owner = msg.sender;
        _mint(msg.sender, 100_000 * 10 ** 18);
    }

    // ---------- ERC-20 ----------

    function transfer(address to, uint256 value) public quandoAtivo returns (bool) {
        _transfer(msg.sender, to, value);
        return true;
    }

    function approve(address spender, uint256 value) public returns (bool) {
        require(spender != address(0), "Endereco invalido");
        allowance[msg.sender][spender] = value;
        emit Approval(msg.sender, spender, value);
        return true;
    }

    function transferFrom(address from, address to, uint256 value) public quandoAtivo returns (bool) {
        uint256 permitido = allowance[from][msg.sender];
        require(permitido >= value, "Allowance insuficiente");
        if (permitido != type(uint256).max) {
            allowance[from][msg.sender] = permitido - value;
        }
        _transfer(from, to, value);
        return true;
    }

    // ---------- Extras: mint, burn, pause ----------

    /// @notice Premia um aluno com CPI (mint) por participação em evento.
    function premiar(address aluno, uint256 valor, string calldata motivo) external somenteDono quandoAtivo {
        _mint(aluno, valor);
        emit Premiacao(aluno, valor, motivo);
    }

    /// @notice Queima CPI da própria carteira (ex.: a loja retira de circulação o que recebeu).
    function burn(uint256 valor) external quandoAtivo {
        require(balanceOf[msg.sender] >= valor, "Saldo insuficiente");
        balanceOf[msg.sender] -= valor;
        totalSupply -= valor;
        emit Transfer(msg.sender, address(0), valor);
    }

    /// @notice Paga um item na cantina ou na loja de brindes credenciada.
    function comprar(address loja, uint256 valor, string calldata item) external quandoAtivo {
        require(lojaCredenciada[loja], "Loja nao credenciada");
        _transfer(msg.sender, loja, valor);
        emit Compra(msg.sender, loja, valor, item);
    }

    function setPausado(bool _pausado) external somenteDono {
        paused = _pausado;
        emit Pausado(_pausado);
    }

    /// @notice Credencia ou descredencia a cantina / loja de brindes.
    function setLoja(address loja, bool credenciada, string calldata nome) external somenteDono {
        require(loja != address(0), "Endereco invalido");
        lojaCredenciada[loja] = credenciada;
        emit LojaAtualizada(loja, credenciada, nome);
    }

    function transferirAdministracao(address novo) external somenteDono {
        require(novo != address(0), "Endereco invalido");
        emit DonoAlterado(owner, novo);
        owner = novo;
    }

    // ---------- Internas ----------

    function _transfer(address from, address to, uint256 value) private {
        require(to != address(0), "Endereco invalido");
        require(balanceOf[from] >= value, "Saldo insuficiente");
        unchecked { balanceOf[from] -= value; } // seguro: checado acima
        balanceOf[to] += value;
        emit Transfer(from, to, value);
    }

    function _mint(address to, uint256 value) private {
        require(to != address(0), "Endereco invalido");
        require(totalSupply + value <= MAX_SUPPLY, "Teto de emissao atingido");
        totalSupply += value;
        balanceOf[to] += value;
        emit Transfer(address(0), to, value);
    }
}
