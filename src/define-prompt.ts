import { z } from "zod"

export type PromptMeta = {
  name?: string
  version?: string
  description?: string
  author?: string
}

type PromptConfig<T extends z.ZodRawShape> = {
  template: string
  variables: T
}

export class PromptTemplate<T extends z.ZodRawShape> {
  private readonly template: string
  private readonly schema: z.ZodObject<T>
  private readonly variables: T
  private _meta: PromptMeta = {}

  constructor(config: PromptConfig<T>) {
    this.template = dedent(config.template)
    this.variables = config.variables
    this.schema = z.object(config.variables)
  }

  build(vars: z.infer<z.ZodObject<T>>): string {
    const parsed = this.schema.parse(vars)
    return this.template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
      const value = (parsed as Record<string, unknown>)[key]
      return value != null ? String(value) : ""
    })
  }

  meta(metadata: PromptMeta): this {
    this._meta = { ...this._meta, ...metadata }
    return this
  }

  getMeta(): PromptMeta {
    return { ...this._meta }
  }

  extend<U extends z.ZodRawShape>(
    overrides: Partial<PromptConfig<U>>,
  ): PromptTemplate<T & U> {
    const parentOutput = this.template
    const newTemplate = overrides.template
      ? dedent(overrides.template).replace(/\{\{parent\}\}/g, parentOutput)
      : parentOutput

    const mergedVariables = {
      ...this.variables,
      ...overrides.variables,
    } as T & U

    const extended = new PromptTemplate<T & U>({
      template: newTemplate,
      variables: mergedVariables,
    })
    // Skip dedent in constructor for already-processed template
    ;(extended as any).template = newTemplate
    extended._meta = { ...this._meta }
    return extended
  }
}

function dedent(text: string): string {
  // Remove leading/trailing blank lines
  const lines = text.split("\n")

  // Remove first line if empty
  if (lines.length > 0 && lines[0].trim() === "") {
    lines.shift()
  }
  // Remove last line if empty
  if (lines.length > 0 && lines[lines.length - 1].trim() === "") {
    lines.pop()
  }

  if (lines.length === 0) return ""

  // Find minimum indentation (ignoring empty lines)
  const minIndent = lines
    .filter((line) => line.trim().length > 0)
    .reduce((min, line) => {
      const indent = line.match(/^(\s*)/)?.[1].length ?? 0
      return Math.min(min, indent)
    }, Infinity)

  if (minIndent === Infinity) return ""

  return lines.map((line) => line.slice(minIndent)).join("\n")
}

export function definePrompt<T extends z.ZodRawShape>(
  config: PromptConfig<T>,
): PromptTemplate<T> {
  return new PromptTemplate(config)
}
