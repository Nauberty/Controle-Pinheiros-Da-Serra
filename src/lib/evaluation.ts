import type { Evaluation, EvaluationRow, PointEntry } from '../types';
import { dateBR } from './format';

export const SCORE_OPTIONS = [10, 5, 0] as const;
export const EVALUATION_CATEGORY = 'Avaliação de reunião';

/** Média de cada item, ignorando quem ficou em branco (igual à planilha). */
export function averages(rows: EvaluationRow[], criteriaCount: number): (number | null)[] {
  return Array.from({ length: criteriaCount }, (_, i) => {
    const vals = rows.map((r) => r.scores[i]).filter((v): v is number => typeof v === 'number');
    return vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null;
  });
}

/** Nota da unidade = soma das médias de cada item. */
export const totalOf = (avgs: (number | null)[]) => Math.round(avgs.reduce<number>((s, v) => s + (v ?? 0), 0) * 100) / 100;

/** Lançamento de pontos gerado automaticamente pela avaliação (entra no ranking). */
export function pointEntryFor(ev: Evaluation): PointEntry {
  const avaliados = ev.rows.filter((r) => r.scores.some((v) => typeof v === 'number')).length;
  return {
    id: 'eval-' + ev.id,
    unitId: ev.unitId,
    points: ev.total,
    category: EVALUATION_CATEGORY,
    description: `Avaliação da reunião de ${dateBR(ev.date)} · ${avaliados} desbravador(es) avaliado(s)`,
    date: ev.date,
    createdAt: ev.createdAt,
    createdBy: ev.createdBy,
    evaluationId: ev.id,
  };
}
