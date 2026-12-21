"""Pick the Chess Quest challenges out of the Lichess puzzle database (CC0, https://database.lichess.org).

  python3 -m pip install chess zstandard
  curl -r 0-62914559 -o part.zst https://database.lichess.org/lichess_db_puzzle.csv.zst   # the first 60 MB is plenty
  python3 pick.py part.zst candidates.json      # sort puzzles into kinds of question
  node check.cjs candidates.json ../../chess/puzzles.js   # keep the ones with a single good answer (engine check)

Every position is turned round so the player is White. Only the first answer move of a puzzle is asked.
"""
import json, random, sys
import chess, zstandard

WORTH = {1: 1, 2: 3, 3: 3, 4: 5, 5: 9, 6: 100}
# kind: (rating from, to, how many candidates to keep)
KINDS = {'free': (300, 950, 420), 'escape': (300, 900, 200), 'bait': (500, 1100, 260), 'save': (500, 1200, 260), 'mate': (350, 1050, 300)}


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


def flip(uci): return ''.join(str(9 - int(c)) if c.isdigit() else c for c in uci)


out = {k: [] for k in KINDS}
for l in lines(sys.argv[1]):
    f = l.decode().split(',')
    if f[0] == 'PuzzleId' or len(f) < 9: continue
    rating, dev, liked, plays = map(int, f[3:7])
    if rating > 1200 or dev > 95 or liked < 85 or plays < 200: continue
    moves, themes = f[2].split(), f[7].split()
    if len(moves) > 6: continue
    b = chess.Board(f[1])
    if b.turn == chess.WHITE: b = b.mirror(); moves = [flip(m) for m in moves]
    start = b.fen(); b.push_uci(moves[0]); m = chess.Move.from_uci(moves[1]); k = kind_of(b, m, themes, moves)
    if k and KINDS[k][0] <= rating <= KINDS[k][1] and len(b.piece_map()) >= 6: out[k].append([f[0], start, moves[0], moves[1], rating])
random.seed(7)
for k, (lo, hi, n) in KINDS.items():
    print(k, len(out[k]), 'found'); bins = {}
    for p in out[k]: bins.setdefault((p[4] - lo) * 6 // (hi - lo + 1), []).append(p)
    out[k] = [p for b in bins.values() for p in random.sample(b, min(len(b), n // 6))]
json.dump(out, open(sys.argv[2], 'w')); print({k: len(v) for k, v in out.items()})
