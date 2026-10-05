import { describe, expect, it } from 'vitest';
import {
  canReceivePlacementNotifications,
  evaluatePlacementEligibility,
  MINIMUM_PLACEMENT_SEMESTER,
  placementDriveInputSchema,
  type PlacementCandidateProfile,
  type PlacementDriveCriteria,
} from './placement.js';

describe('placement notification audience', () => {
  it('excludes newly enrolled students and includes placement-stage students', () => {
    expect(canReceivePlacementNotifications(1)).toBe(false);
    expect(canReceivePlacementNotifications(MINIMUM_PLACEMENT_SEMESTER - 1)).toBe(false);
    expect(canReceivePlacementNotifications(MINIMUM_PLACEMENT_SEMESTER)).toBe(true);
    expect(canReceivePlacementNotifications(null)).toBe(false);
  });
});

const futureDate = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

const validDriveInput = {
  company: 'Example Technologies',
  roleTitle: 'Graduate Engineer',
  description: 'A structured graduate engineering opportunity.',
  location: 'Kochi',
  employmentType: 'Full-time',
  packageLpa: 8.5,
  minimumCgpa: 7.5,
  maximumBacklogs: 0,
  eligibleDepartments: ['Computer Science & Engineering'],
  requiredSkills: ['TypeScript', 'SQL'],
  minimumSkillMatches: 1,
  allowSkillException: true,
  skillExceptionCgpaDelta: 0.5,
  applicationDeadline: futureDate(5),
  driveDate: futureDate(10),
};

describe('placementDriveInputSchema', () => {
  it('accepts a valid drive and deduplicates departments and skills case-insensitively', () => {
    const result = placementDriveInputSchema.parse({
      ...validDriveInput,
      eligibleDepartments: ['Computer Science & Engineering', ' computer science & engineering '],
      requiredSkills: ['TypeScript', 'typescript', 'SQL'],
    });
    expect(result.eligibleDepartments).toEqual(['Computer Science & Engineering']);
    expect(result.requiredSkills).toEqual(['TypeScript', 'SQL']);
  });

  it('rejects invalid dates, excessive skill matches, and CGPA exceptions above 0.50', () => {
    expect(placementDriveInputSchema.safeParse({
      ...validDriveInput,
      minimumSkillMatches: 3,
      skillExceptionCgpaDelta: 0.51,
      applicationDeadline: futureDate(10),
      driveDate: futureDate(5),
    }).success).toBe(false);
  });
});

const candidate: PlacementCandidateProfile = {
  profileComplete: true,
  cgpa: 8.2,
  activeBacklogs: 0,
  department: 'Computer Science & Engineering',
  skills: ['TypeScript', 'React', 'Node.js'],
  verifiedSkills: ['TypeScript', 'React'],
};

const drive: PlacementDriveCriteria = {
  minimumCgpa: 8,
  maximumBacklogs: 0,
  eligibleDepartments: ['Computer Science & Engineering'],
  requiredSkills: ['TypeScript', 'React', 'Node.js'],
  minimumVerifiedSkillMatches: 2,
  allowSkillBasedCgpaException: true,
  skillExceptionMaxCgpaGap: 0.5,
};

describe('evaluatePlacementEligibility', () => {
  it('classifies a candidate meeting every standard threshold as standard', () => {
    const result = evaluatePlacementEligibility(candidate, drive);
    expect(result.eligibilityType).toBe('standard');
    expect(result.reasons.skills.matchedVerifiedSkills).toEqual(['TypeScript', 'React']);
  });

  it('allows a CGPA exception within 0.50 only when all required skills are verified', () => {
    const result = evaluatePlacementEligibility(
      { ...candidate, cgpa: 7.5, verifiedSkills: ['TypeScript', 'React', 'Node.js'] },
      drive,
    );
    expect(result.eligibilityType).toBe('skill_exception');
    expect(result.reasons.skillException.allRequiredSkillsVerified).toBe(true);
  });

  it('does not count unverified skills toward standard eligibility', () => {
    const result = evaluatePlacementEligibility(
      { ...candidate, verifiedSkills: ['TypeScript'] },
      drive,
    );
    expect(result.eligibilityType).toBe('ineligible');
    expect(result.reasons.skills.passed).toBe(false);
  });

  it('requires at least one configured and verified skill for standard eligibility', () => {
    const result = evaluatePlacementEligibility(candidate, {
      ...drive,
      requiredSkills: [],
      minimumVerifiedSkillMatches: 0,
    });
    expect(result.eligibilityType).toBe('ineligible');
    expect(result.reasons.skills.minimumVerifiedMatches).toBe(1);
  });

  it('never waives department or backlog requirements', () => {
    const verifiedSkills = ['TypeScript', 'React', 'Node.js'];
    const wrongDepartment = evaluatePlacementEligibility(
      { ...candidate, cgpa: 7.7, department: 'Mechanical Engineering', verifiedSkills },
      drive,
    );
    const tooManyBacklogs = evaluatePlacementEligibility(
      { ...candidate, cgpa: 7.7, activeBacklogs: 1, verifiedSkills },
      drive,
    );
    expect(wrongDepartment.eligibilityType).toBe('ineligible');
    expect(tooManyBacklogs.eligibilityType).toBe('ineligible');
  });

  it('caps a configured CGPA waiver at 0.50', () => {
    const result = evaluatePlacementEligibility(
      { ...candidate, cgpa: 7.49, verifiedSkills: ['TypeScript', 'React', 'Node.js'] },
      { ...drive, skillExceptionMaxCgpaGap: 2 },
    );
    expect(result.eligibilityType).toBe('ineligible');
    expect(result.reasons.skillException.maximumCgpaGap).toBe(0.5);
  });
});
