const VALUES: [string, number][] = [["X", 10], ["IX", 9], ["V", 5], ["IV", 4], ["I", 1]];

/** Roman numerals up to 39 are all this book needs (ten chapters). */
export class Roman {
  static toInt(s: string): number {
    let rest = s.toUpperCase();
    let total = 0;
    for (const [sym, v] of VALUES) {
      while (rest.startsWith(sym)) {
        total += v;
        rest = rest.slice(sym.length);
      }
    }
    return rest.length === 0 ? total : NaN;
  }

  static fromInt(n: number): string {
    let rest = n;
    let out = "";
    for (const [sym, v] of VALUES) {
      while (rest >= v) {
        out += sym;
        rest -= v;
      }
    }
    return out;
  }
}
