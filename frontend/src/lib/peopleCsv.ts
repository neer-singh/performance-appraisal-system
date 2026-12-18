import { UserRole } from '@/types/enums';

export type ImportRow = {
  employeeCode: string;
  fullName: string;
  email: string;
  jobTitle: string;
  project: string;
  managerCode: string;
  userType: string;
  responsibility: string;
  joinedOn?: string;
  keyResponsibilities: string;
};

export const PEOPLE_CSV_HEADERS = [
  'Employee ID',
  'Full name',
  'Work email',
  'Job title',
  'Project',
  'Manager ID',
  'User type',
  'Roles and responsibilities',
  'Date of joining',
  'Key responsibilities',
] as const;

export const PEOPLE_CSV_TEMPLATE = [
  PEOPLE_CSV_HEADERS.join(','),
  `EMP-101,Asha Verma,asha@example.com,Senior Software Engineer,Honeywell-ODC,EMP-010,${UserRole.Employee},Developer,2024-06-03,"Lead the UI team; mentor juniors"`,
].join('\r\n');

/** Splits CSV text into rows of cells. Handles quotes, commas inside quotes, CRLF and a leading BOM. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (inQuotes) {
      if (ch === '"' && source[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && source[i + 1] === '\n') i += 1;
      row.push(cell);
      cell = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

/** Accepts 2024-06-03, 03-06-2024 or 03/06/2024 and returns yyyy-mm-dd, or undefined. */
export function toIsoDate(value: string): string | undefined {
  const text = value.trim();
  if (!text) return undefined;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  const dmy = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(text);
  const parts = iso ? [iso[1], iso[2], iso[3]] : dmy ? [dmy[3], dmy[2], dmy[1]] : null;
  if (!parts) return undefined;
  const [y, m, d] = parts.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d)
    return undefined;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export type ParsedPeople = { rows: ImportRow[]; problems: string[] };

/** Turns CSV text into import rows. Checks the header and reports problems by sheet row number. */
export function readPeopleCsv(text: string): ParsedPeople {
  const table = parseCsv(text);
  if (table.length === 0) return { rows: [], problems: ['The file is empty.'] };
  const header = table[0].map((h) => h.trim().toLowerCase());
  const index = (name: string) => header.indexOf(name.toLowerCase());
  const missing = PEOPLE_CSV_HEADERS.filter(
    (h) => h !== 'Roles and responsibilities' && h !== 'Key responsibilities' && index(h) < 0,
  );
  if (missing.length > 0) {
    return {
      rows: [],
      problems: [`Missing column: ${missing.join(', ')}. Download the template to see the columns.`],
    };
  }
  const cell = (cells: string[], name: string) => (cells[index(name)] ?? '').trim();
  const problems: string[] = [];
  const rows: ImportRow[] = [];
  table.slice(1).forEach((cells, i) => {
    const joined = cell(cells, 'Date of joining');
    const joinedOn = toIsoDate(joined);
    if (joined && !joinedOn) {
      problems.push(
        `Row ${i + 2}: date of joining "${joined}" is not a valid date (use 2024-06-03 or 03-06-2024).`,
      );
    }
    rows.push({
      employeeCode: cell(cells, 'Employee ID'),
      fullName: cell(cells, 'Full name'),
      email: cell(cells, 'Work email'),
      jobTitle: cell(cells, 'Job title'),
      project: cell(cells, 'Project'),
      managerCode: cell(cells, 'Manager ID'),
      userType: cell(cells, 'User type') || UserRole.Employee,
      responsibility: cell(cells, 'Roles and responsibilities'),
      joinedOn,
      keyResponsibilities: cell(cells, 'Key responsibilities'),
    });
  });
  return { rows, problems };
}
