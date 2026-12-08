// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

contract Shop {
    enum State { Listed, Paid, Shipped, Delivered, Completed, Cancelled }

    address public seller;
    address public buyer;
    address public courier;

    string public itemName;
    uint256 public price;
    State public state;

    mapping(address => uint256) public pendingWithdrawals;

    event Purchased(address indexed buyer, uint256 amount);
    event Cancelled(address indexed buyer, uint256 refund);
    event Withdrawn(address indexed account, uint256 amount);

    constructor(string memory _itemName, uint256 _price) {
        require(_price > 0, "Kaina turi buti didesne uz 0");
        seller = msg.sender;
        itemName = _itemName;
        price = _price;
        state = State.Listed;
    }

    function buy() external payable {
        require(state == State.Listed, "Preke jau nupirkta");
        require(msg.sender != seller, "Pardavejas negali pirkti savo prekes");
        require(msg.value == price, "Reikia sumoketi tiksliai kaina");

        buyer = msg.sender;
        state = State.Paid;
        emit Purchased(msg.sender, msg.value);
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