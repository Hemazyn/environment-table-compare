import type { CheckCategory, EnvironmentId, ModuleName } from "@/lib/types";
import type { MigrationRecord } from "./types";

export interface MockMigrationData {
  records: Map<string, MigrationRecord>;
  failures: Set<string>;
}

type Fields = Record<string, string[][]>;

function one(value: string): string[][] {
  return [[value]];
}

/**
 * Builds the invented T24 migration records for one environment. Values that
 * normally change per environment (endpoints, paths, queues, agent counts and
 * service states) use the environment key. A few records in SIT and UAT keep
 * development values or differ on purpose, so the migration checks have
 * findings to show.
 */
export function buildMockMigrationData(envId: EnvironmentId): MockMigrationData {
  const token = envId === "development" ? "dev" : envId;
  const upper = token.toUpperCase();
  const endpoint = (service: string) => `https://${token}.t24.example.test/${service}`;
  const filePath = (folder: string) => `/t24/${token}/${folder}`;
  const queue = (name: string) => `T24.${upper}.${name}`;
  const marker = envId === "development" ? null : envId.toUpperCase();
  const changed = (value: string, suffix = "") =>
    marker ? `${value} [${marker}${suffix}]` : value;

  const records = new Map<string, MigrationRecord>();
  const add = (
    id: string,
    recordType: string,
    category: CheckCategory,
    moduleName: ModuleName,
    fields: Fields,
  ) => {
    records.set(id, { id, recordType, category, module: moduleName, fields });
  };

  // Local fields and STANDARD.SELECTION metadata.
  add("LOCAL.REF.TABLE.CUSTOMER.01", "LOCAL.REF.TABLE", "Local fields & metadata", "Customer", {
    APPLICATION: one("CUSTOMER"),
    "FIELD.NAME": one("CUST.LOCAL.REF.01"),
    "SLOT.POSITION": one("1"),
    "DATA.TYPE": one("A"),
    LENGTH: one("35"),
    "STANDARD.SELECTION": one("CUSTOMER"),
    DESCRIPTION: one("Customer local reference field 01"),
  });
  add("LOCAL.REF.TABLE.CUSTOMER.02", "LOCAL.REF.TABLE", "Local fields & metadata", "Customer", {
    APPLICATION: one("CUSTOMER"),
    "FIELD.NAME": one("CUST.LOCAL.REF.02"),
    // SIT reuses slot 1 on purpose. This collides with CUSTOMER.01.
    "SLOT.POSITION": one(envId === "sit" ? "1" : "2"),
    "DATA.TYPE": one("A"),
    LENGTH: one("35"),
    "STANDARD.SELECTION": one("CUSTOMER"),
    DESCRIPTION: one("Customer local reference field 02"),
  });
  add("LOCAL.REF.TABLE.ACCOUNT.01", "LOCAL.REF.TABLE", "Local fields & metadata", "Account", {
    APPLICATION: one("ACCOUNT"),
    "FIELD.NAME": one("ACCT.LOCAL.REF.01"),
    "SLOT.POSITION": one("1"),
    "DATA.TYPE": one("N"),
    LENGTH: one("12"),
    "STANDARD.SELECTION": one("ACCOUNT"),
    DESCRIPTION: one("Account local reference field 01"),
  });
  add(
    "LOCAL.REF.TABLE.FUNDS.TRANSFER.01",
    "LOCAL.REF.TABLE",
    "Local fields & metadata",
    "Funds Transfer",
    {
      APPLICATION: one("FUNDS.TRANSFER"),
      "FIELD.NAME": one("FT.LOCAL.REF.01"),
      "SLOT.POSITION": one("1"),
      "DATA.TYPE": one("A"),
      LENGTH: one("35"),
      "STANDARD.SELECTION": one("FUNDS.TRANSFER"),
      DESCRIPTION: one("Funds transfer local reference field 01"),
    },
  );
  add(
    "LOCAL.REF.TABLE.AA.ARRANGEMENT.01",
    "LOCAL.REF.TABLE",
    "Local fields & metadata",
    "Arrangement Architecture",
    {
      APPLICATION: one("AA.ARRANGEMENT"),
      "FIELD.NAME": one("AA.LOCAL.REF.01"),
      "SLOT.POSITION": one("1"),
      "DATA.TYPE": one("A"),
      LENGTH: one("35"),
      "STANDARD.SELECTION": one("AA.ARRANGEMENT"),
      DESCRIPTION: one("AA local reference field 01"),
    },
  );
  add("LOCAL.TABLE.CUSTOMER.01", "LOCAL.TABLE", "Local fields & metadata", "Customer", {
    "TABLE.NAME": one("CUSTOMER"),
    APPLICATION: one("CUSTOMER"),
    "SLOT.POSITION": one("1"),
    "FIELD.NAME": one("CUST.LOCAL.TABLE.01"),
    DESCRIPTION: one("Customer local table field"),
  });
  add("LOCAL.TABLE.LENDING.01", "LOCAL.TABLE", "Local fields & metadata", "Lending", {
    "TABLE.NAME": one("LD.LOAN"),
    APPLICATION: one("LD.LOAN"),
    "SLOT.POSITION": one(marker === "UAT" ? "2" : "1"),
    "FIELD.NAME": one("LD.LOCAL.TABLE.01"),
    DESCRIPTION: one("Lending local table field"),
  });

  const selection = (
    id: string,
    table: string,
    moduleName: ModuleName,
    fields: string[],
    rebuildStatus: string,
  ) => {
    add(id, "STANDARD.SELECTION", "Local fields & metadata", moduleName, {
      "TABLE.NAME": one(table),
      "LOCAL.REF.FIELDS": fields.map((field) => [field]),
      "INDEX.NAME": [["CUSTOMER.LOCAL.REF", "CUSTOMER.STATUS"]],
      "REBUILD.STATUS": one(rebuildStatus),
      "LAST.REBUILT.RELEASE": one("R26.0"),
      "DATA.DESCRIPTOR": one(`${table}.LOCAL.REF`),
    });
  };
  selection(
    "STANDARD.SELECTION.CUSTOMER",
    "CUSTOMER",
    "Customer",
    ["CUST.LOCAL.REF.01", "CUST.LOCAL.REF.02"],
    envId === "sit" ? "PENDING" : "REBUILT",
  );
  selection("STANDARD.SELECTION.ACCOUNT", "ACCOUNT", "Account", ["ACCT.LOCAL.REF.01"], "REBUILT");
  selection(
    "STANDARD.SELECTION.FUNDS.TRANSFER",
    "FUNDS.TRANSFER",
    "Funds Transfer",
    ["FT.LOCAL.REF.01"],
    envId === "uat" ? "PENDING" : "REBUILT",
  );
  selection(
    "STANDARD.SELECTION.AA.ARRANGEMENT",
    "AA.ARRANGEMENT",
    "Arrangement Architecture",
    ["AA.LOCAL.REF.01"],
    "REBUILT",
  );
  selection("STANDARD.SELECTION.LENDING", "LD.LOAN", "Lending", ["LD.LOCAL.TABLE.01"], "REBUILT");

  // Code and API packaging.
  add("EB.API.CUST.INPUT", "EB.API", "Code packaging", "Customer", {
    "API.NAME": one("CUST.INPUT"),
    "CLASS.NAME": one("com.temenos.t24.demo.CustomerInput"),
    "INPUT.ROUTINE": one("CUST.INPUT.ROUTINE"),
    "OUTPUT.ROUTINE": one("CUST.OUTPUT.ROUTINE"),
    STATUS: one("ACTIVE"),
    RELEASE: one(changed("R26.0")),
  });
  add("EB.API.ACCT.VALIDATE", "EB.API", "Code packaging", "Account", {
    "API.NAME": one("ACCT.VALIDATE"),
    "CLASS.NAME": one("com.temenos.t24.demo.AccountValidate"),
    "INPUT.ROUTINE": one("ACCT.VALIDATE.ROUTINE"),
    "OUTPUT.ROUTINE": one("ACCT.VALIDATE.OUT"),
    STATUS: one("ACTIVE"),
    RELEASE: one("R26.0"),
  });
  add("EB.API.FT.HOOK", "EB.API", "Code packaging", "Funds Transfer", {
    "API.NAME": one("FT.HOOK"),
    "CLASS.NAME": one("com.temenos.t24.demo.FundsTransferHook"),
    "INPUT.ROUTINE": one("FT.HOOK.INPUT"),
    "OUTPUT.ROUTINE": one("FT.HOOK.OUTPUT"),
    STATUS: one("ACTIVE"),
    RELEASE: one("R26.0"),
  });
  add("EB.API.AA.CALC", "EB.API", "Code packaging", "Arrangement Architecture", {
    "API.NAME": one("AA.CALC"),
    "CLASS.NAME": one("com.temenos.t24.demo.AaCalc"),
    "INPUT.ROUTINE": one("AA.CALC.INPUT"),
    "OUTPUT.ROUTINE": one("AA.CALC.OUTPUT"),
    STATUS: one("ACTIVE"),
    RELEASE: one("R26.0"),
  });
  add("EB.API.LD.CHECK", "EB.API", "Code packaging", "Lending", {
    "API.NAME": one("LD.CHECK"),
    "CLASS.NAME": one("com.temenos.t24.demo.LendingCheck"),
    "INPUT.ROUTINE": one("LD.CHECK.INPUT"),
    "OUTPUT.ROUTINE": one("LD.CHECK.OUTPUT"),
    STATUS: one("ACTIVE"),
    RELEASE: one("R26.0"),
  });

  add("PGM.FILE.CUSTOMER", "PGM.FILE", "Code packaging", "Customer", {
    "FILE.NAME": one("CUSTOMER"),
    DESCRIPTION: one(changed("Customer master file")),
    TYPE: one("F"),
    RELEASE: one("R26.0"),
  });
  add("PGM.FILE.ACCOUNT", "PGM.FILE", "Code packaging", "Account", {
    "FILE.NAME": one("ACCOUNT"),
    DESCRIPTION: one("Account master file"),
    TYPE: one("F"),
    RELEASE: one("R26.0"),
  });
  add("PGM.FILE.FT", "PGM.FILE", "Code packaging", "Funds Transfer", {
    "FILE.NAME": one("FUNDS.TRANSFER"),
    DESCRIPTION: one("Funds transfer file"),
    TYPE: one("F"),
    RELEASE: one("R26.0"),
  });
  add("FILE.CONTROL.CUSTOMER", "FILE.CONTROL", "Code packaging", "Customer", {
    "FILE.NAME": one("CUSTOMER"),
    RELEASE: one("R26.0"),
    "FIELD.COUNT": one("48"),
    "AUDIT.FIELDS": [
      ["INPUTTER", "AUTHORISER"],
      ["DATE.TIME", "CO.CODE"],
    ],
  });
  add("FILE.CONTROL.FUNDS.TRANSFER", "FILE.CONTROL", "Code packaging", "Funds Transfer", {
    "FILE.NAME": one("FUNDS.TRANSFER"),
    RELEASE: one("R26.0"),
    "FIELD.COUNT": one("62"),
    "AUDIT.FIELDS": [
      ["INPUTTER", "AUTHORISER"],
      ["DATE.TIME", "CO.CODE"],
    ],
  });
  add("VERSION.CONTROL.CUSTOMER", "VERSION.CONTROL", "Code packaging", "Customer", {
    "VERSION.NAME": one("CUSTOMER,INPUT"),
    RELEASE: one(changed("R26.0")),
    STATUS: one("ACTIVE"),
    "EB.API": one("CUST.INPUT"),
  });
  add("VERSION.CONTROL.ACCOUNT", "VERSION.CONTROL", "Code packaging", "Account", {
    "VERSION.NAME": one("ACCOUNT,INPUT"),
    RELEASE: one("R26.0"),
    STATUS: one("ACTIVE"),
    "EB.API": one("ACCT.VALIDATE"),
  });
  add("VERSION.CONTROL.FUNDS.TRANSFER", "VERSION.CONTROL", "Code packaging", "Funds Transfer", {
    "VERSION.NAME": one("FUNDS.TRANSFER,INPUT"),
    RELEASE: one("R26.0"),
    STATUS: one("ACTIVE"),
    "EB.API": one("FT.HOOK"),
  });

  // Multi-company setup.
  add("COMPANY.BNK", "COMPANY", "Code packaging", "Other", {
    "COMPANY.MNEMONIC": one("BNK"),
    DESCRIPTION: one("Demo Bank"),
    "INTERCO.CODE": one("BNK"),
    STATUS: one("ACTIVE"),
  });
  add("COMPANY.EU1", "COMPANY", "Code packaging", "Other", {
    "COMPANY.MNEMONIC": one("EU1"),
    DESCRIPTION: one("Demo Bank Europe"),
    "INTERCO.CODE": one("EU1"),
    STATUS: one("ACTIVE"),
  });
  add("INTERCO.PARAMETER.BNK", "INTERCO.PARAMETER", "Code packaging", "Other", {
    COMPANY: one("BNK"),
    "PARENT.COMPANY": one("BNK"),
    "SHARED.COMPONENTS": [
      ["CURRENCY", "COUNTRY"],
      ["CATEGORY", "TRANSACTION"],
    ],
    "AUTO.SHARE": one("YES"),
  });

  // Automation: services, workloads and batch jobs.
  const ofsControl = envId === "development" ? "AUTO" : envId === "sit" ? "STOP" : "AUTO";
  const batchControl = envId === "development" ? "AUTO" : envId === "uat" ? "STOP" : "AUTO";
  add("TSA.SERVICE.OFS.PROCESS", "TSA.SERVICE", "Batch & services", "Other", {
    "SERVICE.NAME": one("OFS.PROCESS"),
    "SERVICE.CONTROL": one(ofsControl),
    "RUNNING.PORT": one("8080"),
    QUEUE: one(queue("OFS")),
    "ENDPOINT.URL": one(endpoint("ofs")),
    "FILE.PATH": one(filePath("ofs")),
    "PROCESS.ID": one("OFS.PROCESSOR"),
  });
  add("TSA.SERVICE.BATCH.MANAGER", "TSA.SERVICE", "Batch & services", "Close of Business", {
    "SERVICE.NAME": one("BATCH.MANAGER"),
    "SERVICE.CONTROL": one(batchControl),
    "RUNNING.PORT": one("8081"),
    QUEUE: one(queue("BATCH")),
    "ENDPOINT.URL": one(endpoint("batch")),
    "FILE.PATH": one(filePath("batch")),
    "PROCESS.ID": one("COB.MANAGER"),
  });
  add("TSA.SERVICE.IRIS.API", "TSA.SERVICE", "Batch & services", "Other", {
    "SERVICE.NAME": one("IRIS.API"),
    "SERVICE.CONTROL": one("AUTO"),
    "RUNNING.PORT": one("8082"),
    QUEUE: one(queue("IRIS")),
    "ENDPOINT.URL": one(endpoint("iris")),
    "FILE.PATH": one(filePath("iris")),
    "PROCESS.ID": one("IRIS.SERVER"),
  });

  const agents = envId === "development" ? "2" : envId === "sit" ? "8" : "16";
  const threads = envId === "development" ? "1" : envId === "sit" ? "2" : "4";
  const maxAgents = envId === "development" ? "4" : envId === "sit" ? "16" : "32";
  add("TSA.WORKLOAD.PROFILE.DEFAULT", "TSA.WORKLOAD.PROFILE", "Batch & services", "Other", {
    "PROFILE.NAME": one("DEFAULT"),
    "AGENT.COUNT": one(agents),
    "THREAD.COUNT": one(threads),
    "MAX.AGENTS": one(maxAgents),
    "IDLE.TIMEOUT": one("300"),
  });
  add(
    "TSA.WORKLOAD.PROFILE.BATCH",
    "TSA.WORKLOAD.PROFILE",
    "Batch & services",
    "Close of Business",
    {
      "PROFILE.NAME": one("BATCH"),
      "AGENT.COUNT": one(envId === "development" ? "1" : envId === "sit" ? "4" : "8"),
      "THREAD.COUNT": one(threads),
      "MAX.AGENTS": one(maxAgents),
      "IDLE.TIMEOUT": one("600"),
    },
  );
  add("TSA.WORKLOAD.PROFILE.IRIS", "TSA.WORKLOAD.PROFILE", "Batch & services", "Other", {
    "PROFILE.NAME": one("IRIS"),
    "AGENT.COUNT": one(agents),
    "THREAD.COUNT": one(threads),
    "MAX.AGENTS": one(maxAgents),
    "IDLE.TIMEOUT": one("300"),
  });

  add("BATCH.COB.DAILY", "BATCH", "Batch & services", "Close of Business", {
    "JOB.NAME": one("COB.DAILY"),
    FREQUENCY: one("D"),
    PREDECESSOR: one("BATCH.START"),
    SUCCESSOR: one("BATCH.END"),
    "VERIFICATION.ROUTINE": one("COB.VERIFY"),
    "RUN.DATE": one("TODAY"),
  });
  add("BATCH.MONTHLY.REPORT", "BATCH", "Batch & services", "Close of Business", {
    "JOB.NAME": one("MONTHLY.REPORT"),
    FREQUENCY: one("M"),
    PREDECESSOR: one("COB.DAILY"),
    SUCCESSOR: one("REPORT.END"),
    "VERIFICATION.ROUTINE": one("REPORT.VERIFY"),
    "RUN.DATE": one("MONTH.END"),
  });
  add("BATCH.INTEREST.ACCRUAL", "BATCH", "Batch & services", "Lending", {
    "JOB.NAME": one("INTEREST.ACCRUAL"),
    FREQUENCY: one("D"),
    PREDECESSOR: one(envId === "uat" ? "BATCH.EOD.WAIT" : "BATCH.START"),
    SUCCESSOR: one("INTEREST.POST"),
    "VERIFICATION.ROUTINE": one("LD.ACCRUAL.VERIFY"),
    "RUN.DATE": one("TODAY"),
  });
  add("BATCH.FT.SETTLEMENT", "BATCH", "Batch & services", "Funds Transfer", {
    "JOB.NAME": one("FT.SETTLEMENT"),
    FREQUENCY: one("D"),
    PREDECESSOR: one("BATCH.START"),
    SUCCESSOR: one("FT.REPORT"),
    "VERIFICATION.ROUTINE": one("FT.SETTLE.VERIFY"),
    "RUN.DATE": one("TODAY"),
  });
  add("BATCH.STANDING.ORDER", "BATCH", "Batch & services", "Standing Orders", {
    "JOB.NAME": one("STANDING.ORDER"),
    FREQUENCY: one(marker ? "W" : "D"),
    PREDECESSOR: one("BATCH.START"),
    SUCCESSOR: one("STANDING.ORDER.REPORT"),
    "VERIFICATION.ROUTINE": one("SO.VERIFY"),
    "RUN.DATE": one("TODAY"),
  });

  // Integration endpoints and queues.
  add("OFS.SOURCE.IRIS.IN", "OFS.SOURCE", "Environment parameters", "Other", {
    "SOURCE.NAME": one("IRIS.IN"),
    "OFS.QUEUE": one(queue("OFS.IN")),
    "ENDPOINT.URL": one(endpoint("ofs-in")),
    "FILE.PATH": one(filePath("incoming")),
    "RESPONSE.MAPPING": [["FIELD.A", "FIELD.B"], ["FIELD.C"]],
    "CREDENTIAL.REF": one(`CRED.${upper}.OFS`),
  });
  add("OFS.SOURCE.OUTBOUND", "OFS.SOURCE", "Environment parameters", "Other", {
    "SOURCE.NAME": one("OUTBOUND"),
    "OFS.QUEUE": one(queue("OFS.OUT")),
    // SIT and UAT keep the development endpoint on purpose.
    "ENDPOINT.URL": one(
      envId === "development" ? endpoint("ofs-out") : "https://dev.t24.example.test/ofs-out",
    ),
    "FILE.PATH": one(filePath("outgoing")),
    "RESPONSE.MAPPING": [["FIELD.A"], ["FIELD.B", "FIELD.C"]],
    "CREDENTIAL.REF": one(`CRED.${upper}.OUT`),
  });
  add("OFS.SOURCE.BATCH", "OFS.SOURCE", "Environment parameters", "Other", {
    "SOURCE.NAME": one("BATCH"),
    "OFS.QUEUE": one(queue("OFS.BATCH")),
    "ENDPOINT.URL": one(endpoint("ofs-batch")),
    // SIT and UAT keep the development directory on purpose.
    "FILE.PATH": one(envId === "development" ? filePath("incoming") : "/t24/dev/incoming"),
    "RESPONSE.MAPPING": [["FIELD.A"], ["FIELD.B"]],
    "CREDENTIAL.REF": one(`CRED.${upper}.BATCH`),
  });
  add("IRIS.METADATA.API", "IRIS.METADATA", "Environment parameters", "Other", {
    IRIS: one("API"),
    "QUEUE.NAME": one(queue("IRIS.API")),
    "ENDPOINT.URL": one(endpoint("iris-api")),
    "CREDENTIAL.REF": one(`CRED.${upper}.IRIS.API`),
    "TIMEOUT.SECONDS": one("30"),
  });
  add("IRIS.METADATA.REPORT", "IRIS.METADATA", "Environment parameters", "Other", {
    IRIS: one("REPORT"),
    "QUEUE.NAME": one(queue("IRIS.REPORT")),
    // SIT and UAT keep the development endpoint on purpose.
    "ENDPOINT.URL": one(
      envId === "development"
        ? endpoint("iris-report")
        : "https://dev.t24.example.test/iris-report",
    ),
    "CREDENTIAL.REF": one(`CRED.${upper}.IRIS.REPORT`),
    "TIMEOUT.SECONDS": one("60"),
  });

  // Reference data.
  add("CURRENCY.USD", "CURRENCY", "Reference & security data", "Other", {
    CODE: one("USD"),
    DESCRIPTION: one("US Dollar"),
    DECIMALS: one("2"),
    STATUS: one("ACTIVE"),
  });
  add("CURRENCY.EUR", "CURRENCY", "Reference & security data", "Other", {
    CODE: one("EUR"),
    DESCRIPTION: one(changed("Euro")),
    DECIMALS: one("2"),
    STATUS: one("ACTIVE"),
  });
  add("CURRENCY.JPY", "CURRENCY", "Reference & security data", "Other", {
    CODE: one("JPY"),
    DESCRIPTION: one(envId === "uat" ? "Japanese Yen [UAT]" : "Japanese Yen"),
    DECIMALS: one("0"),
    STATUS: one("ACTIVE"),
  });
  add("COUNTRY.US", "COUNTRY", "Reference & security data", "Other", {
    CODE: one("US"),
    DESCRIPTION: one("United States"),
  });
  add("COUNTRY.GB", "COUNTRY", "Reference & security data", "Other", {
    CODE: one("GB"),
    DESCRIPTION: one(envId === "uat" ? "United Kingdom [UAT]" : "United Kingdom"),
  });
  add("CATEGORY.1001", "CATEGORY", "Reference & security data", "Customer", {
    CODE: one("1001"),
    DESCRIPTION: one("Retail Customer"),
  });
  add("CATEGORY.2001", "CATEGORY", "Reference & security data", "Account", {
    CODE: one("2001"),
    DESCRIPTION: one(changed("Current Account")),
  });
  add("TRANSACTION.DEP", "TRANSACTION", "Reference & security data", "Account", {
    CODE: one("DEP"),
    DESCRIPTION: one("Cash Deposit"),
    TYPE: one("CR"),
  });
  add("TRANSACTION.WDR", "TRANSACTION", "Reference & security data", "Account", {
    CODE: one("WDR"),
    DESCRIPTION: one(envId === "uat" ? "Cash Withdrawal [UAT]" : "Cash Withdrawal"),
    TYPE: one("DR"),
  });
  add(
    "FT.TXN.TYPE.CONDITION.101",
    "FT.TXN.TYPE.CONDITION",
    "Reference & security data",
    "Funds Transfer",
    {
      CODE: one("101"),
      DESCRIPTION: one("Standard Transfer"),
      "CHARGE.CODE": one("FT.CHARGE"),
      "COMMISSION.CODE": one("FT.COMM"),
    },
  );
  add(
    "FT.TXN.TYPE.CONDITION.102",
    "FT.TXN.TYPE.CONDITION",
    "Reference & security data",
    "Funds Transfer",
    {
      CODE: one("102"),
      DESCRIPTION: one(changed("Urgent Transfer")),
      "CHARGE.CODE": one("FT.URGENT.CHARGE"),
      "COMMISSION.CODE": one("FT.URGENT.COMM"),
    },
  );

  // User and security profiles.
  add("USER.BNK.ADMIN", "USER", "Reference & security data", "Other", {
    "USER.NAME": one("BNK.ADMIN"),
    PROFILE: one("SYSTEM.ADMIN"),
    STATUS: one("ENABLED"),
    COMPANY: one("BNK"),
    "SIGN-ON.LIMIT": one("10"),
  });
  add("USER.TESTUSER", "USER", "Reference & security data", "Other", {
    "USER.NAME": one("TESTUSER"),
    // SIT and UAT test users hold elevated privileges on purpose.
    PROFILE: one(marker ? "SYSTEM.ADMIN" : "TEST.PROFILE"),
    STATUS: one("ENABLED"),
    COMPANY: one("BNK"),
    "SIGN-ON.LIMIT": one(marker ? "20" : "5"),
  });
  add("USER.SMS.GROUP.RETAIL", "USER.SMS.GROUP", "Reference & security data", "Customer", {
    "GROUP.NAME": one("RETAIL"),
    USERS: [["USER.BNK.TELLER", "USER.BNK.OFFICER"], [changed("USER.BNK.SUPERVISOR")]],
    LIMIT: one("1000"),
    "GROUP.STATUS": one("ACTIVE"),
  });
  add(
    "OVERRIDE.CLASS.DETAILS.CUST",
    "OVERRIDE.CLASS.DETAILS",
    "Reference & security data",
    "Customer",
    {
      "CLASS.NAME": one("CUSTOMER.CLASS"),
      "FIELD.NAME": one("LIMIT"),
      "OVERRIDE.TYPE": one(envId === "uat" ? "MANAGER.APPROVAL" : "SUPERVISOR.APPROVAL"),
      LIMIT: one("500"),
    },
  );
  add(
    "OVERRIDE.CLASS.DETAILS.FT",
    "OVERRIDE.CLASS.DETAILS",
    "Reference & security data",
    "Funds Transfer",
    {
      "CLASS.NAME": one("FUNDS.TRANSFER.CLASS"),
      "FIELD.NAME": one("DEBIT.AMOUNT"),
      "OVERRIDE.TYPE": one(envId === "sit" ? "MANAGER.APPROVAL" : "SUPERVISOR.APPROVAL"),
      LIMIT: one("10000"),
    },
  );

  // Records that exist only in one higher environment.
  if (envId === "sit") {
    add("PGM.FILE.EXT.SIT", "PGM.FILE", "Code packaging", "Other", {
      "FILE.NAME": one("EXT.SIT"),
      DESCRIPTION: one("SIT-only package record"),
      TYPE: one("F"),
      RELEASE: one("R26.0"),
    });
  }
  if (envId === "uat") {
    add("CURRENCY.GEL", "CURRENCY", "Reference & security data", "Other", {
      CODE: one("GEL"),
      DESCRIPTION: one("UAT-only currency"),
      DECIMALS: one("2"),
      STATUS: one("ACTIVE"),
    });
  }

  // Missing records in target environments.
  const removedByEnv: Record<EnvironmentId, string[]> = {
    development: [],
    sit: ["EB.API.ACCT.VALIDATE", "PGM.FILE.FT"],
    uat: ["EB.API.AA.CALC", "FILE.CONTROL.FUNDS.TRANSFER", "VERSION.CONTROL.FUNDS.TRANSFER"],
  };
  for (const id of removedByEnv[envId]) {
    records.delete(id);
  }

  const failures = new Set<string>();
  if (envId === "sit") {
    failures.add("OFS.SOURCE.IRIS.IN");
  }
  if (envId === "uat") {
    failures.add("TSA.WORKLOAD.PROFILE.BATCH");
  }

  return { records, failures };
}
