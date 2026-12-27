import { z } from "zod";

import { tool } from "./types";

/** 计算器词法分析后的数字、运算符或括号标记。 */
type Token =
  | { type: "number"; value: number }
  | { type: "operator"; value: string }
  | { type: "lparen" }
  | { type: "rparen" };

const OPERATORS = new Set(["+", "-", "*", "/", "%", "^"]);

/** 把表达式字符串拆成 token，并拒绝非法字符。 */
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

/** 递归下降解析器，负责运算优先级、括号和指数结合顺序。 */
class Parser {
  private position = 0;

  /** 创建并初始化当前对象。 */
  constructor(private readonly tokens: Token[]) {}

  /** 解析整个表达式并计算结果。 */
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

  /** 查看当前 token，但不移动位置。 */
  private peek(): Token | undefined {
    return this.tokens[this.position];
  }

  /** 如果当前是指定期望运算符则消费它，否则报错。 */
  private consumeOperator(value: string): boolean {
    const token = this.peek();
    if (token?.type === "operator" && token.value === value) {
      this.position += 1;
      return true;
    }
    return false;
  }

  /** 解析加减层。 */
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

  /** 解析乘除和取模层。 */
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

  /** 解析一元正负号。 */
  private parseFactor(): number {
    if (this.consumeOperator("-")) {
      return -this.parseFactor();
    }
    if (this.consumeOperator("+")) {
      return this.parseFactor();
    }
    return this.parsePower();
  }

  /** 解析指数运算，并处理右结合。 */
  private parsePower(): number {
    const base = this.parsePrimary();

    if (this.consumeOperator("^")) {
      // 指数右结合：2^3^2 = 2^(3^2)，不是 (2^3)^2。
      const exponent = this.parseFactor();
      return this.apply(base, exponent, "^");
    }

    return base;
  }

  /** 解析数字和括号里的基础表达式。 */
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

  /** 对两个数字执行指定二元运算。 */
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

/** 计算器工具入口：不使用 eval，安全计算数学表达式。 */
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
  /** 执行这个工具。 */
  async run({ expression }) {
    return calculateExpression(expression);
  },
});
