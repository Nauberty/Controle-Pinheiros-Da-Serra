import type { ProfileKey } from './lib/memberFields';

// Valores em dinheiro são sempre guardados em CENTAVOS (inteiros) para evitar erros de arredondamento.

export interface Unit {
  id: string;
  name: string;
  color: string;
  logo?: string; // caminho da imagem (ex.: unidades/ipe.png)
  order: number;
  active: boolean;
}

export interface SgcChange {
  field: string;
  from: string;
  to: string;
  at: number;
  by?: string;
}

export type Member = {
  id: string;
  name: string;
  unitId: string | null;
  role: string; // função principal (ver ROLES em lib/memberFields)
  extraRoles?: string[]; // outras funções que o membro também exerce
  active: boolean;
  createdAt: number;
  updatedAt?: number;
  /** Há alterações feitas aqui que ainda precisam ser lançadas no SGC */
  sgcPending?: boolean;
  sgcChanges?: SgcChange[];
  sgcSyncedAt?: number;
} & Partial<Record<ProfileKey, string>>;

export interface PointEntry {
  id: string;
  unitId: string;
  points: number; // positivo = ganho, negativo = perda (pode ter casas decimais nas avaliações)
  category: string;
  description: string;
  date: string; // AAAA-MM-DD
  createdAt: number;
  createdBy?: string;
  evaluationId?: string; // lançamento gerado automaticamente por uma Avaliação de reunião
}

/** Avaliação de reunião: cada desbravador recebe 0, 5 ou 10 em cada item; a nota da unidade é a soma das médias. */
export interface EvaluationRow {
  name: string;
  scores: (number | null)[]; // uma nota por item (null = não avaliado / em branco)
}

export interface Evaluation {
  id: string;
  unitId: string;
  date: string;
  criteria: string[];
  rows: EvaluationRow[];
  averages: (number | null)[];
  total: number;
  notes?: string;
  createdAt: number;
  createdBy?: string;
  updatedAt?: number;
}

export interface Charge {
  id: string;
  title: string;
  amount: number; // valor padrão por pessoa (centavos)
  dueDate?: string;
  memberIds: string[]; // quem precisa pagar
  customAmounts?: Record<string, number>; // valor diferente para alguém (bolsa, desconto)
  notes?: string;
  archived?: boolean;
  createdAt: number;
}

export type PaymentMethod = 'pix' | '7me' | 'dinheiro' | 'cartao' | 'outro';

export interface Payment {
  id: string;
  memberId: string;
  chargeId: string | null;
  amount: number;
  method: PaymentMethod;
  date: string;
  note?: string;
  createdAt: number;
  createdBy?: string;
}

export interface Expense {
  id: string;
  description: string;
  amount: number;
  category: string;
  method: PaymentMethod;
  chargeId: string | null; // despesa ligada a um evento (ex.: Campori)
  date: string;
  createdAt: number;
  createdBy?: string;
}

export interface Settings {
  id: 'main';
  clubName: string;
  eventName: string; // evento em destaque no painel (ex.: Campori)
  eventDate: string; // AAAA-MM-DD (vazio = sem contagem regressiva)
  pointCategories: string[];
  expenseCategories: string[];
  evaluationCriteria: string[]; // itens da Avaliação de reunião
}

/** executiva: acesso total (inclusive Tesouraria) · regular: pontuação e membros */
export type AccessRole = 'executiva' | 'regular';

export interface Access {
  id: string; // e-mail em minúsculas
  name?: string;
  role?: AccessRole;
  addedAt: number;
}

/** Atividade da preparação para o Campori (toda a diretoria acessa) */
export interface CampActivity {
  id: string;
  title: string;
  description?: string;
  category: string;
  /** preparacao = antes do Campori · evento = durante o Campori */
  phase?: 'preparacao' | 'evento';
  responsible?: string;
  unitId?: string | null; // unidade responsável (opcional)
  dueDate?: string;
  done: boolean;
  doneAt?: number;
  doneBy?: string;
  createdAt: number;
  createdBy?: string;
}

/** Item excluído, guardado para poder ser restaurado */
export interface TrashItem {
  id: string;
  collection: Exclude<CollectionName, 'lixeira'>;
  itemId: string;
  data: Record<string, unknown>;
  deletedAt: number;
  deletedBy?: string;
}

export interface DB {
  units: Unit[];
  members: Member[];
  points: PointEntry[];
  charges: Charge[];
  payments: Payment[];
  expenses: Expense[];
  settings: Settings[];
  campori: CampActivity[];
  evaluations: Evaluation[];
  lixeira: TrashItem[];
}

export type CollectionName = keyof DB;
export const COLLECTIONS: CollectionName[] = ['units', 'members', 'points', 'charges', 'payments', 'expenses', 'settings', 'campori', 'evaluations', 'lixeira'];
/** Coleções financeiras */
export const FINANCE_COLLECTIONS: CollectionName[] = ['charges', 'payments', 'expenses'];
/** Coleções que a diretoria regular não pode ler */
export const EXECUTIVE_ONLY: CollectionName[] = [...FINANCE_COLLECTIONS, 'lixeira', 'members'];
/** O que a diretoria regular lê: somente o necessário para a Pontuação das Unidades */
export const REGULAR_COLLECTIONS: CollectionName[] = ['units', 'points', 'settings', 'campori', 'evaluations'];
