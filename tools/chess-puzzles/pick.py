"""Pick the Chess Quest challenges out of the Lichess puzzle database (CC0, https://database.lichess.org).

  python3 -m pip install chess zstandard
  curl -r 0-62914559 -o part.zst https://database.lichess.org/lichess_db_puzzle.csv.zst   # the first 60 MB is plenty
  python3 pick.py part.zst candidates.json      # sort puzzles into kinds of question
  node check.cjs candidates.json ../../chess/puzzles.js   # keep the ones with a single good answer (engine check)

Every position is turned round so the player is White. The easy kinds (KINDS) ask only for the first answer move of a
puzzle. The deeper ones (DEEP) ask for two: your move, Black's reply, and the move that cashes in.
"""
import json, random, sys
import chess, zstandard

WORTH = {1: 1, 2: 3, 3: 3, 4: 5, 5: 9, 6: 100}
# kind: (rating from, to, how many candidates to keep)
KINDS = {'free': (300, 950, 420), 'escape': (300, 900, 200), 'bait': (500, 1100, 260), 'save': (500, 1200, 260), 'mate': (350, 1050, 300)}
DEEP = {'fork': (700, 1350, 240), 'pin': (750, 1350, 160), 'skewer': (700, 1350, 160), 'mate2': (700, 1500, 240), 'guard': (900, 1550, 160), 'disco': (800, 1550, 180), 'move': (1050, 1800, 330)}


def lines(path):
    r, buf = zstandard.ZstdDecompressor().stream_reader(open(path, 'rb')), b''
    while True:
        try: d = r.read(1 << 22)
        except zstandard.ZstdError: return  # the file was cut short on purpose
        if not d: return
        *full, buf = (buf + d).split(b'\n'); yield from full


def recaptured(b, m):  # could the piece that lands on m's square be taken?
    b.push(m); hit = any(x.to_square == m.to_square for x in b.generate_legal_captures()); b.pop(); return hit


def losing(b, m):  # a tempting capture that gives up more than it wins
    v = b.piece_type_at(m.to_square)
    return v and v > 1 and WORTH[b.piece_type_at(m.from_square)] > WORTH[v] and recaptured(b, m)


def kind_of(b, m, themes, end):
    if 'mateIn1' in themes: return 'mate'
    if m.promotion or b.is_en_passant(m) or 'mate' in themes: return None
    if b.is_check(): return 'escape' if b.legal_moves.count() > 1 else None
    victim = b.piece_type_at(m.to_square)
    if victim:
        if victim < 2 or recaptured(b, m): return None
        return 'bait' if any(losing(b, x) for x in b.generate_legal_captures()) else 'free'
    mover = b.piece_type_at(m.from_square)
    if mover in (2, 3, 4, 5) and b.attackers(chess.BLACK, m.from_square) and not b.gives_check(m):
        cheapest = min(WORTH[b.piece_type_at(s)] for s in b.attackers(chess.BLACK, m.from_square))
        if cheapest < WORTH[mover] or not b.attackers(chess.WHITE, m.from_square): return 'save'
    return None


def behind(b, sq, to):  # the two black pieces in line with a white slider on sq, one behind the other, front one on `to`
    df, dr = chess.square_file(to) - chess.square_file(sq), chess.square_rank(to) - chess.square_rank(sq); n = max(abs(df), abs(dr)); df //= n; dr //= n
    f, r = chess.square_file(to) + df, chess.square_rank(to) + dr
    while 0 <= f < 8 and 0 <= r < 8:
        s = chess.square(f, r); p = b.piece_at(s)
        if p: return s if p.color == chess.BLACK else None
        f += df; r += dr
    return None


def deep_kind(b, line, themes):  # b: your move. line: yours, Black's reply, yours. Checks on the board that the theme is really there
    m, reply, m2 = line; mover = b.piece_type_at(m.from_square); took = b.piece_type_at(m.to_square)
    if any(x.promotion for x in line) or b.is_en_passant(m) or b.is_castling(m): return None
    if 'mateIn2' in themes: return 'mate2'
    if 'mate' in themes: return None
    was = {s: set(b.attacks(s)) for s in b.pieces(3, True) | b.pieces(4, True) | b.pieces(5, True)}
    b.push(m); hit = [s for s in b.attacks(m.to_square) if b.color_at(s) == chess.BLACK]; worth = lambda s: WORTH[b.piece_type_at(s)]
    good = [s for s in hit if worth(s) > WORTH[mover] or worth(s) >= 3 and not b.attackers(chess.BLACK, s)]
    pins, skewers, opened = [], [], []
    if mover in (3, 4, 5):
        for s in hit:
            t = behind(b, m.to_square, s)
            if t is not None and worth(s) >= 3 and worth(t) >= 3 and worth(s) != worth(t): (pins if worth(t) > worth(s) and worth(t) >= 9 else skewers if worth(s) >= 9 else []).append((s, t))
    for s, old in was.items():
        if s != m.from_square: opened += [t for t in b.attacks(s) if t not in old and b.color_at(t) == chess.BLACK and m.from_square in chess.SquareSet.between(s, t) and worth(t) >= 3]
    b.push(reply); won = b.piece_type_at(m2.to_square); b.pop(); b.pop()
    if not won or won < 2: return None
    if 'discoveredAttack' in themes and opened and mover != 6: return 'disco'
    if 'capturingDefender' in themes and took and took > 1: return 'guard'
    if 'skewer' in themes and m2.from_square == m.to_square and any(m2.to_square == t and s == reply.from_square for s, t in skewers): return 'skewer'
    if 'pin' in themes and any(m2.to_square == s for s, t in pins) and 'fork' not in themes: return 'pin'
    if 'fork' in themes and len(good) > 1 and m2.from_square == m.to_square and m2.to_square in good: return 'fork'
    return None


def flip(uci): return ''.join(str(9 - int(c)) if c.isdigit() else c for c in uci)


out, deep = {k: [] for k in KINDS}, {k: [] for k in DEEP}
for l in lines(sys.argv[1]):
    f = l.decode().split(',')
    if f[0] == 'PuzzleId' or len(f) < 9: continue
    rating, dev, liked, plays = map(int, f[3:7])
    if rating > 1800 or dev > 95 or liked < 85 or plays < 200: continue
    moves, themes = f[2].split(), f[7].split()
    if len(moves) > 6: continue
    b = chess.Board(f[1])
    if b.turn == chess.WHITE: b = b.mirror(); moves = [flip(m) for m in moves]
    start = b.fen(); b.push_uci(moves[0]); m = chess.Move.from_uci(moves[1]); men = len(b.piece_map())
    if rating <= 1200:
        k = kind_of(b, m, themes, moves)
        if k and KINDS[k][0] <= rating <= KINDS[k][1] and men >= 6: out[k].append([f[0], start, moves[0], moves[1], rating]); continue
    if len(moves) != 4 or men < 8 or len(moves[3]) > 4: continue
    line = [chess.Move.from_uci(x) for x in moves[1:]]; k = deep_kind(b, line, themes); row = [f[0], start, moves[0], ' '.join(moves[1:]), rating]
    if k and DEEP[k][0] <= rating <= DEEP[k][1]: deep[k].append(row)
    elif not k and DEEP['move'][0] <= rating and not line[0].promotion and not b.is_en_passant(line[0]): deep['move'].append(row)
random.seed(7)
out.update(deep)
for k, (lo, hi, n) in {**KINDS, **DEEP}.items():
    print(k, len(out[k]), 'found'); bins = {}
    for p in out[k]: bins.setdefault((p[4] - lo) * 6 // (hi - lo + 1), []).append(p)
    out[k] = [p for b in bins.values() for p in random.sample(b, min(len(b), n // 6))]
json.dump(out, open(sys.argv[2], 'w')); print({k: len(v) for k, v in out.items()})
