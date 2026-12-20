import { z } from "zod";

import { tool } from "./types";

type Token =
  | { type: "number"; value: number }
  | { type: "operator"; value: string }
  | { type: "lparen" }
  | { type: "rparen" };

const OPERATORS = new Set(["+", "-", "*", "/", "%", "^"]);

function tokenize(expression: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;

  while (index < expression.length) {
    const char = expression[index];

    if (/\s/.test(char)) {
      index += 1;
      continue;
    }

    if (/[0-9.]/.test(char)) {
      const start = index;
      let hasDot = false;

      while (index < expression.length && /[0-9.]/.test(expression[index])) {
        if (expression[index] === ".") {
          if (hasDot) {
            throw new Error(
              `Calculator cannot read a number with multiple decimal points near "${expression.slice(start, index + 1)}".`,
            );
          }
          hasDot = true;
        }
        index += 1;
      }

      const text = expression.slice(start, index);
      const value = Number(text);
      if (!Number.isFinite(value)) {
        throw new Error(`Calculator cannot read the number "${text}".`);
      }
      tokens.push({ type: "number", value });
      continue;
    }

    if (OPERATORS.has(char)) {
      tokens.push({ type: "operator", value: char });
      index += 1;
      continue;
    }

    if (char === "(") {
      tokens.push({ type: "lparen" });
      index += 1;
      continue;
    }

    if (char === ")") {
      tokens.push({ type: "rparen" });
      index += 1;
      continue;
    }

    throw new Error(
      `Calculator found an unsupported character "${char}". Use numbers, spaces, parentheses, and + - * / % ^ only.`,
    );
  }

  return tokens;
}

class Parser {
  private position = 0;

  constructor(private readonly tokens: Token[]) {}

  parse(): number {
    if (this.tokens.length === 0) {
      throw new Error("Calculator received an empty expression.");
    }

    const value = this.parseExpression();
    if (this.position < this.tokens.length) {
      throw new Error(
        "Calculator found an unexpected token after the expression. Check parentheses and operators.",
      );
    }
    return value;
  }

  private peek(): Token | undefined {
    return this.tokens[this.position];
  }

  private consumeOperator(value: string): boolean {
    const token = this.peek();
    if (token?.type === "operator" && token.value === value) {
      this.position += 1;
      return true;
    }
    return false;
  }

  private parseExpression(): number {
    let left = this.parseTerm();

    while (true) {
      if (this.consumeOperator("+")) {
        left = this.apply(left, this.parseTerm(), "+");
      } else if (this.consumeOperator("-")) {
        left = this.apply(left, this.parseTerm(), "-");
      } else {
        break;
      }
    }

    return left;
  }

  private parseTerm(): number {
    let left = this.parseFactor();

    while (true) {
      if (this.consumeOperator("*")) {
        left = this.apply(left, this.parseFactor(), "*");
      } else if (this.consumeOperator("/")) {
        left = this.apply(left, this.parseFactor(), "/");
      } else if (this.consumeOperator("%")) {
        left = this.apply(left, this.parseFactor(), "%");
      } else {
        break;
      }
    }

    return left;
  }

  private parseFactor(): number {
    if (this.consumeOperator("-")) {
      return -this.parseFactor();
    }
    if (this.consumeOperator("+")) {
      return this.parseFactor();
    }
    return this.parsePower();
  }

  private parsePower(): number {
    const base = this.parsePrimary();

    if (this.consumeOperator("^")) {
      // 指数右结合：2^3^2 = 2^(3^2)，不是 (2^3)^2。
      const exponent = this.parseFactor();
      return this.apply(base, exponent, "^");
    }

    return base;
  }

  private parsePrimary(): number {
    const token = this.peek();

    if (!token) {
      throw new Error(
        "Calculator expression ended unexpectedly. Check for a missing number or parenthesis.",
      );
    }

    if (token.type === "number") {
      this.position += 1;
      return token.value;
    }

    if (token.type === "lparen") {
      this.position += 1;
      const value = this.parseExpression();
      const closing = this.peek();
      if (closing?.type !== "rparen") {
        throw new Error("Calculator is missing a closing parenthesis ");
      }
      this.position += 1;
      return value;
    }

    throw new Error(
      "Calculator expected a number or a parenthesized expression.",
    );
  }

  private apply(left: number, right: number, operator: string): number {
    let result: number;

    switch (operator) {
      case "+":
        result = left + right;
        break;
      case "-":
        result = left - right;
        break;
      case "*":
        result = left * right;
        break;
      case "/":
        result = left / right;
        break;
      case "%":
        result = left % right;
        break;
      case "^":
        result = Math.pow(left, right);
        break;
      default:
        throw new Error(`Calculator does not support operator "${operator}".`);
    }

    if (!Number.isFinite(result)) {
      throw new Error(
        "Calculator could not finish the expression. Check for division by zero, modulo by zero, or an exponent that is too large.",
      );
    }

    return result;
  }
}

/** 只保留 12 位有效数字，避免 0.1 + 0.2 这类浮点尾差展示给模型。 */
export function formatNumber(value: number): string {
  return String(Number(value.toPrecision(12)));
}

export function calculateExpression(expression: string): string {
  const tokens = tokenize(expression);
  const result = new Parser(tokens).parse();
  return formatNumber(result);
}

export const calculatorTool = tool({
  name: "calculator",
  description:
    'Use this for every exact numeric calculation, including percentages, arithmetic, powers, modulo, parentheses, and unit-free math expressions. Never do arithmetic mentally when this tool is available. expression must contain only numbers, operators, parentheses, and decimal points; do not include English words such as "of". The % operator is modulo, not percent: convert percentages to decimals first, so 18% of 2450 becomes 0.18 * 2450.',
  input: z.object({
    expression: z.string().trim().min(1, "expression is required"),
  }),
  async run({ expression }) {
    return calculateExpression(expression);
  },
});
