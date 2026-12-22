import type { Environment, TableRow } from "@/lib/types";

export const SAMPLE_SEED = 20261222;
export const SAMPLE_RECORD_COUNT = 500;

const BASELINE_COLUMNS = [
  "record_id",
  "full_name",
  "email",
  "department",
  "office",
  "role",
  "status",
  "start_date",
  "salary_band",
  "manager",
] as const;

const SIT_COLUMNS = [...BASELINE_COLUMNS, "integration_batch"];
const UAT_COLUMNS = [
  "record_id",
  "full_name",
  "email",
  "department",
  "office",
  "role",
  "status",
  "start_date",
  "salary_band",
  "acceptance_notes",
];

const FIRST_NAMES = [
  "Adaeze",
  "Ade",
  "Amara",
  "Amina",
  "Anika",
  "Bola",
  "Chidi",
  "Chinelo",
  "Dami",
  "Dumebi",
  "Efe",
  "Ekene",
  "Emeka",
  "Esosa",
  "Femi",
  "Folake",
  "Ife",
  "Ikenna",
  "Jide",
  "Kambi",
  "Kelechi",
  "Lami",
  "Mina",
  "Nkechi",
  "Nneka",
  "Obi",
  "Ola",
  "Sade",
  "Tayo",
  "Tobi",
  "Uche",
  "Yemi",
];

const LAST_NAMES = [
  "Abara",
  "Achebe",
  "Adeyemi",
  "Ajayi",
  "Akinola",
  "Anyanwu",
  "Balogun",
  "Bassey",
  "Danjuma",
  "Duru",
  "Eze",
  "Falana",
  "Ibe",
  "Idowu",
  "Ilesanmi",
  "Jibril",
  "Kalu",
  "Lawal",
  "Mbah",
  "Nwosu",
  "Obi",
  "Ojo",
  "Okeke",
  "Olatunji",
  "Onyeka",
  "Oyibo",
  "Salami",
  "Tella",
  "Umeh",
  "Yusuf",
];

const DEPARTMENTS: readonly {
  name: string;
  roles: readonly string[];
}[] = [
  {
    name: "Finance",
    roles: ["Accounts Payable Clerk", "Financial Analyst", "Payroll Officer"],
  },
  {
    name: "Operations",
    roles: ["Operations Coordinator", "Logistics Planner", "Process Analyst"],
  },
  {
    name: "People",
    roles: ["Recruitment Partner", "People Administrator", "Learning Coordinator"],
  },
  {
    name: "Technology",
    roles: ["Software Engineer", "Data Analyst", "Platform Engineer"],
  },
  {
    name: "Customer Care",
    roles: ["Support Specialist", "Customer Success Lead", "Case Manager"],
  },
  {
    name: "Procurement",
    roles: ["Buyer", "Vendor Manager", "Contracts Analyst"],
  },
];

const OFFICES = [
  "Lagos Annex",
  "Abuja House",
  "Kigali Studio",
  "Nairobi Hub",
  "Accra Office",
  "Remote",
];

const STATUSES = ["Active", "Active", "Active", "On leave", "Probation"];
const SALARY_BANDS = ["Band 1", "Band 2", "Band 3", "Band 4", "Band 5", "Band 6"];
const MANAGERS = [
  "Avery Stone",
  "Jordan Blake",
  "Morgan Reed",
  "Riley Chen",
  "Casey Patel",
  "Taylor Brooks",
  "Quinn Harper",
  "Sasha Bell",
  "Drew Coleman",
  "Emery Foster",
  "Rowan Price",
  "Skyler Grant",
];
const ACCEPTANCE_NOTES = [
  "Awaiting review",
  "Approved by UAT lead",
  "Needs clarification",
  "Verified with business",
];

type RandomSource = () => number;
type SampleRecord = Record<string, string>;

interface EnvironmentRecipe {
  id: string;
  name: string;
  key: string;
  columns: string[];
  absentCount: number;
  changedCount: number;
  extraStartId: number;
  seed: number;
  extraColumns: (rng: RandomSource) => SampleRecord;
  changeFields: readonly string[];
}

function createRandom(seed: number): RandomSource {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(random: RandomSource, items: readonly T[]): T {
  const item = items[Math.floor(random() * items.length)];
  if (item === undefined) {
    throw new Error("Cannot pick from an empty list.");
  }
  return item;
}

function pad(value: number, length: number): string {
  return String(value).padStart(length, "0");
}

function formatDate(random: RandomSource): string {
  const start = Date.UTC(2018, 0, 1);
  const end = Date.UTC(2026, 10, 30);
  const day = 86_400_000;
  const offset = Math.floor(random() * ((end - start) / day));
  return new Date(start + offset * day).toISOString().slice(0, 10);
}

function createBaseRecord(index: number, random: RandomSource): SampleRecord {
  const firstName = pick(random, FIRST_NAMES);
  const lastName = pick(random, LAST_NAMES);
  const department = pick(random, DEPARTMENTS);
  const recordNumber = pad(index + 1, 4);

  return {
    record_id: `EMP-${recordNumber}`,
    full_name: `${firstName} ${lastName}`,
    email: `${firstName}.${lastName}.${recordNumber}@example.test`.toLowerCase(),
    department: department.name,
    office: pick(random, OFFICES),
    role: pick(random, department.roles),
    status: pick(random, STATUSES),
    start_date: formatDate(random),
    salary_band: pick(random, SALARY_BANDS),
    manager: pick(random, MANAGERS),
  };
}

function pickDistinctIndices(random: RandomSource, upperBound: number, count: number): Set<number> {
  const indices = new Set<number>();
  while (indices.size < count) {
    indices.add(Math.floor(random() * upperBound));
  }
  return indices;
}

function changedValue(field: string, current: string, random: RandomSource): string {
  const pools: Record<string, readonly string[]> = {
    office: OFFICES,
    status: ["Active", "On leave", "Probation"],
    salary_band: SALARY_BANDS,
    role: DEPARTMENTS.flatMap((department) => department.roles),
    manager: MANAGERS,
  };
  const pool = pools[field] ?? [];
  const alternatives = pool.filter((value) => value !== current);
  return alternatives.length > 0 ? pick(random, alternatives) : current;
}

function toTableRows(cells: SampleRecord[], idPrefix: string): TableRow[] {
  return cells.map((rowCells, index) => ({
    id: `${idPrefix}-${index + 1}`,
    cells: rowCells,
  }));
}

function buildEnvironment(
  recipe: EnvironmentRecipe,
  baseRecords: readonly SampleRecord[],
): Environment {
  const random = createRandom(recipe.seed);
  const absentIndices = pickDistinctIndices(random, baseRecords.length, recipe.absentCount);
  const presentIndices = baseRecords
    .map((_, index) => index)
    .filter((index) => !absentIndices.has(index));
  const changedIndices = new Set<number>();
  while (changedIndices.size < recipe.changedCount) {
    changedIndices.add(pick(random, presentIndices));
  }

  const environmentCells: SampleRecord[] = presentIndices.map((index) => {
    const baseRecord = baseRecords[index];
    if (!baseRecord) {
      throw new Error("Sample record index is out of range.");
    }
    const cells: SampleRecord = { ...baseRecord, ...recipe.extraColumns(random) };

    if (changedIndices.has(index)) {
      const mutableFields = recipe.changeFields.filter((field) => Object.hasOwn(cells, field));
      const firstField = pick(random, mutableFields);
      cells[firstField] = changedValue(firstField, cells[firstField] ?? "", random);

      // Some rows get a second changed value so counts are not too uniform.
      if (random() < 0.3) {
        const remainingFields = mutableFields.filter((field) => field !== firstField);
        if (remainingFields.length > 0) {
          const secondField = pick(random, remainingFields);
          cells[secondField] = changedValue(secondField, cells[secondField] ?? "", random);
        }
      }
    }

    return cells;
  });

  const extraCount = absentIndices.size;
  for (let extraIndex = 0; extraIndex < extraCount; extraIndex += 1) {
    const recordNumber = pad(recipe.extraStartId + extraIndex, 4);
    const record = createBaseRecord(extraIndex + recipe.extraStartId, random);
    const extraCells: SampleRecord = {
      ...record,
      record_id: `EMP-${recordNumber}`,
      ...recipe.extraColumns(random),
    };
    environmentCells.push(extraCells);
  }

  const rows = toTableRows(environmentCells, recipe.key);
  return {
    id: recipe.id,
    name: recipe.name,
    sourceName: "Sample data",
    columns: [...recipe.columns],
    rows,
    deletedRowIds: [],
    kind: "sample",
    revision: 0,
  };
}

const RECIPES: readonly EnvironmentRecipe[] = [
  {
    id: "development",
    name: "Development",
    key: "dev",
    columns: [...BASELINE_COLUMNS],
    absentCount: 0,
    changedCount: 0,
    extraStartId: 9000,
    seed: SAMPLE_SEED,
    extraColumns: () => ({}),
    changeFields: [],
  },
  {
    id: "sit",
    name: "System Integration Testing (SIT)",
    key: "sit",
    columns: SIT_COLUMNS,
    absentCount: 12,
    changedCount: 34,
    extraStartId: 9001,
    seed: SAMPLE_SEED + 101,
    extraColumns: (random) => ({
      integration_batch: `BATCH-${pad(1 + Math.floor(random() * 8), 2)}`,
    }),
    changeFields: ["office", "status", "salary_band", "role", "manager"],
  },
  {
    id: "uat",
    name: "User Acceptance Testing (UAT)",
    key: "uat",
    columns: UAT_COLUMNS,
    absentCount: 8,
    changedCount: 26,
    extraStartId: 9101,
    seed: SAMPLE_SEED + 202,
    extraColumns: (random) => ({
      acceptance_notes: pick(random, ACCEPTANCE_NOTES),
    }),
    changeFields: ["office", "status", "salary_band", "role"],
  },
];

/**
 * Generates 500 records for each of three environments with a fixed seed.
 * SIT and UAT each have changed values, missing rows and extra rows.
 * SIT adds an extra column; UAT is missing "manager" and adds another column.
 */
export function createSampleEnvironments(): Environment[] {
  const baseRandom = createRandom(SAMPLE_SEED);
  const baseRecords = Array.from({ length: SAMPLE_RECORD_COUNT }, (_, index) =>
    createBaseRecord(index, baseRandom),
  );

  return RECIPES.map((recipe) => buildEnvironment(recipe, baseRecords));
}
