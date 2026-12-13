// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity 0.8.28;

import {FHE, ebool, euint8, euint64} from "@fhevm/solidity/lib/FHE.sol";

/// @notice Two-player Kuhn poker. The public betting line determines the stake.
/// Each rank, individual return, and outcome is readable only by its owner.
abstract contract BlindPoker {
    // Phase 1 waiting, 2 A opens, 3 B after check, 4 B faces bet,
    // 5 A faces bet, 6 showdown, 7 A folded, 8 B folded, 9 cancelled.
    struct PokerHand {
        address a;
        address b;
        uint8 phase;
        uint256 deadline;
        euint8 cardA;
        euint8 cardB;
        euint64 payoutA;
        euint64 payoutB;
        euint8 outcomeA;
        euint8 outcomeB;
    }

    /// @custom:storage-location erc7201:mirage.BlindPoker
    struct PokerRoom {
        uint256 waiting;
        uint256 count;
        mapping(address => uint256) latest;
        mapping(uint256 => PokerHand) hands;
        mapping(address => euint64) escrow;
    }

    error PokerBusy();
    error PokerTurn();
    error PokerAction();
    error PokerClosed();
    error PokerEarly();

    function _room() private pure returns (PokerRoom storage room) {
        // ERC-7201 namespace keeps the shared encrypted balance layout intact.
        assembly {
            room.slot := 0x542a71864930cf6540374325aaa4cdd70c57e1d782c4b25111167fa09f9cdb00
        }
    }

    function _available(address player) internal virtual returns (euint64);
    function _balance(address player, euint64 credit) internal virtual;

    function pokerHands(uint256 id) external view returns (PokerHand memory) {
        return _room().hands[id];
    }

    function pokerLatest(address player) external view returns (uint256) {
        return _room().latest[player];
    }

    function pokerWaiting() external view returns (uint256) {
        return _room().waiting;
    }

    /// @notice Reserve up to one ante and one bet, each 50 chips. If a seat
    /// cannot fund the full 100, neither stake is at risk. The betting line
    /// looks identical and settlement returns each seat's actual reserve.
    function pokerJoin() external {
        PokerRoom storage r = _room();
        uint256 id = r.waiting;
        if (id != 0 && block.timestamp >= r.hands[id].deadline) {
            _cancel(r.hands[id]);
            id = 0;
        }
        uint8 active = r.hands[r.latest[msg.sender]].phase;
        if (active != 0 && active < 6) revert PokerBusy();
        euint64 credit = _available(msg.sender);
        euint64 held = FHE.select(FHE.ge(credit, uint64(100)), FHE.asEuint64(100), FHE.asEuint64(0));
        r.escrow[msg.sender] = FHE.allowThis(held);
        _balance(msg.sender, FHE.sub(credit, held));

        if (id == 0) {
            id = ++r.count;
            r.waiting = id;
            r.hands[id].a = msg.sender;
            r.hands[id].phase = 1;
        } else {
            PokerHand storage h = r.hands[id];
            r.waiting = 0;
            h.b = msg.sender;
            h.phase = 2;
            // 0 = jack, 1 = queen, 2 = king. First card modulo bias is
            // below 2^-64. Skip its index to deal a distinct second card.
            euint8 a = FHE.asEuint8(FHE.rem(FHE.randEuint64(), uint64(3)));
            euint8 b = FHE.randEuint8(2);
            h.cardA = _privateRank(h.a, a);
            h.cardB = _privateRank(h.b, FHE.add(b, FHE.asEuint8(FHE.ge(b, a))));
        }
        r.hands[id].deadline = block.timestamp + 180;
        r.latest[msg.sender] = id;
    }

    /// @param move 0 check, 1 bet, 2 call, 3 fold.
    function pokerMove(uint256 id, uint8 move) external {
        PokerHand storage h = _room().hands[id];
        uint8 p = h.phase;
        if (p < 2 || p > 5 || block.timestamp >= h.deadline) revert PokerClosed();
        bool aTurn = p == 2 || p == 5;
        if ((aTurn ? h.a : h.b) != msg.sender) revert PokerTurn();
        if (p < 4) {
            if (move > 1) revert PokerAction();
            if (move == 0 && p == 3) return _finish(h, 6, 50);
            h.phase = move == 0 ? 3 : p + 2;
            h.deadline = block.timestamp + 180;
        } else {
            if (move == 2) return _finish(h, 6, 100);
            if (move != 3) revert PokerAction();
            _finish(h, aTurn ? 7 : 8, 50);
        }
    }

    /// @notice Cancel an unmatched seat, or enforce an expired clock for
    /// either player. A timed-out player only forfeits the ante.
    function pokerTimeout(uint256 id) external {
        PokerHand storage h = _room().hands[id];
        uint8 p = h.phase;
        if (p == 0 || p >= 6) revert PokerClosed();
        if (block.timestamp < h.deadline && !(p == 1 && h.a == msg.sender)) revert PokerEarly();
        if (p == 1) return _cancel(h);
        _finish(h, p == 2 || p == 5 ? 7 : 8, 50);
    }

    function _cancel(PokerHand storage h) private {
        _room().waiting = 0;
        h.phase = 9;
        h.deadline = 0;
        h.payoutA = _release(h.a, _room().escrow[h.a]);
        h.outcomeA = _privateRank(h.a, FHE.asEuint8(0));
    }

    function _finish(PokerHand storage h, uint8 phase, uint64 risk) private {
        h.phase = phase;
        h.deadline = 0;
        ebool aWon = phase == 6 ? FHE.gt(h.cardA, h.cardB) : FHE.asEbool(phase == 8);
        PokerRoom storage r = _room();
        ebool funded = FHE.and(FHE.eq(r.escrow[h.a], uint64(100)), FHE.eq(r.escrow[h.b], uint64(100)));
        (h.payoutA, h.outcomeA) = _paySeat(h.a, aWon, funded, risk);
        (h.payoutB, h.outcomeB) = _paySeat(h.b, FHE.not(aWon), funded, risk);
    }

    // Outcome 0 = void, 1 = loss, 2 = win. Return includes unused reserve.
    function _paySeat(address player, ebool won, ebool funded, uint64 risk)
        private returns (euint64, euint8)
    {
        euint64 paid = FHE.select(won, FHE.asEuint64(100 + risk), FHE.asEuint64(100 - risk));
        euint8 code = FHE.select(won, FHE.asEuint8(2), FHE.asEuint8(1));
        return (
            _release(player, FHE.select(funded, paid, _room().escrow[player])),
            _privateRank(player, FHE.select(funded, code, FHE.asEuint8(0)))
        );
    }

    function _release(address player, euint64 payout) private returns (euint64) {
        _balance(player, FHE.add(_available(player), payout));
        FHE.allowThis(payout);
        FHE.allow(payout, player);
        _room().escrow[player] = euint64.wrap(bytes32(0));
        return payout;
    }

    function _privateRank(address player, euint8 value) private returns (euint8) {
        FHE.allowThis(value);
        FHE.allow(value, player);
        return value;
    }
}
