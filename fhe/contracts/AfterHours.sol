// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity 0.8.28;
import {FHE, ebool, euint8, euint16, euint64} from "@fhevm/solidity/lib/FHE.sol";

/// @notice One-draw side games for the four other tables. The table ID is
/// public. The side, draws, accepted stake and receipt stay private.
library AfterHours {
    struct Receipt {
        uint8 game;
        euint8 side;
        euint8 first;
        euint8 second;
        euint16 stake;
        euint64 payout;
    }

    error UnknownTable();

    // Modulo bias is below 1 / 2^64 per outcome. Bounds need not be powers of two.
    function sample(uint64 limit) private returns (euint8) {
        return FHE.asEuint8(FHE.rem(FHE.randEuint64(), limit));
    }

    function deal(uint8 game, euint8 side, euint16 stake) internal returns (Receipt memory r) {
        r.game = game;
        r.side = side;
        r.stake = stake;
        ebool right;
        ebool push;
        ebool lose;
        if (game == 0) {
            // Half-wheel. 0 loses on both sides, 1-18 low, 19-36 high.
            r.first = sample(37);
            right = FHE.ge(r.first, 19);
            lose = FHE.eq(r.first, 0);
        } else if (game == 1) {
            // The dealer on sixteen draws a single 1–10 point card.
            r.first = FHE.add(sample(10), 1);
            right = FHE.gt(r.first, 5);
        } else if (game == 2) {
            // Two dice. Pick under or over seven. Seven pushes.
            r.first = FHE.add(sample(6), 1);
            r.second = FHE.add(sample(6), 1);
            euint8 total = FHE.add(r.first, r.second);
            right = FHE.gt(total, 7);
            push = FHE.eq(total, 7);
        } else if (game == 3) {
            // One point draw per side. Higher wins, ties push.
            r.first = sample(10);
            r.second = sample(10);
            right = FHE.gt(r.second, r.first);
            push = FHE.eq(r.first, r.second);
        } else revert UnknownTable();
        euint16 zero = FHE.asEuint16(0);
        euint16 paid = FHE.select(FHE.eq(FHE.asEuint8(right), side), FHE.mul(stake, 2), zero);
        if (game == 0) paid = FHE.select(lose, zero, paid);
        if (game >= 2) paid = FHE.select(push, stake, paid);
        r.payout = FHE.asEuint64(paid);
    }
}
