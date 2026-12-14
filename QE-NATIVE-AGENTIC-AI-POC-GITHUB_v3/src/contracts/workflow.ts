import { z } from "zod";

export const COVERAGE_TARGET = 0.8;

export const StoryInput = z.object({
  id: z.string().min(1),
  source: z.enum(["github-issue", "local-file"]),
  url: z.string().url().optional(),
  title: z.string().min(1),
  description: z.string().min(1),
  acceptanceCriteria: z.array(z.string().min(1)).min(1),
  application: z.object({
    name: z.string().min(1),
    baseUrl: z.string().url(),
    scenario: z.string().min(1),
  }),
});
export type StoryInput = z.infer<typeof StoryInput>;

export const Gap = z.object({
  field: z.string().min(1),
  severity: z.enum(["low", "medium", "high"]),
  description: z.string().min(1),
});
export type Gap = z.infer<typeof Gap>;

export const RequirementAnalysis = z.object({
  storyId: z.string().min(1),
  normalizedCriteria: z
    .array(
      z.object({
        id: z.string().min(1),
        statement: z.string().min(1),
        testable: z.boolean(),
      }),
    )
    .min(1),
  gaps: z.array(Gap),
  risks: z.array(z.string()),
  readyForTestDesign: z.boolean(),
});
export type RequirementAnalysis = z.infer<typeof RequirementAnalysis>;

export const TestCase = z.object({
  id: z.string().min(1),
  feature: z.string().min(1),
  scenario: z.string().min(1),
  type: z.enum(["positive", "negative", "boundary"]),
  criterionIds: z.array(z.string().min(1)).min(1),
  given: z.array(z.string().min(1)).min(1),
  when: z.array(z.string().min(1)).min(1),
  then: z.array(z.string().min(1)).min(1),
  automatable: z.boolean(),
});
export type TestCase = z.infer<typeof TestCase>;

export const Coverage = z.object({
  criteriaTotal: z.number().int().nonnegative(),
  criteriaCovered: z.number().int().nonnegative(),
  ratio: z.number().min(0).max(1),
  target: z.number().min(0).max(1),
  meetsTarget: z.boolean(),
});
export type Coverage = z.infer<typeof Coverage>;

export const TestPack = z.object({
  storyId: z.string().min(1),
  cases: z.array(TestCase).min(1),
  coverage: Coverage,
});
export type TestPack = z.infer<typeof TestPack>;

export const CodeFile = z.object({
  path: z.string().min(1),
  description: z.string().min(1),
  content: z.string().min(1),
});
export type CodeFile = z.infer<typeof CodeFile>;

export const AutomationPackage = z.object({
  storyId: z.string().min(1),
  testCaseIds: z.array(z.string().min(1)).min(1),
  files: z.array(CodeFile).min(1),
  validation: z.object({
    parsed: z.boolean(),
    issues: z.array(z.string()),
  }),
});
export type AutomationPackage = z.infer<typeof AutomationPackage>;

export const ExecutionFailure = z.object({
  title: z.string(),
  message: z.string(),
});
export type ExecutionFailure = z.infer<typeof ExecutionFailure>;

export const ExecutionResult = z.object({
  storyId: z.string().min(1),
  command: z.string().min(1),
  status: z.enum(["passed", "failed", "blocked"]),
  startedAt: z.string().datetime(),
  finishedAt: z.string().datetime(),
  stats: z.object({
    total: z.number().int().nonnegative(),
    passed: z.number().int().nonnegative(),
    failed: z.number().int().nonnegative(),
    skipped: z.number().int().nonnegative(),
  }),
  reportPath: z.string().optional(),
  resultsPath: z.string().optional(),
  failures: z.array(ExecutionFailure),
});
export type ExecutionResult = z.infer<typeof ExecutionResult>;

export const HealingProposal = z
  .object({
    storyId: z.string().min(1),
    failureTitle: z.string().min(1),
    classification: z.enum([
      "locator",
      "test-code",
      "application-defect",
      "environment",
      "ambiguous",
    ]),
    confidence: z.number().min(0).max(1),
    rationale: z.string().min(1),
    proposedChange: z
      .object({
        file: z.string().min(1),
        summary: z.string().min(1),
        patch: z.string().min(1).optional(),
        find: z.string().min(1).optional(),
        replace: z.string().min(1).optional(),
      })
      .optional(),
    requiresHumanApproval: z.literal(true),
    apply: z.boolean(),
  })
  .superRefine((value, ctx) => {
    if (value.classification === "locator" && !value.proposedChange) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["proposedChange"],
        message: "A locator classification requires a proposed change.",
      });
    }
    if (value.classification !== "locator" && value.proposedChange) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["proposedChange"],
        message: "Only locator drift may include a code change. Report other failures.",
      });
    }
  });
export type HealingProposal = z.infer<typeof HealingProposal>;

export const ApprovalGate = z.object({
  gate: z.enum(["test-pack", "generated-code", "healing-fix"]),
  status: z.enum(["pending", "approved", "rejected"]),
  decidedBy: z.string().optional(),
  note: z.string().optional(),
});
export type ApprovalGate = z.infer<typeof ApprovalGate>;

export const AuditEvent = z.object({
  at: z.string().datetime(),
  actor: z.string().min(1),
  action: z.string().min(1),
  detail: z.string(),
});
export type AuditEvent = z.infer<typeof AuditEvent>;

export const Stage = z.enum([
  "intake",
  "requirement",
  "test-design",
  "test-review",
  "automation",
  "code-review",
  "execution",
  "healing",
  "complete",
]);
export type Stage = z.infer<typeof Stage>;

export const WorkflowState = z.object({
  runId: z.string().min(1),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  stage: Stage,
  dryRun: z.boolean(),
  story: StoryInput,
  requirement: RequirementAnalysis.optional(),
  testPack: TestPack.optional(),
  testApproval: ApprovalGate.optional(),
  automation: AutomationPackage.optional(),
  codeApproval: ApprovalGate.optional(),
  execution: ExecutionResult.optional(),
  healing: HealingProposal.optional(),
  healingApproval: ApprovalGate.optional(),
  audit: z.array(AuditEvent),
});
export type WorkflowState = z.infer<typeof WorkflowState>;

export function toCucumberFeature(pack: TestPack): string {
  const feature = pack.cases[0]?.feature ?? pack.storyId;
  const lines = [`Feature: ${feature}`, ""];
  for (const testCase of pack.cases) {
    const tags = [`@${testCase.type}`, ...testCase.criterionIds.map((id) => `@${id}`)].join(" ");
    lines.push(`  ${tags}`);
    lines.push(`  Scenario: ${testCase.scenario}`);
    lines.push(...gherkinLines("Given", testCase.given));
    lines.push(...gherkinLines("When", testCase.when));
    lines.push(...gherkinLines("Then", testCase.then));
    lines.push("");
  }
  return lines.join("\n").trimEnd();
}

function gherkinLines(keyword: string, steps: string[]): string[] {
  return steps.map((step, index) => {
    const text = step.replace(/^(Given|When|Then|And|But)\s+/i, "");
    return `    ${index === 0 ? keyword : "And"} ${text}`;
  });
}

export function verifyCoverage(pack: TestPack, criterionIds: string[]): TestPack {
  const known = new Set(criterionIds);
  const covered = new Set<string>();
  for (const testCase of pack.cases) {
    for (const id of testCase.criterionIds) {
      if (known.has(id)) covered.add(id);
    }
  }
  const criteriaTotal = criterionIds.length;
  const criteriaCovered = covered.size;
  const ratio = criteriaTotal === 0 ? 0 : criteriaCovered / criteriaTotal;
  return {
    ...pack,
    coverage: {
      criteriaTotal,
      criteriaCovered,
      ratio,
      target: COVERAGE_TARGET,
      meetsTarget: ratio >= COVERAGE_TARGET,
    },
  };
}
