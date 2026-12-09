// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

contract Shop {
    enum State { Listed, Paid, Shipped, Delivered, Completed, Cancelled, Disputed, Refunded }

    address public immutable seller;
    address public buyer;
    address public courier;
    address public immutable arbiter;

    string public itemName;
    uint256 public immutable price;
    State public state;

    uint256 public constant CONFIRM_PERIOD = 3 days;
    uint256 public deliveredAt;

    mapping(address => uint256) public pendingWithdrawals;

    event Purchased(address indexed buyer, uint256 amount);
    event OrderConfirmed(address indexed courier);
    event Delivered(address indexed courier);
    event Completed(address indexed buyer, uint256 amount);
    event AutoCompleted(address indexed seller, uint256 amount);
    event DisputeOpened(address indexed buyer);
    event DisputeResolved(address indexed winner, uint256 amount);
    event Cancelled(address indexed buyer, uint256 refund);
    event Withdrawn(address indexed account, uint256 amount);

    constructor(string memory _itemName, uint256 _price, address _arbiter) {
        require(_price > 0, "Kaina turi buti didesne uz 0");
        require(_arbiter != address(0) && _arbiter != msg.sender, "Netinkamas arbitro adresas");
        seller = msg.sender;
        arbiter = _arbiter;
        itemName = _itemName;
        price = _price;
        state = State.Listed;
    }

    function buy() external payable {
        require(state == State.Listed, "Preke jau nupirkta");
        require(msg.sender != seller, "Pardavejas negali pirkti savo prekes");
        require(msg.sender != arbiter, "Arbitras negali pirkti");
        require(msg.value == price, "Reikia sumoketi tiksliai kaina");

        buyer = msg.sender;
        state = State.Paid;
        emit Purchased(msg.sender, msg.value);
    }

    function confirmOrder(address _courier) external {
        require(msg.sender == seller, "Tik pardavejas gali patvirtinti");
        require(state == State.Paid, "Uzsakymas nelaukia patvirtinimo");
        require(_courier != address(0), "Netinkamas kurjerio adresas");
        require(_courier != seller && _courier != buyer && _courier != arbiter, "Kurjeris turi buti kitas asmuo");

        courier = _courier;
        state = State.Shipped;
        emit OrderConfirmed(_courier);
    }

    function markDelivered() external {
        require(msg.sender == courier, "Tik kurjeris gali pazymeti pristatyma");
        require(state == State.Shipped, "Uzsakymas dar neissiustas");

        state = State.Delivered;
        deliveredAt = block.timestamp;
        emit Delivered(msg.sender);
    }

    function confirmReceived() external {
        require(msg.sender == buyer, "Tik pirkejas gali patvirtinti gavima");
        require(state == State.Delivered, "Preke dar nepristatyta");

        state = State.Completed;
        pendingWithdrawals[seller] += price;
        emit Completed(msg.sender, price);
    }

    function completeAfterTimeout() external {
        require(msg.sender == seller, "Tik pardavejas gali uzbaigti po termino");
        require(state == State.Delivered, "Uzsakymas nelaukia pirkejo patvirtinimo");
        require(block.timestamp >= deliveredAt + CONFIRM_PERIOD, "Pirkejo patvirtinimo terminas dar nesibaige");

        state = State.Completed;
        pendingWithdrawals[seller] += price;
        emit AutoCompleted(msg.sender, price);
    }

    function openDispute() external {
        require(msg.sender == buyer, "Tik pirkejas gali atidaryti ginca");
        require(state == State.Delivered, "Preke dar nepristatyta");
        require(block.timestamp < deliveredAt + CONFIRM_PERIOD, "Ginco terminas pasibaige");

        state = State.Disputed;
        emit DisputeOpened(msg.sender);
    }

    function resolveDispute(bool refundBuyer) external {
        require(msg.sender == arbiter, "Tik arbitras gali spresti ginca");
        require(state == State.Disputed, "Gincas neatidarytas");

        if (refundBuyer) {
            state = State.Refunded;
            pendingWithdrawals[buyer] += price;
            emit DisputeResolved(buyer, price);
        } else {
            state = State.Completed;
            pendingWithdrawals[seller] += price;
            emit DisputeResolved(seller, price);
        }
    }

    function cancel() external {
        require(msg.sender == buyer, "Tik pirkejas gali atsaukti");
        require(state == State.Paid, "Atsaukti galima tik pries pardavejo patvirtinima");

        state = State.Cancelled;
        pendingWithdrawals[buyer] += price;
        emit Cancelled(buyer, price);
    }

    function withdraw() external {
        uint256 amount = pendingWithdrawals[msg.sender];
        require(amount > 0, "Nera lesu atsiimti");

        pendingWithdrawals[msg.sender] = 0;
        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        require(ok, "Pervedimas nepavyko");
        emit Withdrawn(msg.sender, amount);
    }
}