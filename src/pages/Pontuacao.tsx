import { useMemo, useState } from 'react';
import { ClipboardCheck, Crown, Download, Pencil, Minus, Plus, Search, Trash2, Trophy } from 'lucide-react';
import type { Evaluation, PointEntry } from '../types';
import { removeItem } from '../data/store';
import { byCategory, ranking } from '../lib/points';
import { dateBR, monthKey, monthLabel, normalize, pts, signed } from '../lib/format';
import { downloadCSV } from '../lib/download';
import { Bar, Empty, UnitChip, UnitLogo, confirmDialog, run } from '../components/ui';
import PointForm from '../components/PointForm';
import EvaluationForm from '../components/EvaluationForm';
import type { PageProps } from './types';

export default function Pontuacao({ data }: PageProps) {
  const [form, setForm] = useState<{ entry?: PointEntry; unit?: string; kind?: 'gain' | 'loss' } | null>(null);
  const [evalForm, setEvalForm] = useState<{ evaluation?: Evaluation; unit?: string } | null>(null);
  const openEntry = (p: PointEntry) => {
    const ev = p.evaluationId ? data.evaluations.find((e) => e.id === p.evaluationId) : undefined;
    if (ev) setEvalForm({ evaluation: ev });
    else setForm({ entry: p });
  };
  const [unitFilter, setUnitFilter] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [q, setQ] = useState('');

  const rank = useMemo(() => ranking(data.activeUnits, data.points), [data.activeUnits, data.points]);
  const max = Math.max(1, ...rank.map((r) => Math.abs(r.total)));
  const unitById = new Map(data.units.map((u) => [u.id, u]));

  const months = useMemo(
    () => [...new Set(data.points.map((p) => monthKey(p.date)))].sort().reverse(),
    [data.points],
  );
  const categories = [...new Set([...data.settings.pointCategories, ...data.points.map((p) => p.category)])];

  const filtered = useMemo(
    () =>
      data.points
        .filter(
          (p) =>
            (!unitFilter || p.unitId === unitFilter) &&
            (!catFilter || p.category === catFilter) &&
            (!monthFilter || monthKey(p.date) === monthFilter) &&
            (!q || normalize(`${p.description} ${p.category}`).includes(normalize(q))),
        )
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
    [data.points, unitFilter, catFilter, monthFilter, q],
  );
  const filteredTotal = filtered.reduce((s, p) => s + p.points, 0);
  const catBreakdown = useMemo(
    () => byCategory(unitFilter ? data.points.filter((p) => p.unitId === unitFilter) : data.points),
    [data.points, unitFilter],
  );
  const catMax = Math.max(1, ...catBreakdown.map((c) => Math.abs(c.total)));

  const del = async (p: PointEntry) => {
    const ok = await confirmDialog(
      'Excluir lançamento?',
      `${signed(p.points)} pontos para ${unitById.get(p.unitId)?.name ?? 'unidade'} em ${dateBR(p.date)}. Essa ação não pode ser desfeita.`,
      { ok: 'Excluir' },
    );
    if (ok) run(() => removeItem('points', p.id), 'Lançamento excluído');
  };

  const exportCSV = () =>
    downloadCSV('pontuacao-unidades.csv', [
      ['Data', 'Unidade', 'Pontos', 'Categoria', 'Descrição', 'Lançado por'],
      ...filtered.map((p) => [dateBR(p.date), unitById.get(p.unitId)?.name ?? '', p.points, p.category, p.description, p.createdBy ?? '']),
    ]);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">Pontuação das Unidades</h1>
          <p className="page-sub">Ranking atualizado automaticamente a cada lançamento.</p>
        </div>
        <div className="head-actions">
          <button className="btn" onClick={exportCSV} disabled={!filtered.length}>
            <Download /> Exportar
          </button>
          <button className="btn btn-danger-soft" onClick={() => setForm({ kind: 'loss' })}>
            <Minus /> Retirar pontos
          </button>
          <button className="btn" onClick={() => setForm({ kind: 'gain' })}>
            <Plus /> Lançar pontos
          </button>
          <button className="btn btn-primary" onClick={() => setEvalForm({})}>
            <ClipboardCheck /> Avaliar reunião
          </button>
        </div>
      </div>

      <div className="rank-grid" style={{ marginBottom: 22 }}>
        {rank.map((r) => (
          <div
            key={r.unit.id}
            className="card rank-card"
            style={{ ['--unit' as string]: r.unit.color, cursor: 'pointer' }}
            onClick={() => setUnitFilter(unitFilter === r.unit.id ? '' : r.unit.id)}
            title="Clique para filtrar o histórico"
          >
            <div className="row-between">
              <span className={`rank-pos ${r.position === 1 && r.total > 0 ? 'first' : ''}`}>
                {r.position === 1 && r.total > 0 && <Crown size={14} />}
                {r.position}º lugar
              </span>
              <span className="row" style={{ gap: 2 }}>
                <button
                  className="icon-btn danger"
                  aria-label={`Retirar pontos de ${r.unit.name}`}
                  title="Retirar pontos"
                  onClick={(e) => {
                    e.stopPropagation();
                    setForm({ unit: r.unit.id, kind: 'loss' });
                  }}
                >
                  <Minus />
                </button>
                <button
                  className="icon-btn"
                  aria-label={`Lançar pontos para ${r.unit.name}`}
                  title="Lançar pontos"
                  onClick={(e) => {
                    e.stopPropagation();
                    setForm({ unit: r.unit.id, kind: 'gain' });
                  }}
                >
                  <Plus />
                </button>
              </span>
            </div>
            <div className="rank-name">
              <UnitLogo unit={r.unit} size={44} />
              {r.unit.name}
            </div>
            <div className="rank-points">
              {pts(r.total)}
              <small>pts</small>
            </div>
            <div style={{ marginTop: 12 }}>
              <Bar pct={(Math.max(0, r.total) / max) * 100} color={r.unit.color} />
            </div>
            <div className="rank-meta">
              <span className="up">+{pts(r.gained)}</span>
              <span className="down">{pts(r.lost)}</span>
              <span>· 30 dias: {signed(r.last30)}</span>
            </div>
            {unitFilter === r.unit.id && <div className="tiny" style={{ marginTop: 6 }}>Filtrando histórico ✓</div>}
          </div>
        ))}
      </div>

      <EvaluationsCard data={data} onOpen={(ev) => setEvalForm({ evaluation: ev })} onNew={(unit) => setEvalForm({ unit })} />

      <div className="grid split">
        <div className="card" style={{ minWidth: 0 }}>
          <div className="toolbar">
            <div className="search">
              <Search />
              <input className="input" placeholder="Buscar na descrição…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <select className="select" value={unitFilter} onChange={(e) => setUnitFilter(e.target.value)}>
              <option value="">Todas as unidades</option>
              {data.units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
            <select className="select" value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
              <option value="">Todas as categorias</option>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <select className="select" value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)}>
              <option value="">Todos os meses</option>
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m)}
                </option>
              ))}
            </select>
          </div>

          {filtered.length === 0 ? (
            <Empty
              icon={Trophy}
              title={data.points.length ? 'Nenhum lançamento encontrado' : 'Nenhum ponto lançado ainda'}
              text={data.points.length ? 'Ajuste os filtros acima.' : 'Comece lançando os pontos da última reunião.'}
              action={
                !data.points.length && (
                  <button className="btn btn-primary" onClick={() => setForm({})}>
                    <Plus /> Lançar pontos
                  </button>
                )
              }
            />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Unidade</th>
                    <th>Categoria</th>
                    <th className="hide-sm">Descrição</th>
                    <th className="num">Pontos</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((p) => (
                    <tr key={p.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>{dateBR(p.date)}</td>
                      <td>
                        <UnitChip unit={unitById.get(p.unitId)} />
                      </td>
                      <td>
                        {p.category}
                        {p.evaluationId && <div className="tiny">Toque no lápis para ver as notas</div>}
                      </td>
                      <td className="hide-sm muted">{p.description || '—'}</td>
                      <td className="num">
                        <span className={`pts ${p.points >= 0 ? 'up' : 'down'}`}>{signed(p.points)}</span>
                      </td>
                      <td className="actions">
                        <button className="icon-btn" aria-label="Editar" onClick={() => openEntry(p)}>
                          <Pencil />
                        </button>
                        <button className="icon-btn danger" aria-label="Excluir" onClick={() => (p.evaluationId ? openEntry(p) : del(p))}>
                          <Trash2 />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {filtered.length > 0 && (
            <div className="row-between small muted" style={{ padding: '12px 16px', borderTop: '1px solid var(--border)' }}>
              <span>{filtered.length} lançamento(s)</span>
              <span>
                Saldo do filtro: <b className={filteredTotal >= 0 ? 'up' : 'down'}>{signed(filteredTotal)} pts</b>
              </span>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-head">
            <div className="card-title">
              <Trophy /> Por categoria
            </div>
            <span className="tiny">{unitFilter ? unitById.get(unitFilter)?.name : 'Todas as unidades'}</span>
          </div>
          <div className="card-body">
            {catBreakdown.length === 0 ? (
              <p className="muted small">Sem lançamentos.</p>
            ) : (
              <div className="stack" style={{ gap: 12 }}>
                {catBreakdown.map((c) => (
                  <div key={c.category}>
                    <div className="row-between small" style={{ marginBottom: 5 }}>
                      <span>{c.category}</span>
                      <b className={c.total >= 0 ? 'up' : 'down'}>{signed(c.total)}</b>
                    </div>
                    <Bar
                      pct={(Math.abs(c.total) / catMax) * 100}
                      color={c.total >= 0 ? 'var(--forest-600)' : 'var(--danger)'}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {evalForm && <EvaluationForm data={data} evaluation={evalForm.evaluation} presetUnit={evalForm.unit} onClose={() => setEvalForm(null)} />}
      {form && <PointForm data={data} entry={form.entry} presetUnit={form.unit} presetKind={form.kind} onClose={() => setForm(null)} />}
    </div>
  );
}

// ---------------- Avaliações de reunião ----------------
function EvaluationsCard({
  data,
  onOpen,
  onNew,
}: {
  data: PageProps['data'];
  onOpen: (ev: Evaluation) => void;
  onNew: (unitId?: string) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const unitById = new Map(data.units.map((u) => [u.id, u]));
  const list = [...data.evaluations].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  const visible = showAll ? list : list.slice(0, 6);
  return (
    <div className="card" style={{ marginBottom: 22 }}>
      <div className="card-head">
        <div className="card-title">
          <ClipboardCheck /> Avaliações de reunião
        </div>
        <button className="btn btn-sm btn-primary" onClick={() => onNew()}>
          <Plus /> Avaliar reunião
        </button>
      </div>
      <div className="card-body">
        <p className="small muted" style={{ marginBottom: list.length ? 12 : 0 }}>
          Cada desbravador recebe 0, 5 ou 10 em cada item ({data.settings.evaluationCriteria.join(', ')}). A nota da unidade é a soma das
          médias e entra sozinha no ranking.
        </p>
        {list.length > 0 && (
          <div className="eval-list">
            {visible.map((ev) => {
              const u = unitById.get(ev.unitId);
              return (
                <button key={ev.id} className="eval-item" onClick={() => onOpen(ev)}>
                  {u && <UnitLogo unit={u} size={34} />}
                  <div className="grow" style={{ minWidth: 0, textAlign: 'left' }}>
                    <b>{u?.name ?? 'Unidade'}</b>
                    <div className="tiny">
                      {dateBR(ev.date)} · {ev.rows.length} desbravador(es)
                    </div>
                  </div>
                  <span className="pts up">{pts(ev.total)}</span>
                </button>
              );
            })}
          </div>
        )}
        {list.length > 6 && (
          <button className="btn btn-ghost btn-sm" style={{ marginTop: 8 }} onClick={() => setShowAll(!showAll)}>
            {showAll ? 'Mostrar menos' : `Ver todas (${list.length})`}
          </button>
        )}
      </div>
    </div>
  );
}
