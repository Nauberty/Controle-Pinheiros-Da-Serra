import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  CalendarCheck,
  ClipboardCheck,
  Crown,
  Download,
  Medal,
  Minus,
  Pencil,
  Plus,
  Search,
  Trash2,
  Trophy,
  UserPlus,
  UserRound,
  Users,
} from 'lucide-react';
import type { Evaluation, Member, PointEntry } from '../types';
import { removeItem } from '../data/store';
import { ranking } from '../lib/points';
import { dateBR, normalize, pts, signed } from '../lib/format';
import { csvMoney, downloadCSV } from '../lib/download';
import { navigate, openUnit } from '../lib/router';
import { Bar, Empty, MemberAvatar, Stat, UnitLogo, confirmDialog, run } from '../components/ui';
import MemberProfile from '../components/MemberProfile';
import { age, allRoles, healthAlerts } from '../lib/memberFields';
import EvaluationForm from '../components/EvaluationForm';
import PointForm from '../components/PointForm';
import type { PageProps } from './types';

type Person = {
  key: string;
  name: string;
  meetings: number;
  lastDate: string;
  perCrit: Map<string, { sum: number; count: number }>;
};

const avgOf = (x?: { sum: number; count: number }) => (x && x.count ? x.sum / x.count : null);
const tone = (v: number | null, max = 10) =>
  v === null ? '' : v / max >= 0.85 ? 'good' : v / max >= 0.6 ? 'mid' : 'bad';

export default function UnitPage({ data, unitId }: PageProps) {
  const unit = data.units.find((u) => u.id === unitId);
  const [evalForm, setEvalForm] = useState<{ evaluation?: Evaluation } | null>(null);
  const [pointForm, setPointForm] = useState<{ entry?: PointEntry; kind?: 'gain' | 'loss' } | null>(null);
  const [q, setQ] = useState('');
  const [profile, setProfile] = useState<{ member?: Member } | null>(null);

  const rank = useMemo(() => ranking(data.activeUnits, data.points), [data.activeUnits, data.points]);
  const myRank = rank.find((r) => r.unit.id === unitId);

  const evals = useMemo(
    () => data.evaluations.filter((e) => e.unitId === unitId).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt),
    [data.evaluations, unitId],
  );

  // itens: os da configuração + qualquer item usado em avaliações antigas
  const criteria = useMemo(() => {
    const list = [...data.settings.evaluationCriteria];
    for (const e of evals) for (const c of e.criteria) if (!list.includes(c)) list.push(c);
    return list.filter((c) => evals.some((e) => e.criteria.includes(c)) || data.settings.evaluationCriteria.includes(c));
  }, [evals, data.settings.evaluationCriteria]);

  const critAvgOf = (e: Evaluation, c: string) => {
    const i = e.criteria.indexOf(c);
    return i >= 0 ? e.averages[i] ?? null : null;
  };

  // desempenho individual: média de cada desbravador em cada item, somando todas as reuniões
  const people = useMemo(() => {
    const map = new Map<string, Person>();
    for (const e of evals)
      for (const r of e.rows) {
        if (!r.scores.some((v) => typeof v === 'number')) continue;
        const key = normalize(r.name);
        const p = map.get(key) ?? { key, name: r.name, meetings: 0, lastDate: '', perCrit: new Map() };
        p.meetings++;
        p.name = r.name; // nome mais recente
        if (e.date > p.lastDate) p.lastDate = e.date;
        e.criteria.forEach((c, i) => {
          const v = r.scores[i];
          if (typeof v !== 'number') return;
          const acc = p.perCrit.get(c) ?? { sum: 0, count: 0 };
          acc.sum += v;
          acc.count++;
          p.perCrit.set(c, acc);
        });
        map.set(key, p);
      }
    return [...map.values()]
      .map((p) => {
        const avgs = criteria.map((c) => avgOf(p.perCrit.get(c)));
        const evaluated = avgs.filter((v): v is number => v !== null);
        const score = evaluated.reduce((s, v) => s + v, 0); // soma das médias (igual à nota da unidade)
        const pct = evaluated.length ? (score / (evaluated.length * 10)) * 100 : 0;
        return { ...p, avgs, score, pct };
      })
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, 'pt-BR'));
  }, [evals, criteria]);

  const critOverall = criteria.map((c) => {
    const vals = evals.map((e) => critAvgOf(e, c)).filter((v): v is number => v !== null);
    return { c, avg: vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null };
  });

  const others = data.points.filter((p) => p.unitId === unitId && !p.evaluationId).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  const evalPoints = data.points.filter((p) => p.unitId === unitId && p.evaluationId).reduce((s, p) => s + p.points, 0);
  const otherPoints = others.reduce((s, p) => s + p.points, 0);
  const meanTotal = evals.length ? evals.reduce((s, e) => s + e.total, 0) / evals.length : 0;
  const maxTotal = Math.max(10 * criteria.length, ...evals.map((e) => e.total), 1);
  const best = evals.length ? evals.reduce((a, b) => (b.total > a.total ? b : a)) : null;
  const unitMembers = data.members
    .filter((m) => m.active && m.unitId === unitId)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const visiblePeople = people.filter((p) => !q || normalize(p.name).includes(normalize(q)));

  if (!unit)
    return (
      <div className="page">
        <Empty
          icon={Trophy}
          title="Unidade não encontrada"
          action={
            <button className="btn btn-primary" onClick={() => navigate('unidades')}>
              <ArrowLeft /> Voltar para Unidades
            </button>
          }
        />
      </div>
    );

  const delOther = async (p: PointEntry) => {
    if (await confirmDialog('Excluir lançamento?', `${signed(p.points)} pts em ${dateBR(p.date)} (${p.category}).`, { ok: 'Excluir' }))
      run(() => removeItem('points', p.id), 'Lançamento excluído');
  };

  const exportCSV = () => {
    const rows: (string | number)[][] = [
      [`Unidade ${unit.name}`],
      [],
      ['REUNIÕES'],
      ['Data', ...criteria, 'Nota da unidade', 'Avaliados'],
      ...evals.map((e) => [
        dateBR(e.date),
        ...criteria.map((c) => {
          const v = critAvgOf(e, c);
          return v === null ? '' : csvMoney(Math.round(v * 100));
        }),
        csvMoney(Math.round(e.total * 100)),
        e.rows.length,
      ]),
      [],
      ['DESEMPENHO INDIVIDUAL (média de todas as reuniões)'],
      ['Desbravador', 'Reuniões', ...criteria, 'Nota individual', 'Aproveitamento %'],
      ...people.map((p) => [
        p.name,
        p.meetings,
        ...p.avgs.map((v) => (v === null ? '' : csvMoney(Math.round(v * 100)))),
        csvMoney(Math.round(p.score * 100)),
        Math.round(p.pct),
      ]),
    ];
    downloadCSV(`unidade-${normalize(unit.name).replace(/\s+/g, '-')}.csv`, rows);
  };

  return (
    <div className="page">
      <button className="link-btn back-link" onClick={() => navigate('unidades')}>
        <ArrowLeft size={15} /> Todas as unidades
      </button>

      <div className="unit-switch">
        {data.activeUnits.map((u) => (
          <button key={u.id} className={`chip ${u.id === unitId ? 'on' : ''}`} onClick={() => openUnit(u.id)}>
            <UnitLogo unit={u} size={20} />
            {u.name}
          </button>
        ))}
      </div>

      <div className="unit-hero" style={{ ['--unit' as string]: unit.color }}>
        <UnitLogo unit={unit} size={92} />
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="unit-hero-pos">
            {myRank?.position === 1 && myRank.total > 0 && <Crown size={16} />}
            {myRank ? `${myRank.position}º lugar no ranking` : 'Fora do ranking'}
          </div>
          <h1 className="unit-hero-name">Unidade {unit.name}</h1>
          <div className="unit-hero-total">
            {pts(myRank?.total ?? 0)} <small>pontos</small>
          </div>
        </div>
        <div className="unit-hero-actions">
          <button className="btn btn-primary" onClick={() => setEvalForm({})}>
            <ClipboardCheck /> Avaliar reunião
          </button>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn btn-sm" onClick={() => setPointForm({ kind: 'gain' })}>
              <Plus /> Pontos
            </button>
            <button className="btn btn-sm btn-danger-soft" onClick={() => setPointForm({ kind: 'loss' })}>
              <Minus /> Retirar
            </button>
            <button className="btn btn-sm" onClick={exportCSV} title="Exportar planilha da unidade">
              <Download />
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-4" style={{ marginBottom: 18 }}>
        <Stat icon={CalendarCheck} label="Reuniões avaliadas" value={evals.length} hint={evals.length ? `Última em ${dateBR(evals[evals.length - 1].date)}` : 'Nenhuma ainda'} />
        <Stat icon={BarChart3} tone="blue" label="Média por reunião" value={pts(meanTotal)} hint={`de ${pts(10 * criteria.length)} possíveis`} />
        <Stat icon={ClipboardCheck} tone="sand" label="Pontos das avaliações" value={pts(evalPoints)} />
        <Stat icon={Trophy} tone={otherPoints < 0 ? 'red' : 'amber'} label="Outros lançamentos" value={signed(otherPoints)} hint={`${others.length} lançamento(s)`} />
      </div>

      {/* ---------- Membros da unidade ---------- */}
      <div className="card" style={{ marginBottom: 18 }}>
        <div className="card-head">
          <div className="card-title">
            <Users /> Membros da unidade
            <span className="count-pill">{data.isExecutive ? unitMembers.length : people.length}</span>
          </div>
          {data.isExecutive && (
            <button className="btn btn-sm" onClick={() => setProfile({})}>
              <UserPlus /> Cadastrar membro
            </button>
          )}
        </div>
        <div className="card-body">
          {data.isExecutive ? (
            unitMembers.length === 0 ? (
              <p className="small muted">
                Nenhum membro ativo cadastrado na unidade {unit.name}. Use “Cadastrar membro” ou escolha a unidade na ficha de cada membro em
                Controle de Membros.
              </p>
            ) : (
              <div className="unit-members">
                {unitMembers.map((m) => {
                  const years = age(m);
                  const alerts = healthAlerts(m);
                  const perf = people.find((p) => p.key === normalize(m.name));
                  return (
                    <button key={m.id} className="unit-member" onClick={() => setProfile({ member: m })}>
                      <MemberAvatar member={m} unit={unit} size={46} />
                      <div className="grow" style={{ minWidth: 0, textAlign: 'left' }}>
                        <b className="um-name">{m.name}</b>
                        <div className="tiny um-roles">{allRoles(m).join(' · ')}</div>
                        <div className="um-meta">
                          {years !== null && <span>{years} anos</span>}
                          {m.bloodType && <span>🩸 {m.bloodType}</span>}
                          {alerts.length > 0 && (
                            <span className="badge pendente" title={alerts.join(', ')}>
                              ⚠ {alerts.length === 1 ? alerts[0] : `${alerts.length} alertas`}
                            </span>
                          )}
                        </div>
                      </div>
                      {perf && (
                        <div className="um-score" title="Nota individual nas avaliações de reunião">
                          <b>{pts(perf.score)}</b>
                          <span>nota</span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )
          ) : people.length === 0 ? (
            <p className="small muted">Os desbravadores aparecem aqui depois da primeira avaliação de reunião.</p>
          ) : (
            <>
              <div className="chips">
                {people.map((p) => (
                  <span key={p.key} className="chip" style={{ cursor: 'default' }}>
                    {p.name}
                  </span>
                ))}
              </div>
              <p className="tiny" style={{ marginTop: 10 }}>
                Nomes das avaliações de reunião. A ficha completa de cada membro é acessível pela Diretoria Executiva.
              </p>
            </>
          )}
        </div>
      </div>

      {/* ---------- Reuniões (a "planilha" da unidade) ---------- */}
      <div className="card" style={{ marginBottom: 18 }}>
        <div className="card-head">
          <div className="card-title">
            <CalendarCheck /> Reuniões
          </div>
          <button className="btn btn-sm btn-primary" onClick={() => setEvalForm({})}>
            <Plus /> Nova avaliação
          </button>
        </div>
        {evals.length === 0 ? (
          <Empty
            icon={ClipboardCheck}
            title="Nenhuma reunião avaliada"
            text="Avalie a reunião: cada desbravador recebe 0, 5 ou 10 em cada item e a nota da unidade é calculada sozinha."
          />
        ) : (
          <>
            <div className="card-body" style={{ paddingBottom: 6 }}>
              <div className="evo">
                {evals.map((e) => (
                  <button key={e.id} className="evo-bar" onClick={() => setEvalForm({ evaluation: e })} title={`${dateBR(e.date)}: ${pts(e.total)} pts`}>
                    <span className="evo-val">{pts(e.total)}</span>
                    <span className="evo-fill" style={{ height: `${Math.max(4, (e.total / maxTotal) * 100)}%`, background: unit.color }} />
                    <span className="evo-date">{dateBR(e.date).slice(0, 5)}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="table-wrap">
              <table className="unit-table">
                <thead>
                  <tr>
                    <th>Reunião</th>
                    {criteria.map((c) => (
                      <th key={c} className="num">
                        {c}
                      </th>
                    ))}
                    <th className="num">Nota</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {[...evals].reverse().map((e) => (
                    <tr key={e.id} className="clickable-row" onClick={() => setEvalForm({ evaluation: e })}>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <b style={{ fontWeight: 600 }}>{dateBR(e.date)}</b>
                        <div className="tiny">
                          {e.rows.length} avaliado(s){best?.id === e.id && evals.length > 1 ? ' · 🏅 melhor nota' : ''}
                        </div>
                      </td>
                      {criteria.map((c) => {
                        const v = critAvgOf(e, c);
                        return (
                          <td key={c} className={`num score ${tone(v)}`}>
                            {v === null ? '–' : pts(v)}
                          </td>
                        );
                      })}
                      <td className="num">
                        <span className="pts up">{pts(e.total)}</span>
                      </td>
                      <td className="actions">
                        <button className="icon-btn" aria-label="Abrir avaliação">
                          <Pencil />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td>
                      <b>Média geral</b>
                    </td>
                    {critOverall.map(({ c, avg }) => (
                      <td key={c} className="num">
                        {avg === null ? '–' : pts(avg)}
                      </td>
                    ))}
                    <td className="num">
                      <b>{pts(meanTotal)}</b>
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        )}
      </div>

        {/* ---------- Pontos fortes e fracos ---------- */}
        <div className="card" style={{ marginBottom: 18 }}>
          <div className="card-head">
            <div className="card-title">
              <BarChart3 /> Pontos fortes e fracos
            </div>
          </div>
          <div className="card-body strengths-grid">
            {critOverall.every((x) => x.avg === null) ? (
              <p className="small muted">Aparece depois da primeira avaliação.</p>
            ) : (
              [...critOverall]
                .sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1))
                .map(({ c, avg }) => (
                  <div key={c}>
                    <div className="row-between small" style={{ marginBottom: 5 }}>
                      <span>{c}</span>
                      <b className={avg !== null && avg < 6 ? 'down' : ''}>{avg === null ? '–' : pts(avg)}</b>
                    </div>
                    <Bar
                      pct={((avg ?? 0) / 10) * 100}
                      color={avg === null ? undefined : avg >= 8.5 ? 'var(--success)' : avg >= 6 ? 'var(--warning)' : 'var(--danger)'}
                    />
                  </div>
                ))
            )}
          </div>
        </div>
        {/* ---------- Desempenho individual ---------- */}
        <div className="card" style={{ minWidth: 0, marginBottom: 18 }}>
          <div className="card-head">
            <div className="card-title">
              <UserRound /> Desempenho individual
            </div>
            <span className="tiny">média de todas as reuniões</span>
          </div>
          {people.length === 0 ? (
            <div className="card-body">
              <p className="small muted">O desempenho de cada desbravador aparece aqui depois da primeira avaliação.</p>
            </div>
          ) : (
            <>
              <div className="toolbar" style={{ borderTop: '1px solid var(--border)', marginTop: 14 }}>
                <div className="search">
                  <Search />
                  <input className="input" placeholder="Buscar desbravador…" value={q} onChange={(e) => setQ(e.target.value)} />
                </div>
              </div>
              <div className="table-wrap">
                <table className="unit-table">
                  <thead>
                    <tr>
                      <th>Desbravador</th>
                      {criteria.map((c) => (
                        <th key={c} className="num">
                          {c}
                        </th>
                      ))}
                      <th className="num">Nota</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visiblePeople.map((p, i) => (
                      <tr key={p.key}>
                        <td style={{ minWidth: 200 }}>
                          <div className="row" style={{ gap: 8 }}>
                            <span className={`person-pos p${i + 1}`}>{i < 3 && !q ? <Medal size={14} /> : i + 1}</span>
                            <div style={{ minWidth: 0 }}>
                              <b style={{ fontWeight: 600 }}>{p.name}</b>
                              <div className="tiny">
                                {p.meetings} reunião(ões) · {Math.round(p.pct)}% de aproveitamento
                              </div>
                            </div>
                          </div>
                        </td>
                        {p.avgs.map((v, ci) => (
                          <td key={ci} className={`num score ${tone(v)}`}>
                            {v === null ? '–' : pts(v)}
                          </td>
                        ))}
                        <td className="num">
                          <b>{pts(p.score)}</b>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="tiny" style={{ padding: '10px 16px' }}>
                Nota individual = soma das médias do desbravador em cada item (mesma conta da nota da unidade). Verde ≥ 8,5 · amarelo ≥ 6 ·
                vermelho abaixo de 6.
              </p>
            </>
          )}
        </div>

      {/* ---------- Outros lançamentos ---------- */}
      <div className="card">
        <div className="card-head">
          <div className="card-title">
            <Trophy /> Outros lançamentos
          </div>
          <span className="tiny">pontos avulsos (gincanas, bônus, penalidades…)</span>
        </div>
        {others.length === 0 ? (
          <div className="card-body">
            <p className="small muted">Nenhum lançamento avulso.</p>
          </div>
        ) : (
          <div className="table-wrap" style={{ marginTop: 14 }}>
            <table>
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Categoria</th>
                  <th className="hide-sm">Descrição</th>
                  <th className="num">Pontos</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {others.map((p) => (
                  <tr key={p.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{dateBR(p.date)}</td>
                    <td>{p.category}</td>
                    <td className="hide-sm muted">{p.description || '—'}</td>
                    <td className="num">
                      <span className={`pts ${p.points >= 0 ? 'up' : 'down'}`}>{signed(p.points)}</span>
                    </td>
                    <td className="actions">
                      <button className="icon-btn" aria-label="Editar" onClick={() => setPointForm({ entry: p })}>
                        <Pencil />
                      </button>
                      <button className="icon-btn danger" aria-label="Excluir" onClick={() => delOther(p)}>
                        <Trash2 />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {profile && <MemberProfile data={data} member={profile.member} presetUnit={unit.id} onClose={() => setProfile(null)} />}
      {evalForm && <EvaluationForm data={data} evaluation={evalForm.evaluation} presetUnit={unit.id} onClose={() => setEvalForm(null)} />}
      {pointForm && (
        <PointForm data={data} entry={pointForm.entry} presetUnit={unit.id} presetKind={pointForm.kind} onClose={() => setPointForm(null)} />
      )}
    </div>
  );
}
