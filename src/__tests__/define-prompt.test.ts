import { describe, it, expect } from "vitest"
import { z } from "zod"
import { definePrompt } from "../define-prompt"

describe("definePrompt", () => {
  it("builds a basic template with variables", () => {
    const prompt = definePrompt({
      template: `Hello, {{name}}! You are {{age}} years old.`,
      variables: {
        name: z.string(),
        age: z.number(),
      },
    })

    const result = prompt.build({ name: "Alice", age: 30 })
    expect(result).toBe("Hello, Alice! You are 30 years old.")
  })

  it("dedents multiline templates", () => {
    const prompt = definePrompt({
      template: `
        Line one
        Line two
      `,
      variables: {},
    })

    const result = prompt.build({})
    expect(result).toBe("Line one\nLine two")
  })

  it("throws ZodError on invalid variables", () => {
    const prompt = definePrompt({
      template: `Age: {{age}}`,
      variables: {
        age: z.number().min(0).max(120),
      },
    })

    expect(() => prompt.build({ age: -1 } as any)).toThrow()
    expect(() => prompt.build({ age: 200 } as any)).toThrow()
  })

  it("throws on missing required variables", () => {
    const prompt = definePrompt({
      template: `{{name}} - {{email}}`,
      variables: {
        name: z.string(),
        email: z.string(),
      },
    })

    expect(() => prompt.build({ name: "Alice" } as any)).toThrow()
  })

  it("handles optional variables", () => {
    const prompt = definePrompt({
      template: `Name: {{name}}, Bio: {{bio}}`,
      variables: {
        name: z.string(),
        bio: z.string().optional(),
      },
    })

    const result = prompt.build({ name: "Alice" })
    expect(result).toBe("Name: Alice, Bio: ")
  })

  it("handles default values", () => {
    const prompt = definePrompt({
      template: `Role: {{role}}`,
      variables: {
        role: z.string().default("user"),
      },
    })

    const result = prompt.build({})
    expect(result).toBe("Role: user")
  })
})

describe(".meta()", () => {
  it("attaches metadata and returns this", () => {
    const prompt = definePrompt({
      template: `Hello`,
      variables: {},
    })

    const returned = prompt.meta({
      name: "greeting",
      version: "1.0.0",
      description: "A greeting prompt",
      author: "test",
    })

    expect(returned).toBe(prompt)
    expect(prompt.getMeta()).toEqual({
      name: "greeting",
      version: "1.0.0",
      description: "A greeting prompt",
      author: "test",
    })
  })

  it("merges metadata on multiple calls", () => {
    const prompt = definePrompt({
      template: `Hello`,
      variables: {},
    })

    prompt.meta({ name: "v1" }).meta({ version: "2.0.0" })

    expect(prompt.getMeta()).toEqual({
      name: "v1",
      version: "2.0.0",
    })
  })
})

describe(".extend()", () => {
  it("extends a template with {{parent}} placeholder", () => {
    const base = definePrompt({
      template: `Base: {{name}}`,
      variables: {
        name: z.string(),
      },
    })

    const extended = base.extend({
      template: `
        {{parent}}
        Extra: {{extra}}
      `,
      variables: {
        extra: z.string(),
      },
    })

    const result = extended.build({ name: "Alice", extra: "info" })
    expect(result).toBe("Base: Alice\nExtra: info")
  })

  it("inherits parent variables", () => {
    const base = definePrompt({
      template: `{{a}} {{b}}`,
      variables: {
        a: z.string(),
        b: z.number(),
      },
    })

    const extended = base.extend({
      variables: {
        c: z.boolean(),
      },
    })

    // Should still require parent variables
    expect(() => extended.build({ c: true } as any)).toThrow()
  })

  it("inherits parent metadata", () => {
    const base = definePrompt({
      template: `Hello`,
      variables: {},
    }).meta({ name: "base", author: "test" })

    const extended = base.extend({ variables: {} })
    expect(extended.getMeta()).toEqual({ name: "base", author: "test" })
  })

  it("extends without new template (keeps parent template)", () => {
    const base = definePrompt({
      template: `Hello {{name}}`,
      variables: {
        name: z.string(),
      },
    })

    const extended = base.extend({
      variables: {
        extra: z.string().default("default"),
      },
    })

    const result = extended.build({ name: "World" })
    expect(result).toBe("Hello World")
  })
})

describe("README examples", () => {
  it("fortune prompt example works", () => {
    const fortunePrompt = definePrompt({
      template: `
        User: {{userName}}
        Age: {{age}}
        Consultation: {{consultation}}
        Please provide a fortune reading.
      `,
      variables: {
        userName: z.string(),
        age: z.number().min(0).max(120),
        consultation: z.string().max(500),
      },
    })

    const prompt = fortunePrompt.build({
      userName: "Tanaka",
      age: 30,
      consultation: "Should I change jobs?",
    })

    expect(prompt).toContain("User: Tanaka")
    expect(prompt).toContain("Age: 30")
    expect(prompt).toContain("Consultation: Should I change jobs?")
    expect(prompt).toContain("Please provide a fortune reading.")
  })

  it("review prompt with extend example works", () => {
    const reviewPrompt = definePrompt({
      template: `
        Review the following pull request:
        Title: {{title}}
        Description: {{description}}
        Changed files: {{fileCount}}

        Provide a concise code review.
      `,
      variables: {
        title: z.string(),
        description: z.string().optional(),
        fileCount: z.number().int().positive(),
      },
    })

    const detailedReviewPrompt = reviewPrompt.extend({
      template: `
        {{parent}}

        Also check for: security vulnerabilities, performance issues.
      `,
      variables: {
        securityLevel: z.enum(["low", "medium", "high"]).default("medium"),
      },
    })

    const prompt = detailedReviewPrompt.build({
      title: "Add auth",
      fileCount: 5,
    })

    expect(prompt).toContain("Title: Add auth")
    expect(prompt).toContain("Changed files: 5")
    expect(prompt).toContain("Also check for: security vulnerabilities")
  })
})
