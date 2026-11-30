// Leitura da "Ficha de cadastro" + "Ficha médica" exportada do SGC (PDF).
// Tudo acontece no próprio aparelho: o arquivo não é enviado para nenhum servidor.
import type { Member } from '../types';
import { FIELDS, ROLES } from './memberFields';
import { normalize } from './format';
import { maskCep, maskCertidao, maskPhone, maskRgOrCertidao } from './documents';

type Item = { page: number; x: number; y: number; s: string };

/** Lê o texto do PDF com as posições (o leitor de PDF só é baixado quando for usado). */
async function readItems(file: File): Promise<Item[]> {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const items: Item[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    for (const it of tc.items) {
      if (!('str' in it) || !it.str.trim()) continue;
      items.push({ page: p, x: it.transform[4], y: it.transform[5], s: it.str.trim() });
    }
  }
  return items;
}

/** Agrupa os textos em linhas e separa "Título:" → valor. */
function pairs(items: Item[]): Map<string, string> {
  const sorted = [...items].sort((a, b) => a.page - b.page || b.y - a.y || a.x - b.x);
  const lines: Item[][] = [];
  for (const it of sorted) {
    const last = lines[lines.length - 1];
    if (last && last[0].page === it.page && Math.abs(last[0].y - it.y) <= 3) last.push(it);
    else lines.push([it]);
  }
  const map = new Map<string, string>();
  for (const line of lines) {
    line.sort((a, b) => a.x - b.x);
    let label = '';
    let value: string[] = [];
    const flush = () => {
      if (!label) return;
      const k = normalize(label);
      const v = value.join(' ').trim();
      if (!map.has(k) || (!map.get(k) && v)) map.set(k, v);
    };
    for (const it of line) {
      if (it.s.endsWith(':')) {
        flush();
        label = it.s.slice(0, -1);
        value = [];
      } else if (label) value.push(it.s);
    }
    flush();
  }
  return map;
}

// ---------- formatação ----------
const LOWER = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'di', 'du']);
export const titleCase = (s: string) =>
  s
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w, i) => (i > 0 && LOWER.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');

const yes = (v?: string) => normalize(v ?? '') === 'sim';
const clean = (v?: string) => {
  const t = (v ?? '').replace(/^\(\s*\)$/, '').trim();
  return t === '-' ? '' : t;
};
const toIso = (v: string) => {
  const m = v.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
};
const cpf = (v: string) => {
  const d = v.replace(/\D/g, '');
  return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : v;
};

const UF: Record<string, string> = {
  acre: 'AC', alagoas: 'AL', amapa: 'AP', amazonas: 'AM', bahia: 'BA', ceara: 'CE', 'distrito federal': 'DF',
  'espirito santo': 'ES', goias: 'GO', maranhao: 'MA', 'mato grosso': 'MT', 'mato grosso do sul': 'MS',
  'minas gerais': 'MG', para: 'PA', paraiba: 'PB', parana: 'PR', pernambuco: 'PE', piaui: 'PI',
  'rio de janeiro': 'RJ', 'rio grande do norte': 'RN', 'rio grande do sul': 'RS', rondonia: 'RO', roraima: 'RR',
  'santa catarina': 'SC', 'sao paulo': 'SP', sergipe: 'SE', tocantins: 'TO',
};

const ROLE_MAP: [string, string][] = [
  ['diretor associado', 'Diretor(a) associado(a)'],
  ['diretora associada', 'Diretor(a) associado(a)'],
  ['diretor', 'Diretor(a)'],
  ['conselheiro associado', 'Conselheiro(a) associado(a)'],
  ['conselheira associada', 'Conselheiro(a) associado(a)'],
  ['conselheir', 'Conselheiro(a)'],
  ['instrutor', 'Instrutor(a)'],
  ['secretari', 'Secretário(a)'],
  ['tesoureir', 'Tesoureiro(a)'],
  ['capel', 'Capelão / Capelã'],
  ['desbravador', 'Desbravador'],
];
function role(v: string) {
  const n = normalize(v);
  if (!n) return '';
  return ROLE_MAP.find(([k]) => n.startsWith(k))?.[1] ?? (ROLES.find((r) => normalize(r).startsWith(n)) || titleCase(v));
}


export interface SgcProfile {
  fileName: string;
  name: string;
  sgcId: string;
  data: Partial<Member>;
  filled: number; // quantos campos foram lidos
}

/** Lê um PDF de ficha do SGC e devolve os dados no formato da ficha do app. */
export async function readSgcPdf(file: File): Promise<SgcProfile> {
  const map = pairs(await readItems(file));
  const g = (label: string) => clean(map.get(normalize(label)));
  const name = g('Nome completo');
  if (!name) throw new Error('não parece uma ficha do SGC (nome completo não encontrado)');

  const d: Partial<Member> = {};
  const set = <K extends keyof Member>(k: K, v: Member[K] | '' | undefined) => {
    if (v !== undefined && v !== '') d[k] = v as Member[K];
  };

  set('name', titleCase(name));
  set('role', role(g('Função')));
  set('birthDate', toIso(g('Data de Nascimento')));
  set('age', g('Idade').replace(/\D/g, ''));
  const sexo = normalize(g('Sexo'));
  set('gender', sexo.startsWith('fem') ? 'Feminino' : sexo.startsWith('mas') ? 'Masculino' : '');
  set('rg', maskRgOrCertidao(g('RG')));
  set('birthCertificate', maskCertidao(g('Certidão de nascimento')));
  const ec = normalize(g('Estado civil'));
  set('maritalStatus', ec.startsWith('solt') ? 'Solteiro(a)' : ec.startsWith('casad') ? 'Casado(a)' : ec.startsWith('divor') ? 'Divorciado(a)' : ec.startsWith('viuv') ? 'Viúvo(a)' : ec ? titleCase(g('Estado civil')) : '');
  set('guardianCpf', g('CPF do responsável') ? cpf(g('CPF do responsável')) : '');
  set('guardianEmail', g('E-mail do responsável').toLowerCase());
  set('fatherEmail', g('E-mail do pai').toLowerCase());
  set('motherEmail', g('E-mail da mãe').toLowerCase());
  set('churchDistrict', titleCase(g('Distrito')));
  set('conference', titleCase(g('Campo')));
  set('region', g('Região'));
  set('sgcRegisteredAt', g('Cadastrado em'));
  set('cpf', g('CPF') ? cpf(g('CPF')) : '');
  set('phone', maskPhone(g('Celular') || g('Telefone')));
  if (g('Celular') && g('Telefone')) set('landline', maskPhone(g('Telefone')));
  set('email', g('E-mail').toLowerCase());
  const end = g('Endereço');
  if (end) {
    const m = end.match(/^(.*?),\s*([\w\s/-]+)$/);
    set('street', titleCase(m ? m[1] : end));
    set('number', m ? m[2].trim() : '');
  }
  set('district', titleCase(g('Bairro')));
  set('zip', maskCep(g('CEP')));
  set('city', titleCase(g('Cidade')));
  const est = g('Estado');
  set('state', est.length === 2 ? est.toUpperCase() : UF[normalize(est)] ?? titleCase(est));
  const shirt = g('Tamanho da camiseta');
  if (shirt) {
    const last = shirt.split(/\s+/).pop()!.toUpperCase();
    set('shirtSize', ['PP', 'P', 'M', 'G', 'GG', 'XG', '8', '10', '12', '14', '16'].includes(last) ? last : titleCase(shirt));
  }
  if (g('Batizado')) set('baptized', yes(g('Batizado')) ? 'Sim' : 'Não');
  set('church', titleCase(g('Igreja')));
  set('fatherName', titleCase(g('Nome do pai')));
  set('fatherPhone', maskPhone(g('Telefone do pai')));
  set('motherName', titleCase(g('Nome da mãe')));
  set('motherPhone', maskPhone(g('Telefone da mãe')));
  set('guardian', titleCase(g('Nome do responsável')));
  set('guardianPhone', maskPhone(g('Telefone do responsável')));
  const seguro = g('Status seguro');
  if (seguro) {
    const fim = [...seguro.matchAll(/(\d{1,2})\/(\d{1,2})\/(\d{4})/g)].pop();
    const ate = fim ? new Date(+fim[3], +fim[2] - 1, +fim[1]) : null;
    set('insurance', ate && ate >= new Date() ? 'Pago' : 'Pendente');
  }
  if (g('Ativo')) d.active = yes(g('Ativo'));

  // ---------- ficha médica: cada item do SGC vai para o campo equivalente ----------
  for (const f of FIELDS) {
    if (!f.sgc || d[f.key] !== undefined) continue;
    const raw = g(f.sgc);
    if (!raw) continue;
    if (f.type === 'yesno') {
      const n = normalize(raw);
      set(f.key, n === 'sim' ? 'Sim' : n === 'nao' ? 'Não' : '');
    } else if (f.key === 'bloodType') set(f.key, raw.toUpperCase().replace(/\s/g, ''));
    else set(f.key, raw);
  }

  const sgcId = (file.name.match(/(\d{4,})/) ?? [])[1] ?? '';
  set('sgcId', sgcId);

  return { fileName: file.name, name: d.name ?? titleCase(name), sgcId, data: d, filled: Object.keys(d).length };
}

/** Lê .xlsx e devolve as linhas como texto (mesmo formato do CSV). */
export async function readXlsx(file: File): Promise<string[][]> {
  const { readSheet } = await import('read-excel-file/browser');
  const rows = await readSheet(file); // primeira aba da planilha
  return rows.map((r) =>
    r.map((c: unknown) => {
      if (c === null || c === undefined) return '';
      if (c instanceof Date) return `${String(c.getUTCDate()).padStart(2, '0')}/${String(c.getUTCMonth() + 1).padStart(2, '0')}/${c.getUTCFullYear()}`;
      return String(c).trim();
    }),
  );
}
