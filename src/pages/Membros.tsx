import { useMemo, useRef, useState } from 'react';
import { CheckCircle2, Download, FileUp, ListPlus, Plus, RefreshCw, Search, Trash2, UserPlus, Users } from 'lucide-react';
import type { Member } from '../types';
import { removeItem, save } from '../data/store';
import { chargeBalances } from '../lib/finance';
import { money, normalize, uid } from '../lib/format';
import { downloadCSV } from '../lib/download';
import { parseCSV, toIsoDate } from '../lib/csv';
import { readSgcPdf, readXlsx, type SgcProfile } from '../lib/sgcPdf';
import { maskCpf, maskRgOrCertidao } from '../lib/documents';
import { FIELDS, ROLES, age, allRoles, completeness, roleLabel, type ProfileKey } from '../lib/memberFields';
import { Bar, Empty, Field, MemberAvatar, Modal, UnitChip, UnitLogo, confirmDialog, run, toast } from '../components/ui';
import MemberProfile, { markSynced } from '../components/MemberProfile';
import { openUnit } from '../lib/router';
import type { PageProps } from './types';

type View = 'ativos' | 'pendentes' | 'inativos';

export default function Membros({ data }: PageProps) {
  const [profile, setProfile] = useState<{ member?: Member; unit?: string } | null>(null);
  const [bulk, setBulk] = useState(false);
  const [importRows, setImportRows] = useState<string[][] | null>(null);
  const [sgcImport, setSgcImport] = useState<{ profiles: SgcProfile[]; errors: string[] } | null>(null);
  const [reading, setReading] = useState(false);
  const [q, setQ] = useState('');
  const [unit, setUnit] = useState('');
  const [role, setRole] = useState('');
  const [view, setView] = useState<View>('ativos');
  const fileRef = useRef<HTMLInputElement>(null);
  const unitById = new Map(data.units.map((u) => [u.id, u]));

  // quanto cada pessoa ainda deve (somente diretoria executiva enxerga)
  const debt = useMemo(() => {
    const map = new Map<string, number>();
    if (!data.isExecutive) return map;
    for (const c of data.charges.filter((c) => !c.archived))
      for (const b of chargeBalances(c, data.members, data.payments)) map.set(b.member.id, (map.get(b.member.id) ?? 0) + b.remaining);
    return map;
  }, [data.charges, data.members, data.payments, data.isExecutive]);

  const pendingCount = data.members.filter((m) => m.sgcPending).length;
  const list = data.members
    .filter(
      (m) =>
        (view === 'ativos' ? m.active : view === 'inativos' ? !m.active : m.sgcPending) &&
        (!unit || (unit === '_none' ? !m.unitId : m.unitId === unit)) &&
        (!role || allRoles(m).includes(role)) &&
        (!q || normalize(`${m.name} ${m.guardian ?? ''} ${m.sgcId ?? ''} ${m.cpf ?? ''}`).includes(normalize(q))),
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  const counts = data.activeUnits.map((u) => ({ unit: u, n: data.members.filter((m) => m.active && m.unitId === u.id).length }));

  const del = async (m: Member) => {
    const pays = data.payments.filter((p) => p.memberId === m.id).length;
    if (pays || !data.isExecutive) {
      const ok = await confirmDialog(
        'Desativar membro?',
        `${m.name} será marcado como inativo e o histórico será mantido.${pays ? ` (Possui ${pays} pagamento(s) registrado(s).)` : ''}`,
        { ok: 'Desativar', danger: false },
      );
      if (ok) run(() => save('members', { ...m, active: false }), 'Membro desativado');
      return;
    }
    const ok = await confirmDialog('Excluir membro?', `${m.name} será removido de todas as cobranças.`, { ok: 'Excluir' });
    if (!ok) return;
    run(async () => {
      await Promise.all(
        data.charges
          .filter((c) => c.memberIds.includes(m.id))
          .map((c) => save('charges', { ...c, memberIds: c.memberIds.filter((id) => id !== m.id) })),
      );
      await removeItem('members', m.id);
    }, 'Membro excluído');
  };

  const exportCSV = () =>
    downloadCSV('membros-pinheiros-da-serra.csv', [
      ['Nome completo', 'Unidade', 'Função principal', 'Outras funções', 'Idade atual', ...FIELDS.map((f) => f.label), 'Vacinas tomadas', 'Situação', 'Pendente no SGC'],
      ...list.map((m) => [
        m.name,
        (m.unitId && unitById.get(m.unitId)?.name) || '',
        roleLabel(m.role),
        (m.extraRoles ?? []).join(', '),
        age(m) ?? '',
        ...FIELDS.map((f) => (m[f.key] ?? '').toString().replace(/\n/g, ' | ')),
        (m.vaccines ?? '').split('\n').filter(Boolean).join(', '),
        m.active ? 'Ativo' : 'Inativo',
        m.sgcPending ? 'Sim' : 'Não',
      ]),
    ]);

  const onFiles = async (files: File[]) => {
    const pdfs = files.filter((f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');
    const sheets = files.filter((f) => !pdfs.includes(f));
    setReading(true);
    try {
      if (pdfs.length) {
        const profiles: SgcProfile[] = [];
        const errors: string[] = [];
        for (const f of pdfs) {
          try {
            profiles.push(await readSgcPdf(f));
          } catch (e) {
            errors.push(`${f.name}: ${(e as Error).message}`);
          }
        }
        if (!profiles.length) throw new Error(errors.join(' · ') || 'nenhuma ficha encontrada');
        setSgcImport({ profiles, errors });
      } else if (sheets.length) {
        const f = sheets[0];
        const rows = /\.xlsx$/i.test(f.name) ? await readXlsx(f) : parseCSV(await f.text());
        if (rows.length < 2) throw new Error('a planilha está vazia');
        setImportRows(rows);
      }
    } catch (e) {
      toast('Não foi possível ler o arquivo: ' + (e as Error).message, true);
    } finally {
      setReading(false);
    }
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">Controle de Membros</h1>
          <p className="page-sub">Ficha completa de cada desbravador e controle do que precisa ser atualizado no SGC.</p>
        </div>
        <div className="head-actions">
          <button className="btn" onClick={() => fileRef.current?.click()}>
            <FileUp /> {reading ? 'Lendo arquivos…' : 'Importar do SGC'}
          </button>
          <button className="btn" onClick={() => setBulk(true)}>
            <ListPlus /> Adicionar vários
          </button>
          <button className="btn btn-primary" onClick={() => setProfile({})}>
            <UserPlus /> Novo membro
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,application/pdf,.xlsx,.csv,text/csv"
            multiple
            hidden
            onChange={(e) => {
              const fs = [...(e.target.files ?? [])];
              if (fs.length) onFiles(fs);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      <div className="grid grid-4" style={{ marginBottom: 18 }}>
        {counts.map((c) => (
          <div
            key={c.unit.id}
            role="button"
            tabIndex={0}
            className="card unit-count"
            style={{ borderColor: unit === c.unit.id ? c.unit.color : undefined }}
            onClick={() => openUnit(c.unit.id)}
            title={`Abrir a página da unidade ${c.unit.name}`}
          >
            <UnitLogo unit={c.unit} size={46} />
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="small muted">{c.unit.name}</div>
              <div className="stat-value" style={{ fontSize: 22 }}>
                {c.n} <span className="tiny">membro(s)</span>
              </div>
            </div>
            <button
              className="icon-btn unit-add"
              title={`Cadastrar membro na unidade ${c.unit.name}`}
              aria-label={`Cadastrar membro na unidade ${c.unit.name}`}
              onClick={(e) => {
                e.stopPropagation();
                setProfile({ unit: c.unit.id });
              }}
            >
              <UserPlus />
            </button>
          </div>
        ))}
      </div>

      {pendingCount > 0 && view !== 'pendentes' && (
        <div className="notice warn" style={{ marginBottom: 18, alignItems: 'center' }}>
          <RefreshCw />
          <div className="grow">
            <b>{pendingCount} ficha(s)</b> com alterações que ainda precisam ser lançadas no SGC.
          </div>
          <button className="btn btn-sm" onClick={() => setView('pendentes')}>
            Ver pendências
          </button>
        </div>
      )}

      <div className="card">
        <div className="toolbar">
          <div className="search">
            <Search />
            <input className="input" placeholder="Buscar por nome, CPF, código SGC…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <select className="select" value={unit} onChange={(e) => setUnit(e.target.value)}>
            <option value="">Todas as unidades</option>
            {data.units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
            <option value="_none">Sem unidade</option>
          </select>
          <select className="select" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">Todas as funções</option>
            {ROLES.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
          <div className="segmented">
            <button className={view === 'ativos' ? 'on' : ''} onClick={() => setView('ativos')}>
              Ativos
            </button>
            <button className={view === 'pendentes' ? 'on' : ''} onClick={() => setView('pendentes')}>
              Pendentes SGC {pendingCount > 0 && `(${pendingCount})`}
            </button>
            <button className={view === 'inativos' ? 'on' : ''} onClick={() => setView('inativos')}>
              Inativos
            </button>
          </div>
          <button className="btn btn-sm" onClick={exportCSV} disabled={!list.length}>
            <Download /> Exportar
          </button>
        </div>

        {list.length === 0 ? (
          <Empty
            icon={view === 'pendentes' ? CheckCircle2 : Users}
            title={
              view === 'pendentes'
                ? 'Nenhuma pendência com o SGC'
                : data.members.length
                  ? 'Ninguém encontrado'
                  : 'Nenhum membro cadastrado'
            }
            text={
              view === 'pendentes'
                ? 'Todas as fichas estão iguais às do SGC.'
                : data.members.length
                  ? 'Ajuste a busca ou os filtros.'
                  : 'Importe a planilha exportada do SGC ou cadastre os membros.'
            }
            action={
              !data.members.length && (
                <button className="btn btn-primary" onClick={() => fileRef.current?.click()}>
                  <FileUp /> Importar do SGC
                </button>
              )
            }
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Unidade</th>
                  <th className="hide-sm">Função / classe</th>
                  <th className="hide-sm">Ficha</th>
                  <th>SGC</th>
                  {data.isExecutive && <th className="num hide-sm">Em aberto</th>}
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.map((m) => {
                  const u = m.unitId ? unitById.get(m.unitId) : undefined;
                  const owed = debt.get(m.id) ?? 0;
                  const years = age(m);
                  const pct = completeness(m);
                  return (
                    <tr key={m.id} style={{ cursor: 'pointer' }} onClick={() => setProfile({ member: m })}>
                      <td>
                        <div className="row">
                          <MemberAvatar member={m} unit={u} size={38} />
                          <div>
                            <b style={{ fontWeight: 600 }}>{m.name}</b>
                            <div className="tiny">
                              {years !== null ? `${years} anos` : 'Idade não informada'}
                              {m.sgcId && ` · SGC ${m.sgcId}`}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <UnitChip unit={u} />
                      </td>
                      <td className="hide-sm small">
                        {roleLabel(m.role)}
                        {(m.extraRoles?.length ?? 0) > 0 && <div className="tiny">+ {m.extraRoles!.join(', ')}</div>}
                        {m.currentClass && <div className="tiny">Classe {m.currentClass}</div>}
                      </td>
                      <td className="hide-sm" style={{ minWidth: 110 }}>
                        <div className="tiny" style={{ marginBottom: 4 }}>
                          {pct}%
                        </div>
                        <Bar pct={pct} color={pct === 100 ? 'var(--success)' : pct >= 60 ? 'var(--warning)' : 'var(--danger)'} />
                      </td>
                      <td>
                        {m.sgcPending ? (
                          <span className="badge parcial" title={`${m.sgcChanges?.length ?? 0} alteração(ões)`}>
                            Pendente
                          </span>
                        ) : (
                          <span className="badge pago">Em dia</span>
                        )}
                      </td>
                      {data.isExecutive && (
                        <td className="num hide-sm">{owed ? <b className="down">{money(owed)}</b> : <span className="up small">—</span>}</td>
                      )}
                      <td className="actions" onClick={(e) => e.stopPropagation()}>
                        {m.sgcPending && (
                          <button className="icon-btn" title="Marcar como atualizado no SGC" onClick={() => markSynced(m)}>
                            <CheckCircle2 />
                          </button>
                        )}
                        <button className="icon-btn danger" aria-label="Excluir" onClick={() => del(m)}>
                          <Trash2 />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {profile && <MemberProfile data={data} member={profile.member} presetUnit={profile.unit} onClose={() => setProfile(null)} />}
      {bulk && <BulkForm data={data} onClose={() => setBulk(false)} />}
      {sgcImport && <SgcImportDialog data={data} {...sgcImport} onClose={() => setSgcImport(null)} />}
      {importRows && <ImportDialog data={data} rows={importRows} onClose={() => setImportRows(null)} />}
    </div>
  );
}

// ---------------- Importar planilha (SGC ou outra) ----------------
type Target = ProfileKey | 'name' | 'unit' | 'role' | '';

function guessTarget(header: string): Target {
  const h = normalize(header);
  if (['nome', 'nome completo', 'desbravador', 'membro'].includes(h)) return 'name';
  if (['unidade'].includes(h)) return 'unit';
  if (['funcao', 'cargo'].includes(h)) return 'role';
  for (const f of FIELDS) {
    const names = [f.label, ...(f.aliases ?? [])].map(normalize);
    if (names.includes(h)) return f.key;
  }
  for (const f of FIELDS) if ([f.label, ...(f.aliases ?? [])].some((n) => h.includes(normalize(n)) && normalize(n).length > 3)) return f.key;
  return '';
}

function ImportDialog({ data, rows, onClose }: { data: PageProps['data']; rows: string[][]; onClose: () => void }) {
  const [header, ...body] = rows;
  const [map, setMap] = useState<Target[]>(() => header.map(guessTarget));
  const [busy, setBusy] = useState(false);
  const nameCol = map.indexOf('name');

  const plan = useMemo(() => {
    if (nameCol < 0) return { create: [] as Member[], update: [] as Member[] };
    const byName = new Map(data.members.map((m) => [normalize(m.name), m]));
    const bySgc = new Map(data.members.filter((m) => m.sgcId).map((m) => [normalize(m.sgcId!), m]));
    const unitByName = new Map(data.units.map((u) => [normalize(u.name).replace(/^unidade\s+/, '').replace(/-/g, ' '), u.id]));
    const create: Member[] = [];
    const update: Member[] = [];
    const now = Date.now();
    for (const r of body) {
      const name = (r[nameCol] ?? '').trim();
      if (!name) continue;
      const sgcCol = map.indexOf('sgcId');
      const existing = (sgcCol >= 0 && r[sgcCol] && bySgc.get(normalize(r[sgcCol]))) || byName.get(normalize(name));
      const m: Member = existing
        ? { ...existing }
        : { id: uid(), name, unitId: null, role: 'Desbravador', active: true, createdAt: now };
      map.forEach((t, i) => {
        const v = (r[i] ?? '').trim();
        if (!t || !v) return;
        if (t === 'name') m.name = v;
        else if (t === 'unit') m.unitId = unitByName.get(normalize(v).replace(/^unidade\s+/, '').replace(/-/g, ' ')) ?? m.unitId;
        else if (t === 'role') m.role = ROLES.find((x) => normalize(x).startsWith(normalize(v).slice(0, 6))) ?? v;
        else {
          const f = FIELDS.find((x) => x.key === t);
          m[t] = f?.type === 'date' ? toIsoDate(v) : t === 'cpf' ? maskCpf(v) : t === 'rg' ? maskRgOrCertidao(v) : v;
        }
      });
      // dados vindos do SGC: ficha fica "em dia"
      m.sgcPending = false;
      m.sgcChanges = [];
      m.sgcSyncedAt = now;
      m.updatedAt = now;
      (existing ? update : create).push(m);
    }
    return { create, update };
  }, [map, body, nameCol, data.members, data.units]);

  const submit = async () => {
    setBusy(true);
    const ok = await run(
      () => Promise.all([...plan.create, ...plan.update].map((m) => save('members', m))),
      `${plan.create.length} cadastrado(s), ${plan.update.length} atualizado(s)`,
    );
    setBusy(false);
    if (ok) onClose();
  };

  const options: { v: Target; l: string }[] = [
    { v: '', l: '— Ignorar —' },
    { v: 'name', l: 'Nome' },
    { v: 'unit', l: 'Unidade' },
    { v: 'role', l: 'Função' },
    ...FIELDS.map((f) => ({ v: f.key as Target, l: f.label })),
  ];

  return (
    <Modal
      wide
      title="Importar planilha de membros"
      onClose={onClose}
      footer={
        <>
          <span className="small muted grow">
            {nameCol < 0 ? 'Indique qual coluna tem o nome.' : `${plan.create.length} novo(s) · ${plan.update.length} atualização(ões)`}
          </span>
          <button className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn btn-primary" disabled={nameCol < 0 || busy || !(plan.create.length + plan.update.length)} onClick={submit}>
            Importar
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        <p className="small muted">
          Confira a qual campo corresponde cada coluna da planilha (Excel ou CSV). Quem já está cadastrado (mesmo nome ou código SGC) é
          atualizado; os demais são criados.
        </p>
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Coluna da planilha</th>
                <th>Exemplo</th>
                <th>Campo no sistema</th>
              </tr>
            </thead>
            <tbody>
              {header.map((h, i) => (
                <tr key={i}>
                  <td>
                    <b style={{ fontWeight: 600 }}>{h || `Coluna ${i + 1}`}</b>
                  </td>
                  <td className="small muted">{body[0]?.[i] ?? ''}</td>
                  <td>
                    <select
                      className="select"
                      style={{ height: 36 }}
                      value={map[i]}
                      onChange={(e) => setMap(map.map((x, j) => (j === i ? (e.target.value as Target) : x)))}
                    >
                      {options.map((o) => (
                        <option key={o.v} value={o.v}>
                          {o.l}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  );
}

// ---------------- Adicionar vários ----------------
function BulkForm({ data, onClose }: { data: PageProps['data']; onClose: () => void }) {
  const [text, setText] = useState('');
  const [unitId, setUnitId] = useState('');
  const [role, setRole] = useState('Desbravador');
  const existing = new Set(data.members.map((m) => normalize(m.name)));
  const names = [...new Set(text.split('\n').map((l) => l.replace(/^\s*[\d.\-)*•]+\s*/, '').trim()).filter(Boolean))];
  const fresh = names.filter((n) => !existing.has(normalize(n)));

  const submit = async () => {
    const now = Date.now();
    const ok = await run(
      () =>
        Promise.all(
          fresh.map((name, i) =>
            save('members', {
              id: uid(),
              name,
              unitId: unitId || null,
              role,
              active: true,
              createdAt: now + i,
              sgcPending: true,
              sgcChanges: [{ field: 'name', from: '—', to: 'Cadastro novo — incluir no SGC', at: now }],
            }),
          ),
        ),
      `${fresh.length} membro(s) cadastrado(s)`,
    );
    if (ok) onClose();
  };

  return (
    <Modal
      title="Adicionar vários membros"
      onClose={onClose}
      footer={
        <>
          <span className="small muted grow">
            {fresh.length} novo(s){names.length !== fresh.length && ` · ${names.length - fresh.length} já cadastrado(s)`}
          </span>
          <button className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn btn-primary" disabled={!fresh.length} onClick={submit}>
            <Plus /> Cadastrar
          </button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Nomes — um por linha (pode colar de uma planilha ou do WhatsApp)" full>
          <textarea
            className="textarea"
            style={{ minHeight: 200 }}
            autoFocus
            placeholder={'Ana Souza\nBruno Lima\nCarla Mendes'}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </Field>
        <Field label="Unidade de todos">
          <select className="select" value={unitId} onChange={(e) => setUnitId(e.target.value)}>
            <option value="">Sem unidade</option>
            {data.activeUnits.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Função">
          <select className="select" value={role} onChange={(e) => setRole(e.target.value)}>
            {ROLES.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </Field>
      </div>
    </Modal>
  );
}

// ---------------- Importar fichas em PDF do SGC ----------------
function SgcImportDialog({
  data,
  profiles,
  errors,
  onClose,
}: {
  data: PageProps['data'];
  profiles: SgcProfile[];
  errors: string[];
  onClose: () => void;
}) {
  const bySgc = new Map(data.members.filter((m) => m.sgcId).map((m) => [m.sgcId!, m]));
  const byName = new Map(data.members.map((m) => [normalize(m.name), m]));
  const match = (p: SgcProfile) => (p.sgcId && bySgc.get(p.sgcId)) || byName.get(normalize(p.name));
  const [units, setUnits] = useState<Record<number, string>>(() =>
    Object.fromEntries(profiles.map((p, i) => [i, match(p)?.unitId ?? ''])),
  );
  const [open, setOpen] = useState<number | null>(profiles.length === 1 ? 0 : null);
  const [busy, setBusy] = useState(false);

  const setAll = (unitId: string) => setUnits(Object.fromEntries(profiles.map((_, i) => [i, unitId])));

  const submit = async () => {
    setBusy(true);
    const now = Date.now();
    const ok = await run(
      () =>
        Promise.all(
          profiles.map((p, i) => {
            const existing = match(p);
            const base: Member = existing ?? { id: uid(), name: p.name, unitId: null, role: 'Desbravador', active: true, createdAt: now };
            const merged: Member = {
              ...base,
              ...p.data, // só os campos que vieram preenchidos no PDF
              unitId: units[i] || base.unitId || null,
              updatedAt: now,
              sgcPending: false, // dados vieram do próprio SGC
              sgcChanges: [],
              sgcSyncedAt: now,
            };
            return save('members', merged);
          }),
        ),
      `${profiles.length} ficha(s) importada(s) do SGC`,
    );
    setBusy(false);
    if (ok) onClose();
  };

  const LABELS: [keyof Member, string][] = [
    ['role', 'Função'],
    ['birthDate', 'Nascimento'],
    ['age', 'Idade'],
    ['gender', 'Sexo'],
    ['cpf', 'CPF'],
    ['rg', 'RG / Certidão'],
    ['phone', 'Telefone'],
    ['email', 'E-mail'],
    ['street', 'Endereço'],
    ['number', 'Número'],
    ['district', 'Bairro'],
    ['city', 'Cidade'],
    ['state', 'UF'],
    ['zip', 'CEP'],
    ['guardian', 'Responsável'],
    ['guardianPhone', 'Tel. responsável'],
    ['motherName', 'Mãe'],
    ['fatherName', 'Pai'],
    ['church', 'Igreja'],
    ['baptized', 'Batizado'],
    ['shirtSize', 'Camiseta'],
    ['insurance', 'Seguro'],
    ['bloodType', 'Tipo sanguíneo'],
    ['susCard', 'Cartão SUS'],
    ['healthPlan', 'Plano de saúde'],
    ['healthConditions', 'Condições de saúde'],
    ['allergies', 'Alergias'],
    ['medications', 'Medicamentos'],
    ['notes', 'Observações'],
    ['sgcId', 'Código SGC'],
  ];

  return (
    <Modal
      wide
      title={`Importar ${profiles.length} ficha(s) do SGC`}
      onClose={onClose}
      footer={
        <>
          <span className="small muted grow">Confira os dados e escolha a unidade de cada um.</span>
          <button className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn btn-primary" disabled={busy} onClick={submit}>
            <FileUp /> Importar
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 12 }}>
        <div className="notice info">
          <FileUp />
          <div>
            O app leu as fichas <b>no próprio aparelho</b> (nada foi enviado para fora). Quem já está cadastrado tem a ficha atualizada; os
            demais são cadastrados. Foto e vacinas continuam como estão.
          </div>
        </div>
        {errors.length > 0 && <div className="notice danger">Não foi possível ler: {errors.join(' · ')}</div>}
        {profiles.length > 1 && (
          <Field label="Unidade para todos">
            <select className="select" value="" onChange={(e) => setAll(e.target.value)}>
              <option value="">Escolher…</option>
              {data.activeUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {profiles.map((p, i) => {
          const existing = match(p);
          const isOpen = open === i;
          return (
            <div key={i} className="sgc-card">
              <div className="row wrap" style={{ gap: 10 }}>
                <div className="grow" style={{ minWidth: 180 }}>
                  <b>{p.name}</b>
                  <div className="tiny">
                    {[p.data.role, age(p.data) !== null ? `${age(p.data)} anos` : '', p.sgcId ? `SGC ${p.sgcId}` : ''].filter(Boolean).join(' · ')}
                  </div>
                  <span className={`badge ${existing ? 'parcial' : 'pago'}`} style={{ marginTop: 6 }}>
                    {existing ? 'Atualiza cadastro existente' : 'Novo cadastro'}
                  </span>
                  <span className="tiny"> · {p.filled} informações lidas</span>
                </div>
                <select className="select" style={{ width: 170 }} value={units[i] ?? ''} onChange={(e) => setUnits({ ...units, [i]: e.target.value })}>
                  <option value="">Sem unidade</option>
                  {data.activeUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
                <button className="btn btn-sm btn-ghost" onClick={() => setOpen(isOpen ? null : i)}>
                  {isOpen ? 'Ocultar dados' : 'Ver dados lidos'}
                </button>
              </div>
              {isOpen && (
                <dl className="sgc-fields">
                  {LABELS.filter(([k]) => p.data[k] !== undefined && p.data[k] !== '').map(([k, label]) => (
                    <div key={k}>
                      <dt>{label}</dt>
                      <dd>{k === 'birthDate' ? toIsoDate(String(p.data[k])).split('-').reverse().join('/') : String(p.data[k])}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          );
        })}
      </div>
    </Modal>
  );
}
