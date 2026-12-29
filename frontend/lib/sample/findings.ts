// SAMPLE DATA, taken word for word from the Stitch design. Only the Findings screen
// at /cases/sample/findings uses it. Delete this file when the screen reads the API.

export const sampleCase = {
  name: "Sharma Traders",
  requested: "₹40,00,000",
  facility: "Working Capital Term Loan",
  number: "CD-2026-0842",
};

export const verdict = {
  heading: "CREDIT OFFICER VERDICT",
  result: "REFER" as const,
  note: "3 POLICY FLAGS",
  reasonsTitle: "Three reasons for referral",
};

export const flags = [
  {
    id: "f1",
    title: "Undisclosed ₹42,500 monthly debit",
    detail: "Recurring on the 5th of all 12 months (₹5,10,000/yr) to S.K. Finvest.",
    rule: "Policy §4.1 · All recurring NACH obligations must appear in the debt schedule.",
    question:
      "Provide the S.K. Finvest sanction letter and reason for omitting this ₹42,500/mo debit.",
    evidence: ["r05mar", "r05feb", "r05jan"],
  },
  {
    id: "f2",
    title: "Adjusted DSCR falls to 1.08x",
    detail:
      "Below the 1.25x policy floor once the hidden debit and credit adjustments are included.",
    rule: "Policy §4.2 · Minimum adjusted DSCR ≥ 1.25x for Working Capital Term Loans.",
    question:
      "Confirm if S.K. Finvest matures within 6 months or if tenure can be extended to restore 1.25x.",
    evidence: ["r05mar", "r05feb", "r05jan"],
  },
  {
    id: "f3",
    title: "28.6% non-operating credit inflation",
    detail: "₹52,70,000 of gross inflows are own transfers, unsecured loans, and cheque reversals.",
    rule: "Manual §3.4 · Non-operating bank credits must not exceed 15.0% of gross inflows.",
    question:
      "Explain the ₹18,50,000 Maheshwari Cap loan inflow and ₹28,40,000 inter-account transfers.",
    evidence: ["r14mar", "r09mar", "r18feb"],
  },
];

export const moneyTrail = {
  title: "Money trail",
  subtitle: "12-month bank credit reconciliation from gross inflows to verified operating turnover",
  total: 18420000,
  removed: [
    { label: "Own transfers", amount: 2840000, evidence: ["r09mar"] },
    { label: "Loans received", amount: 1850000, evidence: ["r14mar"] },
    { label: "Reversals", amount: 580000, evidence: ["r18feb"] },
  ],
  adjusted: 13150000,
};

export const sales = {
  title: "Sales comparison: GST, accounts & bank",
  subtitle:
    "FY 2025–26 annual turnover cross-check across GSTR-3B, audited financials, and adjusted bank credits",
  badge: "✓ BOTH GAPS ≤ 10%",
  figures: [
    { label: "GST (GSTR-3B)", amount: 13702000, note: "12 monthly returns" },
    { label: "ACCOUNTS (P&L)", amount: 14280000, note: "Provisional FY26" },
    { label: "BANK (ADJUSTED)", amount: 13150000, note: "71.4% of gross credits" },
  ],
  gaps: [
    { label: "Gap 1 · Accounts vs. GST", value: "+₹5,78,000 (+4.2%)", mark: "✓ PASS" },
    { label: "Gap 2 · GST vs. Bank", value: "+₹5,52,000 (+4.2%)", mark: "✓ PASS" },
  ],
};

export const timeline = {
  title: "12-month recurring debit timeline",
  subtitle:
    "Undisclosed ₹42,500 NACH debit to S.K. Finvest hits on the 5th of every month (Apr ’25 – Mar ’26)",
  badge: "! 12 / 12 MONTHS",
  months: ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"],
  amount: "42.5k",
  debit: "-₹42,500",
  // The months whose rows are on the evidence sheet.
  inStatement: { Jan: "r05jan", Feb: "r05feb", Mar: "r05mar" } as Record<string, string>,
  total: "ANNUALIZED UNDISCLOSED OUTFLOW: ₹5,10,000",
  warning: "! UNDECLARED OBLIGATION",
};

export const ratios = {
  title: "Underwriting ratio ledger",
  count: "4 PASS · 2 REVIEW",
  rows: [
    {
      name: "DSCR (Adjusted incl. hidden EMI)",
      observed: "1.08x",
      policy: "≥ 1.25x",
      pass: false,
      evidence: ["r05mar", "r05feb", "r05jan"],
    },
    {
      name: "Non-Operating Credit Share",
      observed: "28.6%",
      policy: "≤ 15.0%",
      pass: false,
      evidence: ["r14mar", "r09mar", "r18feb"],
    },
    {
      name: "Average Bank Balance / Proposed EMI",
      observed: "2.40x",
      policy: "≥ 1.50x",
      pass: true,
    },
    { name: "Inward Cheque Return Ratio", observed: "0.4%", policy: "≤ 2.0%", pass: true },
    { name: "GST Turnover vs. Adjusted Credits", observed: "+4.2%", policy: "≤ 10.0%", pass: true },
    { name: "Requested Loan / Adjusted Credits", observed: "30.4%", policy: "≤ 35.0%", pass: true },
  ],
};

export interface StatementRow {
  id: string;
  date: string;
  text: string;
  amount: string;
  /** Set on evidence rows. */
  mark?: { text: string; undisclosed?: boolean };
}

const debit = (id: string, date: string, count: number): StatementRow => ({
  id,
  date,
  text: "NACH/DR/S.K. FINVEST-LN884",
  amount: "−42,500",
  mark: { text: `! Undisclosed debit (${count}/12)`, undisclosed: true },
});

export const statement = {
  eyebrow: "EVIDENCE SHEET · BANK STATEMENT",
  account: "Demo Bank Current A/C •••• 4819",
  noteTitle: "! RED-PENCIL MARGIN NOTE",
  noteRef: "REF: 05TH OF MONTH",
  note: "S.K. Finvest NACH debit of ₹42,500 repeats every 5th (Apr–Mar). Not listed in borrower’s debt schedule. Verify sanction letter before any credit approval.",
  footer: "SHOWING 11 OF 418 ENTRIES",
  legend: "HIGHLIGHTER = AUDIT EVIDENCE",
  rows: [
    { id: "r12mar", date: "12 Mar", text: "NEFT/CR/BHARAT HARDWARE", amount: "+2,84,000" },
    {
      id: "r14mar",
      date: "14 Mar",
      text: "IMPS/CR/MAHESHWARI CAP LOAN",
      amount: "+6,50,000",
      mark: { text: "Loan received — excluded" },
    },
    { id: "r11mar", date: "11 Mar", text: "RTGS/DR/JINDAL STEEL SUPP", amount: "−1,92,400" },
    {
      id: "r09mar",
      date: "09 Mar",
      text: "NEFT/CR/SHARMA TRADERS SELF",
      amount: "+4,20,000",
      mark: { text: "Own transfer — excluded" },
    },
    debit("r05mar", "05 Mar", 12),
    { id: "r02mar", date: "02 Mar", text: "UPI/CR/METRO RETAILERS", amount: "+96,500" },
    { id: "r24feb", date: "24 Feb", text: "NEFT/CR/AGARWAL TRADERS", amount: "+3,15,000" },
    {
      id: "r18feb",
      date: "18 Feb",
      text: "CHQ RET REV/309412",
      amount: "+1,45,000",
      mark: { text: "Reversal — excluded" },
    },
    debit("r05feb", "05 Feb", 11),
    { id: "r10jan", date: "10 Jan", text: "RTGS/DR/PRIME LOGISTICS", amount: "−78,200" },
    debit("r05jan", "05 Jan", 10),
  ] as StatementRow[],
};
