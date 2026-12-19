/** Small arithmetic evaluator for the transaction form calculator.
 * Replaces eval(): only numbers and + - * / % ( ) are accepted, with tight
 * limits on length, token count and nesting depth. */

type Operator = '+' | '-' | '*' | '/' | '%';

type Token =
  | { kind: 'number'; value: number }
  | { kind: 'operator'; value: Operator }
  | { kind: 'paren'; value: '(' | ')' };

const MAX_EXPRESSION_LENGTH = 200;
const MAX_TOKENS = 100;
const MAX_DEPTH = 16;

function tokenize(input: string): Token[] {
  const expression = input.trim();
  if (!expression) throw new Error('Empty expression');
  if (expression.length > MAX_EXPRESSION_LENGTH) throw new Error('Expression is too long');

  const tokens: Token[] = [];
  let index = 0;

  while (index < expression.length) {
    const char = expression[index];

    if (/\s/.test(char)) {
      index += 1;
      continue;
    }

    if (/[0-9.]/.test(char)) {
      let raw = '';
      while (index < expression.length && /[0-9.]/.test(expression[index])) {
        raw += expression[index];
        index += 1;
      }
      if ((raw.match(/\./g)?.length ?? 0) > 1) throw new Error('Invalid number');
      const value = Number(raw);
      if (!Number.isFinite(value)) throw new Error('Invalid number');
      tokens.push({ kind: 'number', value });
      if (tokens.length > MAX_TOKENS) throw new Error('Expression is too long');
      continue;
    }

    if ('+-*/%'.includes(char)) {
      tokens.push({ kind: 'operator', value: char as Operator });
      index += 1;
      continue;
    }

    if (char === '(' || char === ')') {
      tokens.push({ kind: 'paren', value: char });
      index += 1;
      continue;
    }

    throw new Error('Invalid character');
  }

  if (!tokens.length || tokens.length > MAX_TOKENS) throw new Error('Invalid expression');
  return tokens;
}

class ArithmeticParser {
  private position = 0;

  constructor(private readonly tokens: Token[]) {}

  parse(): number {
    const result = this.parseExpression(0);
    if (this.position !== this.tokens.length) throw new Error('Unexpected token');
    if (!Number.isFinite(result)) throw new Error('Invalid result');
    return result;
  }

  private peek(): Token | undefined {
    return this.tokens[this.position];
  }

  private consume(): Token | undefined {
    return this.tokens[this.position++];
  }

  private parseExpression(depth: number): number {
    let value = this.parseTerm(depth);
    while (true) {
      const token = this.peek();
      if (token?.kind !== 'operator' || (token.value !== '+' && token.value !== '-')) break;
      this.consume();
      const right = this.parseTerm(depth);
      value = token.value === '+' ? value + right : value - right;
    }
    return value;
  }

  private parseTerm(depth: number): number {
    let value = this.parseFactor(depth);
    while (true) {
      const token = this.peek();
      if (token?.kind !== 'operator' || !['*', '/', '%'].includes(token.value)) break;
      this.consume();
      const right = this.parseFactor(depth);
      if ((token.value === '/' || token.value === '%') && right === 0) {
        throw new Error('Cannot divide by zero');
      }
      value = token.value === '*' ? value * right : token.value === '/' ? value / right : value % right;
    }
    return value;
  }

  private parseFactor(depth: number): number {
    if (depth > MAX_DEPTH) throw new Error('Expression is nested too deeply');
    const token = this.consume();
    if (!token) throw new Error('Incomplete expression');

    if (token.kind === 'number') return token.value;

    if (token.kind === 'operator' && (token.value === '+' || token.value === '-')) {
      const operand = this.parseFactor(depth + 1);
      return token.value === '-' ? -operand : operand;
    }

    if (token.kind === 'paren' && token.value === '(') {
      const value = this.parseExpression(depth + 1);
      const closing = this.consume();
      if (!closing || closing.kind !== 'paren' || closing.value !== ')') {
        throw new Error('Missing closing parenthesis');
      }
      return value;
    }

    throw new Error('Invalid expression');
  }
}

export function evaluateArithmeticExpression(input: string): number {
  return new ArithmeticParser(tokenize(input)).parse();
}
