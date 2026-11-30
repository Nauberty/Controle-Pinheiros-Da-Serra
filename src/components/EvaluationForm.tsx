import { useMemo, useState } from 'react';
import { ClipboardCheck, Plus, Trash2, UserPlus, X } from 'lucide-react';
import type { Evaluation, EvaluationRow } from '../types';
import type { Data } from '../data/store';
import { removeItem, save } from '../data/store';
import { averages, pointEntryFor, SCORE_OPTIONS, totalOf } from '../lib/evaluation';
import { dateBR, pts, today, uid } from '../lib/format';
import { Field, Modal, UnitLogo, confirmDialog, run, toast } from './ui';

const emptyRow = (n: number, name = ''): EvaluationRow => ({ name, scores: Array(n).fill(null) });

/** Próxima nota ao tocar na célula: vazio → 10 → 5 → 0 → vazio */
const cycle = (v: number | null) => (v === null ? 10 : v === 10 ? 5 : v === 5 ? 0 : null);

export default function EvaluationForm(props: { data: Data; evaluation?: Evaluation; presetUnit?: string; onClose: () => void }) {
  const { data, evaluation } = props;
  const criteria = evaluation?.criteria ?? data.settings.evaluationCriteria;
  const n = criteria.length;

  const namesFor = (unitId: string) => {
    // nomes da última avaliação da unidade (assim não precisa digitar de novo a cada reunião)
    const last = data.evaluations.filter((e) => e.unitId === unitId).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)[0];
    if (last?.rows.length) return last.rows.map((r) => r.name);
    // diretoria executiva: membros ativos cadastrados na unidade
    const members = data.members.filter((m) => m.active && m.unitId === unitId).map((m) => m.name);
    return members.sort((a, b) => a.localeCompare(b, 'pt-BR'));
  };

  const [unitId, setUnitId] = useState(evaluation?.unitId ?? props.presetUnit ?? '');
  const [date, setDate] = useState(evaluation?.date ?? today());
  const [rows, setRows] = useState<EvaluationRow[]>(() => {
    if (evaluation) return evaluation.rows.map((r) => ({ name: r.name, scores: [...r.scores] }));
    const names = props.presetUnit ? namesFor(props.presetUnit) : [];
    return names.length ? names.map((nm) => emptyRow(n, nm)) : Array.from({ length: 6 }, () => emptyRow(n));
  });
  const [notes, setNotes] = useState(evaluation?.notes ?? '');
  const [busy, setBusy] = useState(false);

  const avgs = useMemo(() => averages(rows, n), [rows, n]);
  const total = totalOf(avgs);
  const unit = data.units.find((u) => u.id === unitId);
  const filled = rows.filter((r) => r.scores.some((v) => v !== null)).length;
  const duplicate = data.evaluations.find((e) => e.unitId === unitId && e.date === date && e.id !== evaluation?.id);

  const chooseUnit = (id: string) => {
    setUnitId(id);
    if (!evaluation && !rows.some((r) => r.name.trim() || r.scores.some((v) => v !== null))) {
      const names = namesFor(id);
      if (names.length) setRows(names.map((nm) => emptyRow(n, nm)));
    }
  };

  const setScore = (ri: number, ci: number, v: number | null) =>
    setRows((rs) => rs.map((r, i) => (i === ri ? { ...r, scores: r.scores.map((s, j) => (j === ci ? v : s)) } : r)));
  const setName = (ri: number, name: string) => setRows((rs) => rs.map((r, i) => (i === ri ? { ...r, name } : r)));
  const removeRow = (ri: number) => setRows((rs) => rs.filter((_, i) => i !== ri));
  const fillColumn = (ci: number, v: number) =>
    setRows((rs) => rs.map((r) => ({ ...r, scores: r.scores.map((s, j) => (j === ci ? v : s)) })));

  const loadMembers = () => {
    const names = data.members.filter((m) => m.active && m.unitId === unitId).map((m) => m.name).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    if (!names.length) return toast('Nenhum membro ativo cadastrado nesta unidade.', true);
    const existing = new Set(rows.map((r) => r.name.trim().toLowerCase()));
    const add = names.filter((nm) => !existing.has(nm.toLowerCase())).map((nm) => emptyRow(n, nm));
    setRows((rs) => [...rs.filter((r) => r.name.trim() || r.scores.some((v) => v !== null)), ...add]);
  };

  const submit = async () => {
    if (!unitId) return toast('Escolha a unidade avaliada.', true);
    if (!filled) return toast('Dê pelo menos uma nota antes de salvar.', true);
    if (duplicate && !(await confirmDialog('Já existe avaliação nesta data', `A unidade ${unit?.name} já tem uma avaliação em ${dateBR(date)}. Deseja salvar outra mesmo assim?`, { ok: 'Salvar mesmo assim', danger: false })))
      return;
    setBusy(true);
    const clean = rows
      .filter((r) => r.name.trim() || r.scores.some((v) => v !== null))
      .map((r, i) => ({ name: r.name.trim() || `Desbravador ${i + 1}`, scores: r.scores }));
    const ev: Evaluation = {
      id: evaluation?.id ?? uid(),
      unitId,
      date,
      criteria,
      rows: clean,
      averages: avgs,
      total,
      notes: notes.trim(),
      createdAt: evaluation?.createdAt ?? Date.now(),
      createdBy: evaluation?.createdBy ?? data.userEmail,
      updatedAt: Date.now(),
    };
    const ok = await run(async () => {
      await save('evaluations', ev);
      await save('points', pointEntryFor(ev)); // a nota entra sozinha no ranking
    }, `${unit?.name}: ${pts(total)} pontos lançados`);
    setBusy(false);
    if (ok) props.onClose();
  };

  const del = async () => {
    if (!evaluation) return;
    if (!(await confirmDialog('Excluir avaliação?', `A avaliação de ${unit?.name} em ${dateBR(evaluation.date)} (${pts(evaluation.total)} pts) será retirada do ranking. Fica na lixeira por segurança.`, { ok: 'Excluir' })))
      return;
    const ok = await run(async () => {
      await removeItem('points', 'eval-' + evaluation.id);
      await removeItem('evaluations', evaluation.id);
    }, 'Avaliação excluída');
    if (ok) props.onClose();
  };

  return (
    <Modal
      wide
      title={evaluation ? 'Editar avaliação de reunião' : 'Avaliação de reunião'}
      onClose={props.onClose}
      footer={
        <>
          {evaluation && (
            <button className="btn btn-danger-soft" style={{ marginRight: 'auto' }} onClick={del}>
              <Trash2 /> Excluir
            </button>
          )}
          <button className="btn" onClick={props.onClose}>
            Cancelar
          </button>
          <button className="btn btn-primary" disabled={busy} onClick={submit}>
            <ClipboardCheck /> Salvar · {pts(total)} pts
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        <Field label="Unidade avaliada">
          <div className="chips">
            {data.activeUnits.map((u) => (
              <button type="button" key={u.id} className={`chip ${unitId === u.id ? 'on' : ''}`} onClick={() => chooseUnit(u.id)}>
                <UnitLogo unit={u} size={22} />
                {u.name}
              </button>
            ))}
          </div>
        </Field>
        <div className="form-grid">
          <Field label="Data da reunião">
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <div className="eval-total">
            <span>Nota da unidade</span>
            <b>{pts(total)}</b>
            <small>soma das médias de cada item</small>
          </div>
        </div>

        <p className="tiny">
          Toque na célula para dar a nota: <b>10 → 5 → 0 → em branco</b>. Quem ficar em branco no item não entra na média dele. Os botões{' '}
          <b>10 · 5 · 0</b> embaixo de cada item dão a mesma nota para todos.
        </p>

        <div className="eval-wrap">
          <table className="eval-table">
            <thead>
              <tr>
                <th className="eval-name">Desbravador</th>
                {criteria.map((c, ci) => (
                  <th key={c}>
                    <div className="eval-head">
                      <span>{c}</span>
                      <div className="eval-fill">
                        {SCORE_OPTIONS.map((v) => (
                          <button type="button" key={v} onClick={() => fillColumn(ci, v)} title={`Dar ${v} para todos em ${c}`}>
                            {v}
                          </button>
                        ))}
                      </div>
                    </div>
                  </th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri}>
                  <td className="eval-name">
                    <input className="input" placeholder={`Desbravador ${ri + 1}`} value={r.name} onChange={(e) => setName(ri, e.target.value)} />
                  </td>
                  {criteria.map((c, ci) => {
                    const v = r.scores[ci];
                    return (
                      <td key={c}>
                        <button
                          type="button"
                          className={`eval-cell s${v ?? 'x'}`}
                          onClick={() => setScore(ri, ci, cycle(v))}
                          aria-label={`${r.name || `Desbravador ${ri + 1}`} · ${c}: ${v ?? 'em branco'}`}
                        >
                          {v ?? '–'}
                        </button>
                      </td>
                    );
                  })}
                  <td>
                    <button type="button" className="icon-btn danger" aria-label="Remover linha" onClick={() => removeRow(ri)}>
                      <X />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td className="eval-name">
                  <b>Média</b>
                </td>
                {avgs.map((a, i) => (
                  <td key={i} className="eval-avg">
                    {a === null ? '–' : pts(a)}
                  </td>
                ))}
                <td className="eval-avg eval-sum">{pts(total)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div className="row wrap">
          <button type="button" className="btn btn-sm" onClick={() => setRows((rs) => [...rs, emptyRow(n)])}>
            <Plus /> Adicionar desbravador
          </button>
          {data.isExecutive && unitId && (
            <button type="button" className="btn btn-sm btn-ghost" onClick={loadMembers}>
              <UserPlus /> Carregar membros da unidade
            </button>
          )}
          <span className="tiny grow" style={{ textAlign: 'right' }}>
            {filled} avaliado(s)
          </span>
        </div>

        <Field label="Observações (opcional)">
          <input className="input" placeholder="Ex.: reunião no parque" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
