import { MODULE_NAMES } from "@/lib/constants";
import type { EnvironmentId, ModuleName, RoutineLanguage } from "@/lib/types";
import { buildMockMigrationData } from "./mock-migration-data";
import type {
  ConfigRecord,
  DefinitionRecord,
  MigrationRecord,
  RoutineSource,
  TableField,
  TableStructure,
} from "./types";

export const MOCK_ROUTINE_COUNT = 520;
export const MOCK_VERSION_COUNT = 70;
export const MOCK_ENQUIRY_COUNT = 70;
export const MOCK_TABLE_COUNT = 120;
export const MOCK_CONFIG_RECORD_COUNT = 160;

export interface MockFailureSets {
  routines: Set<string>;
  versions: Set<string>;
  enquiries: Set<string>;
  tables: Set<string>;
  configRecords: Set<string>;
  migrationRecords: Set<string>;
}

export interface MockData {
  routines: Map<string, RoutineSource>;
  versions: Map<string, DefinitionRecord>;
  enquiries: Map<string, DefinitionRecord>;
  tables: Map<string, TableStructure>;
  configRecords: Map<string, ConfigRecord>;
  migrationRecords: Map<string, MigrationRecord>;
  failures: MockFailureSets;
}

type RandomSource = () => number;

const MODULE_PREFIX: Record<ModuleName, string> = {
  Customer: "CUST",
  Account: "ACCT",
  "Arrangement Architecture": "AA",
  Lending: "LD",
  "Funds Transfer": "FT",
  "Standing Orders": "SO",
  "Close of Business": "COB",
  Other: "GEN",
};

const ROUTINE_ACTIONS = [
  "VALIDATE",
  "UPDATE",
  "CALCULATE",
  "POST",
  "CHECK",
  "BUILD",
  "PROCESS",
  "MAP",
  "ENQUIRE",
  "AUTHORISE",
  "REVERSE",
  "REPORT",
];

const ROUTINE_OBJECTS = [
  "RECORD",
  "PRODUCT",
  "CHARGE",
  "SCHEDULE",
  "LIMIT",
  "STATUS",
  "MAPPING",
  "PARAMETER",
  "RESULT",
  "DETAILS",
  "RULE",
  "CONTRACT",
];

const SCREENS = [
  "MAIN",
  "DETAILS",
  "PARAMETER",
  "PRODUCT",
  "LIMIT",
  "SCHEDULE",
  "LIST",
  "SEARCH",
  "APPROVAL",
  "SUMMARY",
];

const TABLE_ENTITIES = [
  "PARAMETER",
  "PRODUCT",
  "CHARGES",
  "SCHEDULE",
  "MAPPING",
  "RULE",
  "SETTINGS",
  "CONTROL",
  "TEMPLATE",
  "LIMIT",
  "CATEGORY",
  "CLASS",
  "DEFINITION",
  "TYPE",
  "GROUP",
];

const NORMAL_TABLE_FIELDS: readonly TableField[] = [
  { name: "ID", type: "A", length: 10, valueStructure: "single" },
  { name: "SHORT.DESCRIPTION", type: "A", length: 35, valueStructure: "single" },
  { name: "STATUS", type: "A", length: 2, valueStructure: "single" },
  { name: "CATEGORY", type: "A", length: 6, valueStructure: "single" },
  { name: "VALUE.DATE", type: "D", length: 10, valueStructure: "single" },
  { name: "INPUTTER", type: "A", length: 8, valueStructure: "single" },
  { name: "AUTHORISER", type: "A", length: 8, valueStructure: "single" },
  { name: "CO.CODE", type: "A", length: 4, valueStructure: "single" },
  { name: "CURRENCY", type: "A", length: 3, valueStructure: "single" },
  { name: "LIMIT.AMOUNT", type: "AMT", length: 18, valueStructure: "single" },
  { name: "INTEREST.RATE", type: "RATE", length: 9, valueStructure: "single" },
];

interface MockRecipe {
  seed: number;
  routineRemoved: number;
  routineAdded: number;
  routineChanged: number;
  routineFailures: number;
  versionRemoved: number;
  versionAdded: number;
  versionChanged: number;
  versionFailures: number;
  enquiryRemoved: number;
  enquiryAdded: number;
  enquiryChanged: number;
  enquiryFailures: number;
  tableRemoved: number;
  tableAdded: number;
  tableChanged: number;
  tableFailures: number;
  configRemoved: number;
  configAdded: number;
  configChanged: number;
  configFailures: number;
}

const RECIPES: Record<EnvironmentId, MockRecipe> = {
  development: {
    seed: 20261223,
    routineRemoved: 0,
    routineAdded: 0,
    routineChanged: 0,
    routineFailures: 0,
    versionRemoved: 0,
    versionAdded: 0,
    versionChanged: 0,
    versionFailures: 0,
    enquiryRemoved: 0,
    enquiryAdded: 0,
    enquiryChanged: 0,
    enquiryFailures: 0,
    tableRemoved: 0,
    tableAdded: 0,
    tableChanged: 0,
    tableFailures: 0,
    configRemoved: 0,
    configAdded: 0,
    configChanged: 0,
    configFailures: 0,
  },
  sit: {
    seed: 20261223 + 101,
    routineRemoved: 6,
    routineAdded: 8,
    routineChanged: 40,
    routineFailures: 2,
    versionRemoved: 2,
    versionAdded: 3,
    versionChanged: 10,
    versionFailures: 1,
    enquiryRemoved: 2,
    enquiryAdded: 2,
    enquiryChanged: 8,
    enquiryFailures: 0,
    tableRemoved: 2,
    tableAdded: 3,
    tableChanged: 14,
    tableFailures: 1,
    configRemoved: 4,
    configAdded: 5,
    configChanged: 22,
    configFailures: 2,
  },
  uat: {
    seed: 20261223 + 202,
    routineRemoved: 9,
    routineAdded: 5,
    routineChanged: 28,
    routineFailures: 1,
    versionRemoved: 3,
    versionAdded: 2,
    versionChanged: 7,
    versionFailures: 0,
    enquiryRemoved: 3,
    enquiryAdded: 2,
    enquiryChanged: 6,
    enquiryFailures: 1,
    tableRemoved: 3,
    tableAdded: 2,
    tableChanged: 9,
    tableFailures: 0,
    configRemoved: 3,
    configAdded: 4,
    configChanged: 15,
    configFailures: 1,
  },
};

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

function pad(value: number, length: number): string {
  return String(value).padStart(length, "0");
}

function pickDistinct(rng: RandomSource, count: number, min: number, max: number): Set<number> {
  const picked = new Set<number>();
  const span = Math.max(0, max - min);
  let attempts = 0;
  while (picked.size < count && span > 0 && attempts < count * 50) {
    picked.add(min + Math.floor(rng() * span));
    attempts += 1;
  }
  return picked;
}

function pickDistinctExcluding(
  rng: RandomSource,
  count: number,
  upper: number,
  excluded: ReadonlySet<number>,
): Set<number> {
  const picked = new Set<number>();
  let attempts = 0;
  while (picked.size < count && attempts < count * 100 + 100) {
    const index = Math.floor(rng() * upper);
    if (!excluded.has(index)) {
      picked.add(index);
    }
    attempts += 1;
  }
  return picked;
}

function moduleForIndex(index: number): ModuleName {
  const moduleName = MODULE_NAMES[index % MODULE_NAMES.length];
  if (!moduleName) {
    throw new Error("Module list is empty.");
  }
  return moduleName;
}

function baseRoutineName(index: number, module: ModuleName): string {
  const prefix = MODULE_PREFIX[module];
  const action = ROUTINE_ACTIONS[index % ROUTINE_ACTIONS.length] ?? "PROCESS";
  const object = ROUTINE_OBJECTS[(index * 5 + 3) % ROUTINE_OBJECTS.length] ?? "RECORD";
  return `${prefix}.${action}.${object}.${pad(index, 3)}`;
}

function routineLanguage(index: number): RoutineLanguage {
  return index % 10 === 0 ? "Java" : "InfoBasic";
}

function renderJavaClass(name: string): string {
  const className = name
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join("");
  return className === "" ? "GeneratedComponent" : `T24${className}`;
}

function buildRoutineSource(
  name: string,
  module: ModuleName,
  language: RoutineLanguage,
  seedIndex: number,
  marker: string | null,
): RoutineSource {
  const markerText = marker ?? "";
  if (language === "Java") {
    const className = renderJavaClass(name);
    const lines = [
      "package com.temenos.t24.demo;",
      "",
      `/** Invented demo Java extension for ${module}. */`,
      `public class ${className} {`,
      `    private static final String COMPONENT = "${name}";`,
      `    private static final String MODULE = "${module}";`,
      `    private static final int VERSION = ${marker ? 2 : 1};`,
      marker ? `    private static final String VARIANT = "${markerText}";` : null,
      "",
      "    public String describe() {",
      `        return COMPONENT + " (" + MODULE + ")"${marker ? ` + " [${markerText}]"` : ""};`,
      "    }",
      "",
      "    public boolean isEnabled(String value) {",
      `        return value != null && !value.isEmpty()${marker ? ` && VERSION > 0` : ""};`,
      "    }",
      "}",
    ].filter((line): line is string => line !== null);
    return { name, module, language, source: lines.join("\n") };
  }

  const prefix = MODULE_PREFIX[module];
  const valueA = `VALUE.${pad(seedIndex % 1000, 3)}${marker ? `.${markerText}` : ""}`;
  const valueB = `DEFAULT.${pad((seedIndex * 7) % 1000, 3)}${marker ? `.${markerText}` : ""}`;
  const count = String((seedIndex % 90) + 10 + (marker ? 5 : 0));
  const lines = [
    `SUBROUTINE ${name}`,
    "*-----------------------------------------------------------------------------",
    `* ${module} component (invented demo source).`,
    "*-----------------------------------------------------------------------------",
    "    $INSERT I_COMMON",
    "    $INSERT I_EQUATE",
    `    $INSERT I_F.${prefix}.PARAMETER`,
    "",
    "    GOSUB INITIALISE",
    "    GOSUB PROCESS",
    "RETURN",
    "",
    "INITIALISE:",
    `    VAR.NAME = '${valueA}'`,
    `    VAR.COUNT = '${count}'`,
    "RETURN",
    "",
    "PROCESS:",
    "    IF VAR.NAME EQ '' THEN",
    `        VAR.NAME = '${valueB}'`,
    "    END",
    `    VAR.RESULT = VAR.NAME : '-' : VAR.COUNT${marker ? ` : '-${markerText}'` : ""}`,
    "RETURN",
    "END",
  ];
  return { name, module, language, source: lines.join("\n") };
}

function buildVersionRecord(
  name: string,
  module: ModuleName,
  seedIndex: number,
  marker: string | null,
): DefinitionRecord {
  const prefix = MODULE_PREFIX[module];
  const n = pad(seedIndex % 1000, 3);
  const markerText = marker ?? "";
  return {
    kind: "VERSION",
    name,
    module,
    fields: {
      DESCRIPTION: [[`${module} VERSION ${name}${marker ? ` [${markerText}]` : ""}`]],
      "INPUT.ROUTINE": [[`${prefix}.INPUT.${n}`]],
      "SCREEN.FIELDS": [
        [`FIELD.A.${n}`, `FIELD.B.${n}${marker ? `.${markerText}` : ""}`],
        [`FIELD.C.${n}`],
        [`FIELD.D.${n}${marker ? `.${markerText}` : ""}`],
      ],
      "OVERRIDE.FIELDS": [[`OVERRIDE.${n}.A`], [`OVERRIDE.${n}.B`]],
    },
  };
}

function buildEnquiryRecord(
  name: string,
  module: ModuleName,
  seedIndex: number,
  marker: string | null,
): DefinitionRecord {
  const prefix = MODULE_PREFIX[module];
  const n = pad(seedIndex % 1000, 3);
  const markerText = marker ?? "";
  return {
    kind: "ENQUIRY",
    name,
    module,
    fields: {
      DESCRIPTION: [[`${module} ENQUIRY ${name}${marker ? ` [${markerText}]` : ""}`]],
      "SELECTION.FIELDS": [
        [`SEL.A.${n}`],
        [`SEL.B.${n}`, `SEL.C.${n}${marker ? `.${markerText}` : ""}`],
      ],
      "DISPLAY.FIELDS": [
        [`DISP.${n}.A`],
        [`DISP.${n}.B`],
        [`DISP.${n}.C${marker ? `.${markerText}` : ""}`],
      ],
      "ENQUIRY.ROUTINE": [[`${prefix}.ENQ.${n}`]],
    },
  };
}

function buildTableStructure(
  name: string,
  module: ModuleName,
  seedIndex: number,
  marker: string | null,
): TableStructure {
  const start = seedIndex % NORMAL_TABLE_FIELDS.length;
  const normalCount = 5 + (seedIndex % 3);
  const fields: TableField[] = [];
  for (let offset = 0; offset < normalCount; offset += 1) {
    const field = NORMAL_TABLE_FIELDS[(start + offset) % NORMAL_TABLE_FIELDS.length];
    if (field) {
      fields.push({ ...field });
    }
  }
  fields.push({ name: "PRODUCT.LIST", type: "A", length: 35, valueStructure: "multi" });
  fields.push({ name: "CONTACT.DETAILS", type: "A", length: 35, valueStructure: "sub" });

  if (marker) {
    fields.splice(2, 1);
    fields.push({ name: `ENV.${marker}.FLAG`, type: "A", length: 1, valueStructure: "single" });
    const first = fields[0];
    if (first) {
      first.type = first.type === "A" ? "N" : "A";
      first.length += 5;
      first.valueStructure = first.valueStructure === "single" ? "multi" : "single";
    }
    const multi = fields.find((field) => field.name === "PRODUCT.LIST");
    if (multi) {
      multi.valueStructure = "single";
      multi.length += 10;
    }
  }

  return { name, module, fields };
}

function buildConfigRecord(
  id: string,
  module: ModuleName,
  seedIndex: number,
  marker: string | null,
): ConfigRecord {
  const prefix = MODULE_PREFIX[module];
  const n = pad(seedIndex % 1000, 3);
  const markerText = marker ?? "";
  return {
    id,
    module,
    fields: {
      DESCRIPTION: [[`${module} configuration ${n}${marker ? ` [${markerText}]` : ""}`]],
      STATUS: [[seedIndex % 4 === 0 ? "DISABLED" : "ENABLED"]],
      PARAMETERS: [[`P${n}.1`], [`P${n}.2${marker ? `.${markerText}` : ""}`], [`P${n}.3`]],
      "ALLOWED.PRODUCTS": [
        [`${prefix}.PRODUCT.A`, `${prefix}.PRODUCT.B${marker ? `.${markerText}` : ""}`],
        [`${prefix}.PRODUCT.C`],
      ],
      THRESHOLDS: [
        [String((seedIndex % 40) + 1)],
        [String((seedIndex % 15) + 1), String((seedIndex % 7) + 1 + (marker ? 3 : 0))],
      ],
    },
  };
}

function buildBaseDefinitions(
  kind: "VERSION" | "ENQUIRY",
  count: number,
  envKey: string,
  removed: ReadonlySet<number>,
  changed: ReadonlySet<number>,
  added: number,
  marker: string,
): Map<string, DefinitionRecord> {
  const map = new Map<string, DefinitionRecord>();
  for (let index = 0; index < count; index += 1) {
    if (removed.has(index)) {
      continue;
    }
    const moduleName = moduleForIndex(index);
    const prefix = MODULE_PREFIX[moduleName];
    const screen = SCREENS[index % SCREENS.length] ?? "MAIN";
    const name =
      kind === "VERSION"
        ? `${prefix}.${screen},INPUT.${pad(index, 3)}`
        : `${prefix}.${screen}.ENQ.${pad(index, 3)}`;
    const record =
      kind === "VERSION"
        ? buildVersionRecord(name, moduleName, index, changed.has(index) ? marker : null)
        : buildEnquiryRecord(name, moduleName, index, changed.has(index) ? marker : null);
    map.set(name, record);
  }

  const suffix = kind === "VERSION" ? ",INPUT" : ".ENQ";
  for (let extra = 0; extra < added; extra += 1) {
    const index = count + 100 + extra;
    const moduleName = moduleForIndex(extra + 1);
    const prefix = MODULE_PREFIX[moduleName];
    const tail = envKey.toUpperCase();
    const name = `${prefix}.EXT${tail}.${pad(extra + 1, 2)}${suffix}`;
    const record =
      kind === "VERSION"
        ? buildVersionRecord(name, moduleName, index, null)
        : buildEnquiryRecord(name, moduleName, index, null);
    map.set(name, record);
  }

  return map;
}

export function buildMockData(envId: EnvironmentId): MockData {
  const recipe = RECIPES[envId];
  const rng = createRandom(recipe.seed);
  const envKey = envId;
  const marker = envId.toUpperCase();

  const routines = new Map<string, RoutineSource>();
  const routineRemoved = pickDistinct(rng, recipe.routineRemoved, 20, MOCK_ROUTINE_COUNT);
  const routineChanged = pickDistinctExcluding(
    rng,
    recipe.routineChanged,
    MOCK_ROUTINE_COUNT,
    routineRemoved,
  );

  for (let index = 0; index < MOCK_ROUTINE_COUNT; index += 1) {
    if (routineRemoved.has(index)) {
      continue;
    }
    const moduleName = moduleForIndex(index);
    const name = baseRoutineName(index, moduleName);
    const language = routineLanguage(index);
    routines.set(
      name,
      buildRoutineSource(
        name,
        moduleName,
        language,
        index,
        routineChanged.has(index) ? marker : null,
      ),
    );
  }
  for (let extra = 0; extra < recipe.routineAdded; extra += 1) {
    const index = 2000 + extra;
    const moduleName = moduleForIndex(extra);
    const prefix = MODULE_PREFIX[moduleName];
    const name = `${prefix}.EXT.${envKey.toUpperCase()}.${pad(extra + 1, 2)}`;
    routines.set(name, buildRoutineSource(name, moduleName, routineLanguage(index), index, null));
  }

  const versionRemoved = pickDistinct(rng, recipe.versionRemoved, 12, MOCK_VERSION_COUNT);
  const versionChanged = pickDistinctExcluding(
    rng,
    recipe.versionChanged,
    MOCK_VERSION_COUNT,
    versionRemoved,
  );
  const versions = buildBaseDefinitions(
    "VERSION",
    MOCK_VERSION_COUNT,
    envKey,
    versionRemoved,
    versionChanged,
    recipe.versionAdded,
    marker,
  );

  const enquiryRemoved = pickDistinct(rng, recipe.enquiryRemoved, 12, MOCK_ENQUIRY_COUNT);
  const enquiryChanged = pickDistinctExcluding(
    rng,
    recipe.enquiryChanged,
    MOCK_ENQUIRY_COUNT,
    enquiryRemoved,
  );
  const enquiries = buildBaseDefinitions(
    "ENQUIRY",
    MOCK_ENQUIRY_COUNT,
    envKey,
    enquiryRemoved,
    enquiryChanged,
    recipe.enquiryAdded,
    marker,
  );

  const tables = new Map<string, TableStructure>();
  const tableRemoved = pickDistinct(rng, recipe.tableRemoved, 16, MOCK_TABLE_COUNT);
  const tableChanged = pickDistinctExcluding(
    rng,
    recipe.tableChanged,
    MOCK_TABLE_COUNT,
    tableRemoved,
  );
  for (let index = 0; index < MOCK_TABLE_COUNT; index += 1) {
    if (tableRemoved.has(index)) {
      continue;
    }
    const moduleName = moduleForIndex(index);
    const entity = TABLE_ENTITIES[Math.floor(index / MODULE_NAMES.length)] ?? "PARAMETER";
    const prefix = MODULE_PREFIX[moduleName];
    const name = `F.${prefix}.${entity}`;
    tables.set(
      name,
      buildTableStructure(name, moduleName, index, tableChanged.has(index) ? marker : null),
    );
  }
  for (let extra = 0; extra < recipe.tableAdded; extra += 1) {
    const index = 200 + extra;
    const moduleName = moduleForIndex(extra + 2);
    const prefix = MODULE_PREFIX[moduleName];
    const name = `F.${prefix}.EXT${envKey.toUpperCase()}${pad(extra + 1, 2)}`;
    tables.set(name, buildTableStructure(name, moduleName, index, null));
  }

  const configRecords = new Map<string, ConfigRecord>();
  const configRemoved = pickDistinct(rng, recipe.configRemoved, 16, MOCK_CONFIG_RECORD_COUNT);
  const configChanged = pickDistinctExcluding(
    rng,
    recipe.configChanged,
    MOCK_CONFIG_RECORD_COUNT,
    configRemoved,
  );
  for (let index = 0; index < MOCK_CONFIG_RECORD_COUNT; index += 1) {
    if (configRemoved.has(index)) {
      continue;
    }
    const moduleName = moduleForIndex(index);
    const prefix = MODULE_PREFIX[moduleName];
    const id = `${prefix}.CONFIG.${pad(index, 3)}`;
    configRecords.set(
      id,
      buildConfigRecord(id, moduleName, index, configChanged.has(index) ? marker : null),
    );
  }
  for (let extra = 0; extra < recipe.configAdded; extra += 1) {
    const index = 300 + extra;
    const moduleName = moduleForIndex(extra + 3);
    const prefix = MODULE_PREFIX[moduleName];
    const id = `${prefix}.EXT${envKey.toUpperCase()}.CONFIG.${pad(extra + 1, 2)}`;
    configRecords.set(id, buildConfigRecord(id, moduleName, index, null));
  }

  const { records: migrationRecords, failures: migrationFailures } = buildMockMigrationData(envId);

  const failures: MockFailureSets = {
    routines: new Set(),
    versions: new Set(),
    enquiries: new Set(),
    tables: new Set(),
    configRecords: new Set(),
    migrationRecords: new Set(migrationFailures),
  };

  const routineNames = [...routines.keys()];
  for (let index = 0; index < recipe.routineFailures; index += 1) {
    const name = routineNames[index];
    if (name) {
      failures.routines.add(name);
    }
  }

  const versionNames = [...versions.keys()];
  for (let index = 0; index < recipe.versionFailures; index += 1) {
    const name = versionNames[index];
    if (name) {
      failures.versions.add(name);
    }
  }

  const enquiryNames = [...enquiries.keys()];
  for (let index = 0; index < recipe.enquiryFailures; index += 1) {
    const name = enquiryNames[index];
    if (name) {
      failures.enquiries.add(name);
    }
  }

  const tableNames = [...tables.keys()];
  for (let index = 0; index < recipe.tableFailures; index += 1) {
    const name = tableNames[index];
    if (name) {
      failures.tables.add(name);
    }
  }

  const configIds = [...configRecords.keys()];
  for (let index = 0; index < recipe.configFailures; index += 1) {
    const id = configIds[index];
    if (id) {
      failures.configRecords.add(id);
    }
  }

  return { routines, versions, enquiries, tables, configRecords, migrationRecords, failures };
}
