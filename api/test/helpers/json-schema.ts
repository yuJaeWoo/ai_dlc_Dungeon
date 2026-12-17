// 테스트용의 작은 JSON Schema 검사기. 판정자의 출력 스키마가 쓰는 낱말만 안다.

type Schema = Record<string, unknown>;

function typeOf(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (typeof value === "number") return Number.isInteger(value) ? "integer" : "number";
  return typeof value;
}

export function schemaProblems(
  schema: Schema,
  value: unknown,
  root: Schema = schema,
  path = "$",
): string[] {
  if (typeof schema["$ref"] === "string") {
    const name = schema["$ref"].replace("#/$defs/", "");
    const target = (root["$defs"] as Record<string, Schema> | undefined)?.[name];
    return target === undefined
      ? [`${path}: 없는 참조 ${name}`]
      : schemaProblems(target, value, root, path);
  }
  if (Array.isArray(schema["anyOf"])) {
    const options = schema["anyOf"] as Schema[];
    return options.some((option) => schemaProblems(option, value, root, path).length === 0)
      ? []
      : [`${path}: anyOf의 어느 것에도 맞지 않는다`];
  }
  if ("const" in schema)
    return schema["const"] === value ? [] : [`${path}: ${String(schema["const"])}이어야 한다`];
  if (Array.isArray(schema["enum"])) {
    return (schema["enum"] as unknown[]).includes(value) ? [] : [`${path}: enum에 없는 값`];
  }
  const expected = schema["type"];
  if (expected !== undefined) {
    const actual = typeOf(value);
    const allowed = Array.isArray(expected) ? (expected as string[]) : [expected as string];
    const fits = allowed.includes(actual) || (actual === "integer" && allowed.includes("number"));
    if (!fits) return [`${path}: ${allowed.join("|")}이어야 하는데 ${actual}이다`];
  }
  if (typeOf(value) === "array" && schema["items"] !== undefined) {
    return (value as unknown[]).flatMap((item, index) =>
      schemaProblems(schema["items"] as Schema, item, root, `${path}[${index}]`),
    );
  }
  if (typeOf(value) === "object" && schema["properties"] !== undefined) {
    const properties = schema["properties"] as Record<string, Schema>;
    const record = value as Record<string, unknown>;
    const problems: string[] = [];
    for (const key of (schema["required"] as string[] | undefined) ?? []) {
      if (!(key in record)) problems.push(`${path}.${key}: 빠졌다`);
    }
    for (const [key, item] of Object.entries(record)) {
      const property = properties[key];
      if (property === undefined) {
        if (schema["additionalProperties"] === false) problems.push(`${path}.${key}: 모르는 필드`);
      } else {
        problems.push(...schemaProblems(property, item, root, `${path}.${key}`));
      }
    }
    return problems;
  }
  return [];
}

/** 구조화된 출력이 받지 않는 낱말이 스키마에 있는지 찾는다. */
export function unsupportedKeywords(schema: unknown, path = "$"): string[] {
  if (Array.isArray(schema))
    return schema.flatMap((item, i) => unsupportedKeywords(item, `${path}[${i}]`));
  if (schema === null || typeof schema !== "object") return [];
  const record = schema as Schema;
  const banned = [
    "minimum",
    "maximum",
    "multipleOf",
    "minLength",
    "maxLength",
    "minItems",
    "maxItems",
    "pattern",
    "oneOf",
    "not",
  ];
  const problems = banned.filter((key) => key in record).map((key) => `${path}: ${key}`);
  if (record["type"] === "object" && record["additionalProperties"] !== false) {
    problems.push(`${path}: additionalProperties가 false가 아니다`);
  }
  const isPropertyMap = path.endsWith(".properties") || path.endsWith(".$defs");
  for (const [key, item] of Object.entries(record)) {
    if (
      !isPropertyMap &&
      (key === "description" || key === "enum" || key === "const" || key === "required")
    )
      continue;
    problems.push(...unsupportedKeywords(item, `${path}.${key}`));
  }
  return problems;
}
