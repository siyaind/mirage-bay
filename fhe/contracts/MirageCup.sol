// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity 0.8.28;

import {FHE, ebool, euint8, euint16, euint64, externalEuint8, externalEuint16} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

import {BlindPoker} from "./BlindPoker.sol";
import {AfterHours} from "./AfterHours.sol";

/// @notice Confidential test chips shared by Midnight Derby, slots and Blind Poker.
/// @dev Handles are observable. Only the participant and the contract receive
///      access to private values. Addresses, timing and game participation are public.
contract MirageCup is ZamaEthereumConfig, BlindPoker {
    uint256 public constant INTERVAL = 180;
    uint64 public constant START = 10_000;
    uint16 public constant MIN = 10;
    uint16 public constant MAX = 500;
    uint256 public constant CAPACITY = 20;

    struct Ticket {
        euint8 horse;
        euint16 stake;
        euint64 payout;
        bool settled;
    }
    struct Spin {
        euint8 a;
        euint8 b;
        euint8 c;
        euint16 stake;
        euint64 payout;
    }

    mapping(address => euint64) public balanceOf;
    mapping(address => uint256) public latestRound;
    mapping(uint256 => euint8) public result;
    mapping(uint256 => mapping(address => Ticket)) public ticket;
    mapping(address => Spin) public lastSpin;
    mapping(address => AfterHours.Receipt) public lastQuick;
    event Played(address indexed player, uint8 indexed game);
    mapping(uint256 => uint256) public entrants;
    mapping(uint256 => euint16[4]) public pools;
    mapping(uint256 => euint16) private factors;

    event Entered(uint256 indexed round, address indexed player);
    event Settled(uint256 indexed round, address indexed player);
    event Spun(address indexed player);
    error WrongRound();
    error PreviousUnsettled();
    error DuplicateEntry();
    error RoundFull();
    error StillOpen();
    error NoTicket();
    error AlreadyPaid();
    error MissingProof();

    function currentRound() public view returns (uint256) {
        return block.timestamp / INTERVAL;
    }

    /// @notice Weather rotation: 0 Sun, 1 Rain, 2 Wind, 3 Mist.
    function weather(uint256 round) public pure returns (uint8) {
        return uint8(round % 4);
    }

    /// @notice Public win probability numerator out of sixteen for each runner.
    function weight(uint256 round, uint8 horse) external pure returns (uint8) {
        if (horse >= 4) return 0;
        uint8 rank = (horse + 4 - weather(round)) % 4;
        return rank == 0 ? 6 : rank == 1 ? 5 : rank == 2 ? 3 : 2;
    }

    /// @dev One draw in [0,16). Partition into 6,5,3,2 consecutive outcomes
    /// and rotate horse IDs. No plaintext draw is used, even in this contract.
    function _draw(uint256 round) private {
        euint8 draw = FHE.randEuint8(16);
        uint8 f = weather(round);
        euint8 first = FHE.select(FHE.lt(draw, 6), FHE.asEuint8(f), FHE.asEuint8((f + 1) % 4));
        euint8 last = FHE.select(FHE.lt(draw, 14), FHE.asEuint8((f + 2) % 4), FHE.asEuint8((f + 3) % 4));
        euint8 winner = FHE.select(FHE.lt(draw, 11), first, last);
        FHE.allowThis(winner);
        result[round] = winner;
    }

    /// @dev All four handles change for every entry, including a zero stake.
    /// Only this contract receives persistent access to these sums. A submitted
    /// ticket always occupies a public seat, regardless of its encrypted values.
    function _record(uint256 round, euint8 horse, euint16 stake) private {
        euint16 zero = FHE.asEuint16(0);
        for (uint8 i; i < 4; ++i) {
            euint16 contribution = FHE.select(FHE.eq(horse, i), stake, zero);
            euint16 pool = FHE.add(pools[round][i], contribution);
            FHE.allowThis(pool);
            pools[round][i] = pool;
        }
        if (++entrants[round] == 1) _draw(round);
    }

    /// @dev Derive the gross price from the winning runner's encrypted share
    /// without revealing any pool or dividing by encrypted data. The bounded
    /// tiers let a solo player win 2x even with no opposing tickets. This is
    /// a test-chip game, so total payouts need not equal the sum of all stakes.
    function _price(uint256 round, euint8 winner) private returns (euint16) {
        euint16[4] storage p = pools[round];
        euint16 total = FHE.add(FHE.add(p[0], p[1]), FHE.add(p[2], p[3]));
        euint16 left = FHE.select(FHE.eq(winner, 0), p[0], p[1]);
        euint16 right = FHE.select(FHE.eq(winner, 2), p[2], p[3]);
        euint16 backing = FHE.select(FHE.lt(winner, 2), left, right);
        // 20 x 500 = 10,000. Six times any pool fits uint16. For the 8x
        // threshold shift the total right rather than risk overflowing 8*pool.
        euint16 rare = FHE.select(FHE.le(backing, FHE.shr(total, 3)), FHE.asEuint16(8), FHE.asEuint16(6));
        euint16 common = FHE.select(FHE.le(backing, FHE.shr(total, 2)), FHE.asEuint16(4), FHE.asEuint16(2));
        euint16 factor = FHE.select(FHE.le(FHE.mul(backing, 6), total), rare, common);
        FHE.allowThis(factor);
        factors[round] = factor;
        return factor;
    }

    function enter(
        uint256 round,
        externalEuint8 encryptedHorse,
        externalEuint16 encryptedStake,
        bytes calldata proof
    ) external {
        if (round != currentRound()) revert WrongRound();
        address player = msg.sender;
        Ticket storage mine = ticket[round][player];
        if (FHE.isInitialized(mine.horse)) revert DuplicateEntry();
        if (entrants[round] >= CAPACITY) revert RoundFull();
        Ticket storage previous = ticket[latestRound[player]][player];
        if (FHE.isInitialized(previous.horse) && !previous.settled) revert PreviousUnsettled();
        if (proof.length == 0) revert MissingProof();
        euint8 horse = FHE.fromExternal(encryptedHorse, proof);
        euint16 stake = _stake(FHE.fromExternal(encryptedStake, proof), FHE.lt(horse, 4));
        _balance(player, FHE.sub(_available(player), stake));
        _share(player, horse);
        mine.horse = horse;
        mine.stake = stake;
        latestRound[player] = round;

        _record(round, horse, stake);
        emit Entered(round, player);
    }

    /// @notice Anyone can resolve another player's ticket. Only that player is credited.
    function settle(uint256 round, address player) external {
        if (round >= currentRound()) revert StillOpen();
        Ticket storage t = ticket[round][player];
        if (!FHE.isInitialized(t.horse)) revert NoTicket();
        if (t.settled) revert AlreadyPaid();
        t.settled = true;

        euint8 winner = result[round];
        // Only settlement can release the winner. The first settled ticket
        // fixes one encrypted price for every payout from the closed round.
        euint16 factor = factors[round];
        if (!FHE.isInitialized(factor)) {
            FHE.makePubliclyDecryptable(winner);
            factor = _price(round, winner);
        }
        euint16 gross = FHE.select(FHE.eq(t.horse, winner), FHE.mul(t.stake, factor), FHE.asEuint16(0));
        t.payout = _privateCredit(player, FHE.asEuint64(gross));
        _balance(player, FHE.add(balanceOf[player], t.payout));
        emit Settled(round, player);
    }

    /// @notice Three independent draws with four symbols. A triple returns six
    /// times the stake, exactly one pair returns the stake, otherwise zero.
    function spin(externalEuint16 encryptedStake, bytes calldata proof) external {
        if (proof.length == 0) revert MissingProof();
        address player = msg.sender;
        euint16 stake = _stake(FHE.fromExternal(encryptedStake, proof), FHE.asEbool(true));
        euint8 a = FHE.randEuint8(4);
        euint8 b = FHE.randEuint8(4);
        euint8 c = FHE.randEuint8(4);
        _share(player, a);
        _share(player, b);
        _share(player, c);
        euint64 payout = _privateCredit(player, _reelPayout(a, b, c, stake));
        _balance(player, FHE.add(FHE.sub(_available(player), stake), payout));
        lastSpin[player] = Spin(a, b, c, stake, payout);
        emit Spun(player);
    }

    /// @notice Check the KMS signatures against this exact round and claimed winner.
    /// This read-only call gives spectators a way to verify without sending a transaction.
    function verifyWinner(uint256 round, uint8 horse, bytes calldata proof) external view returns (bool) {
        if (horse >= 4 || round >= currentRound() || !FHE.isInitialized(factors[round])) return false;
        bytes32[] memory handles = new bytes32[](1);
        handles[0] = euint8.unwrap(result[round]);
        return FHE.isPublicDecryptionResultValid(handles, abi.encode(horse), proof);
    }

    function quick(uint8 game, externalEuint8 encryptedSide, externalEuint16 encryptedStake, bytes calldata proof) external {
        if (proof.length == 0) revert MissingProof();
        euint8 side = FHE.fromExternal(encryptedSide, proof);
        euint16 stake = _stake(FHE.fromExternal(encryptedStake, proof), FHE.lt(side, 2));
        AfterHours.Receipt memory r = AfterHours.deal(game, side, stake);
        _share(msg.sender, side);
        _share(msg.sender, r.first);
        if (game >= 2) _share(msg.sender, r.second);
        _privateCredit(msg.sender, r.payout);
        _balance(msg.sender, FHE.add(FHE.sub(_available(msg.sender), stake), r.payout));
        lastQuick[msg.sender] = r;
        emit Played(msg.sender, game);
    }

    function _reelPayout(euint8 a, euint8 b, euint8 c, euint16 stake) private returns (euint64) {
        ebool ab = FHE.eq(a, b);
        ebool ac = FHE.eq(a, c);
        ebool triple = FHE.and(ab, ac);
        ebool matchAny = FHE.or(FHE.or(ab, ac), FHE.eq(b, c));
        euint16 normal = FHE.select(matchAny, stake, FHE.asEuint16(0));
        return FHE.asEuint64(FHE.select(triple, FHE.mul(stake, 6), normal));
    }

    /// @notice Restores a playable balance only when too few test chips remain
    /// for the minimum wager. Success is private, as is the updated balance.
    function topUp() external {
        euint64 beforePlay = _available(msg.sender);
        _balance(msg.sender, FHE.select(FHE.lt(beforePlay, uint64(MIN)), FHE.asEuint64(START), beforePlay));
    }

    function _available(address player) internal override returns (euint64) {
        euint64 credit = balanceOf[player];
        return FHE.isInitialized(credit) ? credit : FHE.asEuint64(START);
    }

    // No revert, public rejection event or plaintext branch on encrypted data.
    function _stake(euint16 request, ebool valid) private returns (euint16 accepted) {
        ebool inRange = FHE.and(FHE.ge(request, MIN), FHE.le(request, MAX));
        ebool funded = FHE.le(request, _available(msg.sender));
        accepted = FHE.select(FHE.and(valid, FHE.and(inRange, funded)), request, FHE.asEuint16(0));
        FHE.allowThis(accepted);
        FHE.allow(accepted, msg.sender);
    }

    function _share(address player, euint8 value) private {
        FHE.allowThis(value);
        FHE.allow(value, player);
    }

    function _privateCredit(address player, euint64 value) private returns (euint64) {
        FHE.allowThis(value);
        FHE.allow(value, player);
        return value;
    }

    function _balance(address player, euint64 value) internal override {
        balanceOf[player] = _privateCredit(player, value);
    }
}
