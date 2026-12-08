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

    constructor(string memory _itemName, uint256 _price) {
        require(_price > 0, "Kaina turi buti didesne uz 0");
        seller = msg.sender;
        itemName = _itemName;
        price = _price;
        state = State.Listed;
    }
}