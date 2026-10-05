import { z } from 'zod';

const uniqueTrimmedList = (maximumItems: number) => z.array(z.string().trim().min(1).max(120))
  .min(1)
  .max(maximumItems)
  .transform((values) => {
    const seen = new Set<string>();
    return values.filter((value) => {
      const key = value.toLocaleLowerCase('en');
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  });

export const placementDriveInputSchema = z.object({
  company: z.string().trim().min(2).max(120),
  roleTitle: z.string().trim().min(2).max(160),
  description: z.string().trim().min(10).max(4000),
  location: z.string().trim().min(2).max(160),
  employmentType: z.string().trim().min(2).max(80),
  packageLpa: z.coerce.number().finite().min(0).max(9999.99),
  minimumCgpa: z.coerce.number().finite().min(0).max(10),
  maximumBacklogs: z.coerce.number().int().min(0).max(50),
  eligibleDepartments: uniqueTrimmedList(32),
  requiredSkills: uniqueTrimmedList(50),
  minimumSkillMatches: z.coerce.number().int().min(1).max(50),
  allowSkillException: z.boolean(),
  skillExceptionCgpaDelta: z.coerce.number().finite().min(0).max(0.5),
  applicationDeadline: z.coerce.date(),
  driveDate: z.coerce.date(),
}).strict().superRefine((value, context) => {
  if (value.minimumSkillMatches > value.requiredSkills.length) {
    context.addIssue({
      code: 'custom',
      path: ['minimumSkillMatches'],
      message: 'Minimum skill matches cannot exceed the number of required skills.',
    });
  }
  if (value.driveDate.getTime() <= value.applicationDeadline.getTime()) {
    context.addIssue({
      code: 'custom',
      path: ['driveDate'],
      message: 'Drive date must be after the application deadline.',
    });
  }
  if (value.applicationDeadline.getTime() <= Date.now()) {
    context.addIssue({
      code: 'custom',
      path: ['applicationDeadline'],
      message: 'Application deadline must be in the future.',
    });
  }
  if (value.allowSkillException && value.skillExceptionCgpaDelta <= 0) {
    context.addIssue({
      code: 'custom',
      path: ['skillExceptionCgpaDelta'],
      message: 'Choose a positive CGPA exception delta when skill exceptions are enabled.',
    });
  }
});

export type PlacementDriveInput = z.infer<typeof placementDriveInputSchema>;

export type PlacementEligibilityType = 'standard' | 'skill_exception' | 'ineligible';

export const MINIMUM_PLACEMENT_SEMESTER = 5;

export function canReceivePlacementNotifications(semester: number | null | undefined): boolean {
  return Number.isInteger(semester) && Number(semester) >= MINIMUM_PLACEMENT_SEMESTER;
}

export interface PlacementDriveCriteria {
  minimumCgpa: number;
  maximumBacklogs: number;
  eligibleDepartments: string[];
  requiredSkills: string[];
  minimumVerifiedSkillMatches: number;
  allowSkillBasedCgpaException: boolean;
  skillExceptionMaxCgpaGap: number;
}

export interface PlacementCandidateProfile {
  profileComplete: boolean;
  cgpa: number;
  activeBacklogs: number;
  department?: string;
  skills: string[];
  verifiedSkills: string[];
}

export interface PlacementEligibilityEvaluation {
  eligible: boolean;
  eligibilityType: PlacementEligibilityType;
  reasons: {
    profile: { passed: boolean };
    cgpa: { passed: boolean; actual: number; minimum: number; gap: number };
    backlogs: { passed: boolean; actual: number; maximum: number };
    department: { passed: boolean; actual: string | null; eligibleDepartments: string[] };
    skills: {
      passed: boolean;
      minimumVerifiedMatches: number;
      requiredSkills: string[];
      matchedSkills: string[];
      matchedVerifiedSkills: string[];
      missingVerifiedSkills: string[];
    };
    skillException: {
      enabled: boolean;
      maximumCgpaGap: number;
      withinCgpaGap: boolean;
      allRequiredSkillsVerified: boolean;
    };
  };
}

function normalized(value: string): string {
  return value.trim().toLocaleLowerCase('en');
}

function matchingSkills(requiredSkills: string[], candidateSkills: string[]): string[] {
  const candidateSet = new Set(candidateSkills.map(normalized));
  return requiredSkills.filter((skill) => candidateSet.has(normalized(skill)));
}

export function evaluatePlacementEligibility(
  candidate: PlacementCandidateProfile,
  drive: PlacementDriveCriteria,
): PlacementEligibilityEvaluation {
  const departmentPassed = drive.eligibleDepartments.length === 0
    || drive.eligibleDepartments.some((department) => normalized(department) === normalized(candidate.department || ''));
  const backlogsPassed = candidate.activeBacklogs <= drive.maximumBacklogs;
  const cgpaGap = Math.max(0, drive.minimumCgpa - candidate.cgpa);
  const cgpaPassed = cgpaGap === 0;
  const matchedSkills = matchingSkills(drive.requiredSkills, candidate.skills);
  const matchedVerifiedSkills = matchingSkills(drive.requiredSkills, candidate.verifiedSkills);
  const missingVerifiedSkills = drive.requiredSkills.filter(
    (skill) => !matchedVerifiedSkills.some((match) => normalized(match) === normalized(skill)),
  );
  const effectiveMinimumVerifiedSkillMatches = Math.max(1, drive.minimumVerifiedSkillMatches);
  const skillMinimumPassed = drive.requiredSkills.length > 0
    && matchedVerifiedSkills.length >= effectiveMinimumVerifiedSkillMatches;
  const allRequiredSkillsVerified = drive.requiredSkills.length > 0 && missingVerifiedSkills.length === 0;
  const exceptionGap = Math.min(0.5, Math.max(0, drive.skillExceptionMaxCgpaGap));
  const withinExceptionGap = !cgpaPassed && cgpaGap <= exceptionGap;

  const commonRequirementsPassed = candidate.profileComplete && departmentPassed && backlogsPassed;
  const standardEligible = commonRequirementsPassed && cgpaPassed && skillMinimumPassed;
  const exceptionEligible = commonRequirementsPassed
    && drive.allowSkillBasedCgpaException
    && withinExceptionGap
    && allRequiredSkillsVerified;
  const eligibilityType: PlacementEligibilityType = standardEligible
    ? 'standard'
    : exceptionEligible
      ? 'skill_exception'
      : 'ineligible';

  return {
    eligible: eligibilityType !== 'ineligible',
    eligibilityType,
    reasons: {
      profile: { passed: candidate.profileComplete },
      cgpa: {
        passed: cgpaPassed,
        actual: candidate.cgpa,
        minimum: drive.minimumCgpa,
        gap: Number(cgpaGap.toFixed(2)),
      },
      backlogs: { passed: backlogsPassed, actual: candidate.activeBacklogs, maximum: drive.maximumBacklogs },
      department: {
        passed: departmentPassed,
        actual: candidate.department || null,
        eligibleDepartments: drive.eligibleDepartments,
      },
      skills: {
        passed: skillMinimumPassed,
        minimumVerifiedMatches: effectiveMinimumVerifiedSkillMatches,
        requiredSkills: drive.requiredSkills,
        matchedSkills,
        matchedVerifiedSkills,
        missingVerifiedSkills,
      },
      skillException: {
        enabled: drive.allowSkillBasedCgpaException,
        maximumCgpaGap: exceptionGap,
        withinCgpaGap: withinExceptionGap,
        allRequiredSkillsVerified,
      },
    },
  };
}
